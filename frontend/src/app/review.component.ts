import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, FeedbackItem, labels, Review, ReviewChange, statuses } from './api.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-review',
  imports: [FormsModule, IconComponent],
  templateUrl: './review.component.html',
  styleUrl: './review.component.css',
})
export class ReviewComponent {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly item = input.required<FeedbackItem>();
  readonly closed = output<boolean>();
  readonly labels = labels;
  readonly statuses = statuses;
  readonly fields = [
    { key: 'status', title: 'Durum' },
    { key: 'corrected_category', title: 'Kategori' },
    { key: 'corrected_priority', title: 'Öncelik' },
  ] as const;
  readonly history = signal<ReviewChange[] | null>(null);
  readonly historyError = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly copyStatus = signal('');
  refresh = false;
  note = '';
  draft!: Review;

  ngOnInit() {
    const { version, status, corrected_category, corrected_priority } = this.item();
    this.draft = { version, status, corrected_category, corrected_priority };
    this.loadHistory();
  }

  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
  }

  async copyReply() {
    const reply = this.item().reply;
    if (!reply) return;
    try {
      await navigator.clipboard.writeText(reply);
      this.copyStatus.set('Taslak kopyalandı.');
    } catch {
      this.copyStatus.set('Metni elle seçip kopyalayın.');
    }
  }

  loadHistory() {
    this.historyError.set(false);
    this.api
      .changes(this.item().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (entries) => this.history.set(entries),
        error: () => this.historyError.set(true),
      });
  }

  changed() {
    return (
      !!this.note.trim() || this.fields.some(({ key }) => this.draft[key] !== this.item()[key])
    );
  }

  save() {
    if (!this.changed() || this.saving() || this.refresh) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .updateReview(this.item().id, this.draft, this.note.trim())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.refresh = true;
          this.dialog().nativeElement.close();
        },
        error: (err) => {
          this.refresh = err.status === 409 || err.status === 404;
          this.error.set(
            this.refresh
              ? 'Kayıt değişti veya artık erişilemiyor. Pencereyi kapatınca liste yenilenecek.'
              : 'Değişiklikler kaydedilemedi. Tekrar deneyin.',
          );
        },
      });
  }

  date(value: string) {
    return new Date(value).toLocaleString('tr-TR');
  }
}
