"""Demo accounts and process-local sessions for the single-worker app."""
import secrets
import threading
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field


class User(BaseModel):
    email: str
    name: str
    role: Literal["admin", "user"]


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


router = APIRouter(prefix="/api")
DEMO_USERS = {
    user.email: (user, password)
    for user, password in [
        (User(email="user@demo.com", name="Yusuf Tan User", role="user"), "User123!"),
        (User(email="admin@demo.com", name="Yusuf Tan", role="admin"), "Admin123!"),
    ]
}
COOKIE = "talep_session"
SESSION_SECONDS = 8 * 60 * 60
sessions: dict[str, tuple[User, float]] = {}
session_lock = threading.Lock()


def current_user(request: Request) -> User:
    token = request.cookies.get(COOKIE, "")
    with session_lock:
        session = sessions.get(token)
        if not session or session[1] <= time.monotonic():
            sessions.pop(token, None)
            raise HTTPException(401, "Lütfen yeniden giriş yapın.")
        return session[0]


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Bu işlem için yönetici yetkisi gerekiyor.")
    return user


@router.post("/login")
def login(body: Credentials, request: Request, response: Response) -> User:
    account = DEMO_USERS.get(body.email.strip().lower())
    if not account or account[1] != body.password:
        raise HTTPException(401, "E-posta adresi veya şifre hatalı.")
    token = secrets.token_urlsafe(32)
    now = time.monotonic()
    with session_lock:
        for key, (_, expiry) in list(sessions.items()):
            if expiry <= now:
                del sessions[key]
        sessions.pop(request.cookies.get(COOKIE, ""), None)
        sessions[token] = (account[0], now + SESSION_SECONDS)
    response.set_cookie(
        COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
        secure=request.url.scheme == "https", samesite="strict", path="/api",
    )
    return account[0]


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response):
    with session_lock:
        sessions.pop(request.cookies.get(COOKIE, ""), None)
    response.delete_cookie(COOKIE, path="/api")


@router.get("/me")
def me(user: User = Depends(current_user)) -> User:
    return user


@router.get("/users", dependencies=[Depends(require_admin)])
def users() -> list[User]:
    return [user for user, _ in DEMO_USERS.values()]
