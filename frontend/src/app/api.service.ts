import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export const labels: Record<string, string> = {
  hata: 'Hata bildirimi',
  ozellik_istegi: 'Özellik isteği',
  soru: 'Soru',
  diger: 'Diğer',
  dusuk: 'Düşük',
  normal: 'Normal',
  yuksek: 'Yüksek',
  open: 'Açık',
  in_progress: 'İşlemde',
  resolved: 'Çözüldü',
  untracked: 'Durum belirtilmedi',
  active: 'Açık ve işlemde',
  overdue: 'Süresi geçenler',
  due_soon: 'Son 1 saat',
};

export const disagreements = {
  category: 'Kategori değişti',
  priority: 'Öncelik değişti',
  missed_high: 'Yüksek öncelik gözden kaçtı',
};
export type Disagreement = keyof typeof disagreements;
export const disagreementKeys = Object.keys(disagreements) as Disagreement[];

export const statuses = ['open', 'in_progress', 'resolved', 'untracked'] as const;
export type Status = (typeof statuses)[number];
export type Workload = Record<Status | 'urgent' | 'overdue' | 'due_soon', number>;

export interface AnalysisResult {
  category: 'hata' | 'ozellik_istegi' | 'soru' | 'diger';
  priority: 'dusuk' | 'normal' | 'yuksek';
  topic: string;
  summary: string;
  reply: string;
}

export interface Metrics {
  evaluated_count: number;
  disagreements: Record<Disagreement, number>;
  category_accuracy: number | null;
  priority_accuracy: number | null;
  exact_match_accuracy: number | null;
  category_counts: Record<string, number>;
  priority_counts: Record<string, number>;
}

export interface Health {
  ollama_available: boolean;
  model: string;
  model_ready: boolean;
}

export interface Review {
  version: number;
  status: Status;
  corrected_category: AnalysisResult['category'];
  corrected_priority: AnalysisResult['priority'];
}

export interface ReviewChange {
  note: string | null;
  version: number;
  actor_email: string;
  changed_at: string;
  changes: Partial<Record<Exclude<keyof Review, 'version'>, { before: string; after: string }>>;
}

export interface FeedbackItem extends Review {
  id: number;
  due_at: string | null;
  overdue: boolean;
  due_soon: boolean;
  topic: string | null;
  summary: string | null;
  reply: string | null;
  owner_email: string | null;
  message: string;
  model: string;
  predicted_category: string;
  predicted_priority: string;
  created_at: string;
}

export interface FeedbackFilters {
  search: string;
  category: string;
  priority: string;
  status: string;
  disagreement: string;
  date_from: string;
  date_to: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  analyze(message: string): Observable<AnalysisResult> {
    return this.http.post<AnalysisResult>('/api/analyze', { message }).pipe(
      map((result) => {
        if (!result || typeof result.reply !== 'string' || typeof result.summary !== 'string') {
          throw new Error('Analiz yanıtı beklenen formatta değil.');
        }
        return result;
      }),
    );
  }

  health(): Observable<Health> {
    return this.http.get<Health>('/api/health');
  }

  metrics(): Observable<Metrics> {
    return this.http.get<Metrics>('/api/feedback/metrics');
  }

  workload() {
    return this.http.get<Workload>('/api/feedback/workload');
  }

  updateReview(id: number, review: Review, note: string) {
    return this.http.put<{ version: number }>(`/api/feedback/${id}/review`, { ...review, note });
  }

  changes(id: number) {
    return this.http.get<ReviewChange[]>(`/api/feedback/${id}/changes`);
  }

  saveFeedback(
    key: string,
    payload: {
      message: string;
      predicted_category: string;
      corrected_category: string;
      predicted_priority: string;
      corrected_priority: string;
      analysis?: Pick<AnalysisResult, 'topic' | 'summary' | 'reply'>;
    },
    checkDuplicate: boolean,
  ) {
    return this.http.post<{ saved: boolean; id: number }>('/api/feedback', payload, {
      headers: { 'Idempotency-Key': key },
      params: { check_duplicate: checkDuplicate },
    });
  }

  feedback(
    limit: number,
    offset: number,
    filters: FeedbackFilters,
  ): Observable<{ total: number; items: FeedbackItem[] }> {
    const params = this.feedbackFilterParams(filters).set('limit', limit).set('offset', offset);
    return this.http.get<{ total: number; items: FeedbackItem[] }>('/api/feedback', { params });
  }

  feedbackExportUrl(filters: FeedbackFilters) {
    const query = this.feedbackFilterParams(filters).toString();
    return query ? `/api/feedback/export?${query}` : '/api/feedback/export';
  }

  private feedbackFilterParams(filters: FeedbackFilters) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) params = params.set(key, value);
    }
    return params;
  }
}
