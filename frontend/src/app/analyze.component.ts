import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';
import { ApiService, AnalysisResult, labels } from './api.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-analyze',
  imports: [FormsModule, IconComponent],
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
  saved = signal(false);
  saveError = signal(false);
  copyStatus = signal('');
  consent = false;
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
    this.saved.set(false);
    this.saveError.set(false);
    this.copyStatus.set('');
    this.consent = false;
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
    if (!item || !this.consent || this.saving() || this.saved()) return;
    this.saving.set(true);
    this.saveError.set(false);
    this.api
      .saveFeedback({
        message: this.message,
        predicted_category: item.category,
        corrected_category: this.correctedCategory,
        predicted_priority: item.priority,
        corrected_priority: this.correctedPriority,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.saved.set(true);
          dialog.close();
        },
        error: () => this.saveError.set(true),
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
