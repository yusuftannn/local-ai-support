import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, Subscription } from 'rxjs';
import {
  ApiService,
  FeedbackItem,
  disagreementKeys,
  disagreements,
  labels,
  statuses,
} from './api.service';
import { AuthService } from './auth.service';
import { IconComponent } from './icon.component';
import { ReviewComponent } from './review.component';

@Component({
  selector: 'app-history',
  imports: [FormsModule, IconComponent, ReviewComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.css',
})
export class HistoryComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changes = new Subject<void>();
  private loadSubscription?: Subscription;
  readonly admin = inject(AuthService).user()?.role === 'admin';
  readonly pageSize = 20;
  readonly labels = labels;
  readonly statuses = ['active', 'due_soon', 'overdue', ...statuses];
  readonly disagreements = disagreements;
  readonly disagreementKeys = disagreementKeys;
  readonly selected = signal<FeedbackItem | null>(null);
  readonly items = signal<FeedbackItem[]>([]);
  readonly failed = signal(false);
  readonly loading = signal(false);
  filtersOpen = false;
  readonly total = signal(0);
  offset = 0;
  search = '';
  category = '';
  priority = '';
  status = '';
  disagreement = '';
  dateFrom = '';
  dateTo = '';

  constructor() {
    this.changes.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.load(0));
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((query) => {
      const status = query.get('status') ?? '';
      const priority = query.get('priority') ?? '';
      const disagreement = query.get('disagreement');
      this.disagreement = disagreementKeys.find((key) => key === disagreement) ?? '';
      const ticket = query.get('ticket') ?? '';
      if (/^[0-9]{1,19}$/.test(ticket)) this.search = '#' + ticket;
      this.status = this.statuses.includes(status) ? status : '';
      this.priority = ['yuksek', 'normal', 'dusuk'].includes(priority) ? priority : '';
      if (this.status || this.priority || this.disagreement) this.filtersOpen = true;
      this.load(0);
    });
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
      .feedback(this.pageSize, this.offset, this.filters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (offset > 0 && offset >= data.total) {
            this.load(Math.max(0, Math.ceil(data.total / this.pageSize) - 1) * this.pageSize);
            return;
          }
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
    const ticket = this.route.snapshot.queryParamMap.get('ticket');
    if (ticket && this.search !== '#' + ticket) {
      this.workloadChanged();
      return;
    }
    this.changes.next();
  }
  workloadChanged() {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        status: this.status || null,
        priority: this.priority || null,
        disagreement: this.disagreement || null,
        ticket: /^#[0-9]{1,19}$/.test(this.search) ? this.search.slice(1) : null,
      },
      replaceUrl: true,
    });
  }
  clear() {
    const hasQuery =
      this.status ||
      this.priority ||
      this.disagreement ||
      this.route.snapshot.queryParamMap.has('ticket');
    this.disagreement = '';
    this.search = this.category = this.priority = this.status = this.dateFrom = this.dateTo = '';
    if (hasQuery) this.workloadChanged();
    else this.load(0);
  }
  reviewClosed(refresh: boolean) {
    this.selected.set(null);
    if (refresh) this.load(this.offset);
  }
  private filters() {
    return {
      search: this.search.trim(),
      category: this.category,
      priority: this.priority,
      status: this.status,
      disagreement: this.disagreement,
      date_from: this.dateFrom,
      date_to: this.dateTo,
    };
  }
  hasFilters() {
    return Object.values(this.filters()).some(Boolean);
  }
  invalidDates() {
    return Boolean(this.dateFrom && this.dateTo && this.dateFrom > this.dateTo);
  }
  exportUrl() {
    return this.api.feedbackExportUrl(this.filters());
  }
  pageCount() {
    return Math.ceil(this.total() / this.pageSize);
  }
  date(value: string) {
    return new Date(value).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
  }
}
