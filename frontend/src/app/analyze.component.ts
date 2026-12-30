import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';
import { ApiService, AnalysisResult, labels } from './api.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-analyze',
  imports: [FormsModule, IconComponent, RouterLink],
  templateUrl: './analyze.component.html',
  styleUrl: './analyze.component.css',
})
export class AnalyzeComponent {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  readonly labels = labels;
  readonly examples = [
    [
      'Hata bildirimi',
      'Video yükledim ama ikinci sahnede görüntü donuyor. Farklı tarayıcılarda da aynı sorunu yaşıyorum.',
    ],
    [
      'Özellik isteği',
      'Aylık satış raporlarını Excel dosyası olarak indirme seçeneği ekleyebilir misiniz?',
    ],
    ['Soru', 'Hesabımın e-posta adresini nasıl değiştirebilirim?'],
  ];
  message = '';
  result = signal<AnalysisResult | null>(null);
  error = signal('');
  requestId = signal('');
  loading = signal(false);
  output = signal(false);
  saving = signal(false);
  savedId = signal<number | null>(null);
  saveError = signal('');
  duplicate = signal<{ id: number; status: string } | null>(null);
  private submissionKey = '';
  copyStatus = signal('');
  consent = false;
  includeAnalysis = false;
  correctedCategory = '';
  correctedPriority = '';

  setMessage(value: string) {
    this.message = value;
    this.reset();
    this.output.set(false);
  }

  private reset() {
    this.result.set(null);
    this.error.set('');
    this.requestId.set('');
    this.savedId.set(null);
    this.saveError.set('');
    this.resetConsent();
    this.submissionKey = '';
    this.copyStatus.set('');
  }

  resetConsent() {
    this.consent = false;
    this.includeAnalysis = false;
    this.duplicate.set(null);
  }

  showOutput(active: boolean) {
    this.output.set(active);
    if (window.matchMedia('(max-width: 760px)').matches) window.scrollTo(0, 0);
  }

  analyze() {
    if (this.loading() || this.saving() || this.message.trim().length < 5) return;
    this.reset();
    this.showOutput(true);
    this.loading.set(true);
    this.request = this.api
      .analyze(this.message)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.result.set(result);
          this.correctedCategory = result.category;
          this.correctedPriority = result.priority;
        },
        error: (err) => {
          this.error.set(
            typeof err.error?.detail === 'string'
              ? err.error.detail
              : 'Analiz yanıtı alınamadı. Bağlantınızı kontrol edin.',
          );
          this.requestId.set(err.headers?.get('X-Request-ID') || '');
        },
      });
  }

  cancel() {
    this.request?.unsubscribe();
    this.showOutput(false);
  }

  saveFeedback(dialog: HTMLDialogElement) {
    const item = this.result();
    if (!item || !this.consent || this.saving() || this.savedId()) return;
    // Keep the same key if the server committed but the response was lost.
    this.submissionKey ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    this.saving.set(true);
    this.saveError.set('');
    this.api
      .saveFeedback(
        this.submissionKey,
        {
          message: this.message,
          predicted_category: item.category,
          corrected_category: this.correctedCategory,
          predicted_priority: item.priority,
          corrected_priority: this.correctedPriority,
          analysis: this.includeAnalysis
            ? { topic: item.topic, summary: item.summary, reply: item.reply }
            : undefined,
        },
        !this.duplicate(),
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: ({ id }) => {
          this.savedId.set(id);
          dialog.close();
        },
        error: (err) => {
          const detail = err.error?.detail;
          if (err.status === 409 && detail?.code === 'active_duplicate') {
            this.duplicate.set(detail);
            return;
          }
          this.saveError.set(
            err.status === 409 && typeof detail === 'string'
              ? detail
              : 'Kayıt doğrulanamadı. Tekrar deneyin.',
          );
        },
      });
  }

  async copyReply() {
    const item = this.result();
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.reply);
      if (this.result() === item) this.copyStatus.set('Kopyalandı');
    } catch {
      this.copyStatus.set('Metni elle seçip kopyalayın.');
    }
  }
}
