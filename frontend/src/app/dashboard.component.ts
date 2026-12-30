import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { ApiService, disagreementKeys, disagreements, labels, statuses } from './api.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, IconComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
  readonly statuses = statuses;
  readonly disagreements = disagreements;
  readonly disagreementKeys = disagreementKeys;
  readonly workload = toSignal(
    inject(ApiService)
      .workload()
      .pipe(catchError(() => of(null))),
  );
  readonly metrics = toSignal(
    inject(ApiService)
      .metrics()
      .pipe(catchError(() => of(null))),
  );
  readonly labels = labels;
  readonly charts = [
    {
      title: 'Kategori dağılımı',
      field: 'category_counts',
      keys: ['hata', 'ozellik_istegi', 'soru', 'diger'],
    },
    { title: 'Öncelik dağılımı', field: 'priority_counts', keys: ['yuksek', 'normal', 'dusuk'] },
  ] as const;
  readonly stats = [
    { title: 'Değerlendirilen', field: 'evaluated_count', icon: 'message' },
    { title: 'Kategori uyumu', field: 'category_accuracy', icon: 'layers' },
    { title: 'Öncelik uyumu', field: 'priority_accuracy', icon: 'chart' },
    { title: 'Tam eşleşme', field: 'exact_match_accuracy', icon: 'check' },
  ] as const;
  percent(value: number | null) {
    return value === null
      ? '—'
      : value.toLocaleString('tr-TR', { style: 'percent', maximumFractionDigits: 1 });
  }
}
