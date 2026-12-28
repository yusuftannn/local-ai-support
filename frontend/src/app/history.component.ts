import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, Subscription } from 'rxjs';
import { ApiService, FeedbackItem, labels } from './api.service';
import { AuthService } from './auth.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-history',
  imports: [FormsModule, IconComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.css',
})
export class HistoryComponent {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changes = new Subject<void>();
  private loadSubscription?: Subscription;
  readonly admin = inject(AuthService).user()?.role === 'admin';
  readonly pageSize = 20;
  readonly labels = labels;
  readonly items = signal<FeedbackItem[]>([]);
  readonly failed = signal(false);
  readonly loading = signal(false);
  filtersOpen = false;
  readonly total = signal(0);
  offset = 0;
  search = '';
  category = '';
  priority = '';
  dateFrom = '';
  dateTo = '';

  constructor() {
    this.changes.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.load(0));
    this.load(0);
  }

  load(offset: number) {
    this.loadSubscription?.unsubscribe();
    this.offset = offset;
    this.failed.set(false);
    if (this.invalidDates()) {
      this.items.set([]);
      this.total.set(0);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.loadSubscription = this.api
      .feedback(
        this.pageSize,
        this.offset,
        this.search.trim(),
        this.category,
        this.priority,
        this.dateFrom,
        this.dateTo,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.total.set(data.total);
          this.items.set(data.items);
          this.loading.set(false);
        },
        error: () => {
          this.total.set(0);
          this.failed.set(true);
          this.items.set([]);
          this.loading.set(false);
        },
      });
  }
  filterChanged() {
    this.changes.next();
  }
  clear() {
    this.search = this.category = this.priority = this.dateFrom = this.dateTo = '';
    this.load(0);
  }
  invalidDates() {
    return Boolean(this.dateFrom && this.dateTo && this.dateFrom > this.dateTo);
  }
  exportUrl() {
    return this.api.feedbackExportUrl(
      this.search.trim(),
      this.category,
      this.priority,
      this.dateFrom,
      this.dateTo,
    );
  }
  pageCount() {
    return Math.ceil(this.total() / this.pageSize);
  }
  date(value: string) {
    return new Date(value).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
  }
}
