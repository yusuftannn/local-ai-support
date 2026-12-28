import json
import sqlite3
from contextlib import closing

import httpx
import pytest
from fastapi.testclient import TestClient
import main
import auth

client = TestClient(main.app)
RESULT = {"category": "hata", "priority": "normal", "topic": "Video", "summary": "Video açılmıyor.", "reply": "Sahne bilgisini paylaşır mısınız?"}


ADMIN = {"email": "admin@demo.com", "password": "Admin123!"}
USER = {"email": "user@demo.com", "password": "User123!"}


@pytest.fixture(autouse=True)
def admin_session():
    assert client.post("/api/login", json=ADMIN).status_code == 200
    yield
    client.post("/api/logout")


def test_authentication_and_logout():
    guest = TestClient(main.app)
    for url in ["/api/feedback", "/api/users", "/api/feedback/metrics", "/api/feedback/export", "/api/me"]:
        assert guest.get(url).status_code == 401
    assert guest.post("/api/analyze", json={"message": "test mesajı"}).status_code == 401
    assert guest.post("/api/feedback", json={}).status_code == 401
    assert guest.post("/api/login", json={**USER, "password": "incorrect"}).status_code == 401
    login = guest.post("/api/login", json={**USER, "role": "admin"})
    assert login.json()["role"] == "user"
    assert "HttpOnly" in login.headers["set-cookie"]
    assert guest.get("/api/me").json() == login.json()
    for path in ["users", "feedback/metrics", "feedback/export"]:
        assert guest.get("/api/" + path).status_code == 403
    token = guest.cookies[auth.COOKIE]
    assert guest.post("/api/logout").status_code == 204
    guest.cookies.set(auth.COOKIE, token)
    assert guest.get("/api/me").status_code == 401
    accounts = client.get("/api/users").json()
    assert len(accounts) == 2 and all("password" not in account for account in accounts)


def test_expired_session(monkeypatch):
    token = client.cookies[auth.COOKIE]
    monkeypatch.setitem(auth.sessions, token, (auth.sessions[token][0], 0))
    assert client.get("/api/me").status_code == 401


def test_personal_history_and_legacy_records(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    with closing(sqlite3.connect(main.FEEDBACK_DB)) as db, db:
        db.execute("""CREATE TABLE feedback (
            id INTEGER PRIMARY KEY, message TEXT, model TEXT, predicted_category TEXT,
            corrected_category TEXT, predicted_priority TEXT, corrected_priority TEXT, created_at TEXT
        )""")
        db.execute("INSERT INTO feedback VALUES (1, 'önceki', 'model', 'soru', 'soru', 'normal', 'normal', '2025-06-01')")
    operator = TestClient(main.app)
    operator.post("/api/login", json=USER)
    data = dict(predicted_category="hata", corrected_category="hata",
                predicted_priority="normal", corrected_priority="normal", owner_email=ADMIN["email"])
    for session, message in [(client, "Yönetici mesajı"), (operator, "Kullanıcı mesajı")]:
        assert session.post("/api/feedback", json=dict(data, message=message)).status_code == 201
    assert client.get("/api/feedback").json()["total"] == 3
    personal = operator.get("/api/feedback", params={"owner_email": ADMIN["email"]}).json()
    assert personal["total"] == 1
    assert personal["items"][0]["owner_email"] == USER["email"]
    assert operator.get("/api/feedback?search=Yönetici").json()["total"] == 0
    legacy = client.get("/api/feedback?status=untracked").json()["items"]
    assert len(legacy) == 1 and legacy[0]["owner_email"] is None
    assert legacy[0]["message"] == "önceki" and legacy[0]["version"] == 1
    assert client.get("/api/feedback/workload").json()["untracked"] == 1
    assert operator.get("/api/feedback/1/changes").status_code == 404
    review = dict(version=1, status="open", corrected_category="soru", corrected_priority="normal")
    assert operator.put("/api/feedback/1/review", json=review).status_code == 404
    assert client.put("/api/feedback/1/review", json=review).status_code == 200
    assert client.get("/api/feedback?status=untracked").json()["total"] == 0
    operator.post("/api/logout")


def test_migration_preserves_existing_owner(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    with closing(sqlite3.connect(main.FEEDBACK_DB)) as db, db:
        db.execute("""CREATE TABLE feedback (
            id INTEGER PRIMARY KEY, message TEXT, model TEXT, predicted_category TEXT,
            corrected_category TEXT, predicted_priority TEXT, corrected_priority TEXT,
            created_at TEXT, owner_email TEXT
        )""")
        db.execute("""INSERT INTO feedback VALUES (
            7, 'Önceki talep', 'model', 'soru', 'hata', 'normal', 'yuksek', '2026-06-01', ?
        )""", (USER["email"],))
    operator = TestClient(main.app)
    operator.post("/api/login", json=USER)
    item = operator.get("/api/feedback?status=untracked").json()["items"][0]
    assert item["id"] == 7 and item["owner_email"] == USER["email"]
    assert item["corrected_category"] == "hata" and item["corrected_priority"] == "yuksek"
    assert client.get("/api/feedback/workload").json()["urgent"] == 0
    review = dict(version=item["version"], status="open", corrected_category="hata", corrected_priority="yuksek")
    assert operator.put("/api/feedback/7/review", json=review).status_code == 200
    assert client.get("/api/feedback/workload").json()["urgent"] == 1
    operator.post("/api/logout")


@pytest.fixture
def operator_record(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    operator = TestClient(main.app)
    operator.post("/api/login", json=USER)
    feedback = dict(message="Rapor açılmıyor", predicted_category="soru", corrected_category="soru",
                    predicted_priority="normal", corrected_priority="normal")
    assert operator.post("/api/feedback", json=feedback).status_code == 201
    item = operator.get("/api/feedback").json()["items"][0]
    assert item["status"] == "open" and item["version"] == 1
    yield operator, f"/api/feedback/{item['id']}"
    operator.post("/api/logout")


REVIEW = dict(version=1, status="in_progress", corrected_category="hata", corrected_priority="yuksek")


def test_review_history_and_conflicts(operator_record):
    operator, url = operator_record
    assert operator.get(url + "/changes").json() == []
    assert operator.put(url + "/review", json=REVIEW).json() == {"version": 2}
    assert client.put(url + "/review", json=REVIEW).status_code == 409
    assert client.put(url + "/review", json=dict(REVIEW, version=2)).json() == {"version": 2}
    resolved = dict(REVIEW, status="resolved", version=2)
    assert client.put(url + "/review", json=resolved).json() == {"version": 3}
    item = operator.get("/api/feedback?status=resolved").json()["items"][0]
    assert item["predicted_category"] == "soru" and item["predicted_priority"] == "normal"
    assert item["owner_email"] == USER["email"] and item["version"] == 3
    assert item["corrected_category"] == "hata" and item["corrected_priority"] == "yuksek"
    metrics = client.get("/api/feedback/metrics").json()
    assert metrics["evaluated_count"] == 1 and metrics["exact_match_accuracy"] == 0
    latest, previous = operator.get(url + "/changes").json()
    assert latest["actor_email"] == ADMIN["email"] and latest["version"] == 3
    assert latest["changes"] == {"status": {"before": "in_progress", "after": "resolved"}}
    assert previous["actor_email"] == USER["email"] and previous["changed_at"]
    assert previous["changes"] == {
        "status": {"before": "open", "after": "in_progress"},
        "corrected_category": {"before": "soru", "after": "hata"},
        "corrected_priority": {"before": "normal", "after": "yuksek"},
    }
    assert operator.put(url + "/review", json=dict(REVIEW, version=3, status="open")).status_code == 200


def test_review_access_and_validation(operator_record):
    operator, url = operator_record
    guest = TestClient(main.app)
    assert guest.get(url + "/changes").status_code == 401
    assert guest.put(url + "/review", json=REVIEW).status_code == 401
    assert guest.get("/api/feedback/workload").status_code == 401
    assert operator.get("/api/feedback/workload").status_code == 403
    assert client.put("/api/feedback/999/review", json=REVIEW).status_code == 404
    for override in [{"status": "bad"}, {"status": "untracked"}, {"corrected_priority": "bad"},
                     {"version": 0}, {"predicted_category": "hata"}, {"owner_email": ADMIN["email"]}]:
        assert operator.put(url + "/review", json={**REVIEW, **override}).status_code == 422
    assert client.get(url + "/changes").json() == []
    assert client.get("/api/feedback?status=bad").status_code == 422
    assert client.get("/api/feedback/export?status=bad").status_code == 422


def test_workload_filters_and_export(operator_record, monkeypatch):
    import csv
    import io

    operator, url = operator_record
    assert operator.put(url + "/review", json=REVIEW).status_code == 200
    monkeypatch.setattr(main, "MODEL", "another-model")
    for priority in ["yuksek", "normal"]:
        assert client.post("/api/feedback", json=dict(
            message="Yönetici talebi", predicted_priority="normal", corrected_priority=priority,
            predicted_category="diger", corrected_category="hata",
        )).status_code == 201
    counts = client.get("/api/feedback/workload").json()
    assert counts == dict(open=2, in_progress=1, resolved=0, urgent=2, untracked=0)
    assert client.get("/api/feedback/metrics").json()["evaluated_count"] == 2
    query = "?status=active&priority=yuksek&category=hata"
    assert client.get("/api/feedback" + query).json()["total"] == counts["urgent"]
    assert operator.get("/api/feedback" + query).json()["total"] == 1
    exported = client.get("/api/feedback/export" + query)
    rows = list(csv.DictReader(io.StringIO(exported.text.lstrip("\ufeff"))))
    assert [r["status"] for r in rows] == ["in_progress", "open"]
    assert rows[0]["corrected_category"] == "hata" and rows[0]["message"] == "Rapor açılmıyor"
    assert client.put(url + "/review", json=dict(REVIEW, version=2, status="resolved")).status_code == 200
    assert client.get("/api/feedback/workload").json()["urgent"] == 1
    assert operator.get("/api/feedback" + query).json()["total"] == 0


def test_concurrent_reviews_only_one_wins(operator_record):
    from concurrent.futures import ThreadPoolExecutor

    operator, url = operator_record
    with ThreadPoolExecutor(max_workers=2) as pool:
        requests = [
            pool.submit(actor.put, url + "/review", json=dict(REVIEW, status=status))
            for actor, status in [(operator, "in_progress"), (client, "resolved")]
        ]
    assert sorted(request.result().status_code for request in requests) == [200, 409]
    assert len(operator.get(url + "/changes").json()) == 1


def test_review_rolls_back_if_history_write_fails(operator_record):
    _, url = operator_record
    with closing(main.open_feedback_db()) as db:
        db.execute("""CREATE TRIGGER fail_history BEFORE INSERT ON feedback_changes
                      BEGIN SELECT RAISE(ABORT, 'history error'); END""")
    with pytest.raises(sqlite3.IntegrityError, match="history error"):
        client.put(url + "/review", json=REVIEW)
    original = client.get("/api/feedback").json()["items"][0]
    assert original["version"] == 1 and original["status"] == "open"
    assert original["corrected_priority"] == "normal"


def mock_ollama(monkeypatch, status=200, data=None, error=None):
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def aclose(self): pass
        async def post(self, url, json, timeout=None):
            assert json["stream"] is False
            assert json["format"]["properties"]["category"]
            assert json["format"]["properties"]["priority"]
            if error: raise error
            return httpx.Response(status, json=data, request=httpx.Request("POST", url))
    monkeypatch.setattr(main.httpx, "AsyncClient", FakeClient)


def test_page():
    response = client.get("/")
    assert response.status_code == 200
    assert "<app-root>" in response.text
    assert "AI Talep Analizi" in response.text
    assert response.headers["X-Request-ID"]
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"


def test_additional_pages():
    dashboard = client.get("/dashboard")
    history = client.get("/history")
    assert dashboard.status_code == 200
    assert history.status_code == 200
    assert "<app-root>" in dashboard.text
    assert "<app-root>" in history.text


def test_readiness_reports_unavailable_model(monkeypatch):
    async def unavailable_health(request):
        return {"ollama_available": True, "model": main.MODEL, "model_ready": False}

    monkeypatch.setattr(main, "health", unavailable_health)
    response = client.get("/api/ready")
    assert response.status_code == 503
    assert response.json()["detail"]["status"] == "not_ready"


def test_asset_path_traversal_is_not_served():
    response = main.angular_asset("../../main.py")
    assert response.status_code == 404


def test_success(monkeypatch):
    import json
    mock_ollama(monkeypatch, data={"message": {"content": json.dumps(RESULT)}})
    response = client.post("/api/analyze", json={"message": "Video açılmıyor."})
    assert response.status_code == 200
    assert response.json() == RESULT


def test_analyze_closes_fallback_client(monkeypatch):
    import json as json_module

    class FakeClient:
        closed = False

        async def post(self, url, json, timeout=None):
            return httpx.Response(
                200,
                json={"message": {"content": json_module.dumps(RESULT)}},
                request=httpx.Request("POST", url),
            )

        async def aclose(self):
            self.closed = True

    fake_client = FakeClient()
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda: fake_client)
    response = client.post("/api/analyze", json={"message": "Video açılmıyor."})
    assert response.status_code == 200
    assert fake_client.closed


def test_blank():
    assert client.post("/api/analyze", json={"message": "      "}).status_code == 422


def test_invalid_output(monkeypatch):
    mock_ollama(monkeypatch, data={"message": {"content": '{"category":"unknown"}'}})
    assert client.post("/api/analyze", json={"message": "Video açılmıyor."}).status_code == 502


def test_invalid_priority(monkeypatch):
    import json
    result = {**RESULT, "priority": "kritik"}
    mock_ollama(monkeypatch, data={"message": {"content": json.dumps(result)}})
    assert client.post("/api/analyze", json={"message": "Video açılmıyor."}).status_code == 502


def test_feedback_metrics_and_export(monkeypatch, tmp_path):
    import csv
    import io

    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    feedback = {
        "message": "=1+1 şeklinde hata oluşuyor.",
        "predicted_category": "soru",
        "corrected_category": "hata",
        "predicted_priority": "normal",
        "corrected_priority": "yuksek",
    }
    assert client.post("/api/feedback", json={**feedback, "message": "    "}).status_code == 422
    saved = client.post("/api/feedback", json=feedback)
    assert saved.status_code == 201
    assert saved.json() == {"saved": True}

    listed = client.get("/api/feedback").json()
    assert len(listed["items"]) == 1
    assert listed["items"][0]["message"] == feedback["message"]

    metrics = client.get("/api/feedback/metrics").json()
    assert metrics == {
        "evaluated_count": 1,
        "category_accuracy": 0,
        "priority_accuracy": 0,
        "exact_match_accuracy": 0,
        "category_counts": {"hata": 1},
        "priority_counts": {"yuksek": 1},
    }

    exported = client.get("/api/feedback/export")
    rows = list(csv.reader(io.StringIO(exported.text.lstrip("\ufeff"))))
    assert rows[1][0] == "'=1+1 şeklinde hata oluşuyor."
    assert rows[1][3] == "hata"


def test_feedback_search_filters_and_pagination(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    entries = [
        ("Excel raporu nasıl alınır?", "soru", "dusuk"),
        ("Excel dışa aktarma özelliği", "ozellik_istegi", "dusuk"),
        ("Video yükleme hatası", "hata", "yuksek"),
    ]
    for message, category, priority in entries:
        response = client.post("/api/feedback", json={
            "message": message,
            "predicted_category": category,
            "corrected_category": category,
            "predicted_priority": priority,
            "corrected_priority": priority,
        })
        assert response.status_code == 201

    filtered = client.get(
        "/api/feedback",
        params={"search": "EXCEL", "category": "ozellik_istegi", "priority": "dusuk"},
    ).json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["message"] == "Excel dışa aktarma özelliği"
    assert client.get("/api/feedback", params={"search": "%"}).json()["total"] == 0

    page = client.get("/api/feedback", params={"limit": 1, "offset": 1}).json()
    assert page["total"] == 3
    assert len(page["items"]) == 1
    assert page["items"][0]["message"] == "Excel dışa aktarma özelliği"
    assert client.get("/api/feedback", params={"limit": 101}).status_code == 422


def test_feedback_date_range_and_filtered_export(monkeypatch, tmp_path):
    import csv
    import io

    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    for index in range(1, 4):
        response = client.post("/api/feedback", json={
            "message": f"Talep {index}",
            "predicted_category": "soru",
            "corrected_category": "hata" if index == 2 else "soru",
            "predicted_priority": "normal",
            "corrected_priority": "yuksek" if index == 2 else "normal",
        })
        assert response.status_code == 201

    with main.open_feedback_db() as connection:
        connection.execute(
            "UPDATE feedback SET created_at = CASE message "
            "WHEN 'Talep 1' THEN '2026-03-01T23:59:59+00:00' "
            "WHEN 'Talep 2' THEN '2026-03-02T00:00:00+00:00' "
            "WHEN 'Talep 3' THEN '2026-03-03T00:00:00+00:00' END"
        )

    params = {"date_from": "2026-03-02", "date_to": "2026-03-02"}
    listed = client.get("/api/feedback", params=params)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["message"] == "Talep 2"

    exported = client.get(
        "/api/feedback/export",
        params={**params, "category": "hata", "priority": "yuksek"},
    )
    rows = list(csv.reader(io.StringIO(exported.text.lstrip("\ufeff"))))
    assert len(rows) == 2
    assert rows[1][0] == "Talep 2"

    invalid_range = {"date_from": "2026-03-03", "date_to": "2026-03-02"}
    assert client.get("/api/feedback", params=invalid_range).status_code == 422
    assert client.get("/api/feedback/export", params=invalid_range).status_code == 422


@pytest.mark.parametrize("status,error,expected", [
    (404, None, 502),
    (200, httpx.ConnectError("offline"), 503),
    (200, httpx.ReadTimeout("timeout"), 504),
])
def test_errors(monkeypatch, status, error, expected):
    mock_ollama(monkeypatch, status=status, data={}, error=error)
    assert client.post("/api/analyze", json={"message": "Video açılmıyor."}).status_code == expected


def test_feedback_database_uses_concurrent_access_settings(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "FEEDBACK_DB", tmp_path / "feedback.sqlite3")
    with main.open_feedback_db() as connection:
        assert connection.execute("PRAGMA journal_mode").fetchone()[0].lower() == "wal"
        assert connection.execute("PRAGMA synchronous").fetchone()[0] == 1


def test_analyze_rate_limit(monkeypatch):
    main.rate_limit_buckets.clear()
    monkeypatch.setattr(main, "RATE_LIMIT_MAX_REQUESTS", 1)
    monkeypatch.setattr(main, "RATE_LIMIT_WINDOW_SECONDS", 60)
    mock_ollama(monkeypatch, data={"message": {"content": json.dumps(RESULT)}})

    assert client.post("/api/analyze", json={"message": "Video açılmıyor."}).status_code == 200
    limited = client.post("/api/analyze", json={"message": "Video açılmıyor."})
    assert limited.status_code == 429
    assert limited.headers["Retry-After"]
    assert limited.headers["X-Request-ID"]
    main.rate_limit_buckets.clear()
