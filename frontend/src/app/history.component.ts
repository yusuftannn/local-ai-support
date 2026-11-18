import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { ApiService, FeedbackItem } from './api.service';
import { LayoutComponent } from './layout.component';

@Component({ selector: 'app-history', standalone: true, imports: [FormsModule, LayoutComponent], templateUrl: './history.component.html' })
export class HistoryComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly filterChanges = new Subject<void>();
  private loadSubscription: Subscription | null = null;
  readonly pageSize = 20;
  offset = 0; total = 0; items: FeedbackItem[] = []; search = ''; category = ''; priority = ''; dateFrom = ''; dateTo = ''; failed = false;
  readonly labels: Record<string, string> = { hata: 'Hata bildirimi', ozellik_istegi: 'Özellik isteği', soru: 'Soru', diger: 'Diğer', dusuk: 'Düşük', normal: 'Normal', yuksek: 'Yüksek' };
  ngOnInit() {
    this.filterChanges
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.offset = 0;
        this.load();
      });
    this.load();
  }
  load() {
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = null;
    if (this.dateRangeInvalid()) {
      this.total = 0;
      this.items = [];
      this.failed = false;
      return;
    }
    this.loadSubscription = this.api.feedback(this.pageSize, this.offset, this.search.trim(), this.category, this.priority, this.dateFrom, this.dateTo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => { this.total = data.total; this.items = data.items; this.failed = false; },
        error: () => { this.total = 0; this.failed = true; this.items = []; },
      });
  }
  filterChanged() { this.filterChanges.next(); }
  dateRangeInvalid() { return Boolean(this.dateFrom && this.dateTo && this.dateFrom > this.dateTo); }
  exportUrl() { return this.api.feedbackExportUrl(this.search.trim(), this.category, this.priority, this.dateFrom, this.dateTo); }
  previous() { this.offset = Math.max(0, this.offset - this.pageSize); this.load(); }
  next() { if (this.offset + this.pageSize < this.total) { this.offset += this.pageSize; this.load(); } }
  pageCount() { return Math.ceil(this.total / this.pageSize); }
  label(value: string) { return this.labels[value] || value; }
  messagePreview(message: string) { return message.length > 180 ? message.slice(0, 180) + '…' : message; }
  date(value: string) { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }); }
}
