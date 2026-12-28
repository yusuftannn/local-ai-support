import { Component, Input } from '@angular/core';

const icons = {
  mail: 'M4 4.5h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2v-11q0-2 2-2ZM3 6l9 7 9-7',
  lock: 'M6.5 10h11q2 0 2 2v7q0 2-2 2h-11q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 14v3',
  eye: 'M1.5 12Q12-4 22.5 12Q12 28 1.5 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  hidden: 'M2 2l20 20M9 5q8-2 13 7l-3 4M6 7l-4 5q5 9 15 6M10 10a3 3 0 0 0 4 4',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4.5 21v-1a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v1',
  shield: 'M12 2Q7 5 3.5 5v6q0 7 8.5 11 8.5-4 8.5-11V5Q17 5 12 2ZM8.5 12l2.3 2.3 4.7-5',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  dashboard: 'M3 3h7v9H3zM14 3h7v6h-7zM3 16h7v5H3zM14 13h7v8h-7z',
  users: 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-1q0-5 7-5t7 5v1M17 4a4 4 0 0 1 0 8m1 3q4 1 4 6',
  history: 'M3 11a9 9 0 1 1 2 7m-2-13v6h6M12 7v5l3 2',
  spark:
    'M10 3C11 11 12 12 19 13 12 14 11 15 10 22 9 15 8 14 1 13 8 12 9 11 10 3ZM19 2v7m-3.5-3.5h7',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M5 5l14 14M5 19 19 5',
  exit: 'M10 3H5Q3 3 3 5v14q0 2 2 2h5M9 12h13m-5-5 5 5-5 5',
  message: 'M5 3h14q2 0 2 2v11q0 2-2 2H9l-6 4V5q0-2 2-2ZM8 8h8m-8 5h5',
  copy: 'M11 8h8q2 0 2 2v10q0 2-2 2h-8q-2 0-2-2V10q0-2 2-2ZM15 5V4q0-2-2-2H5q-2 0-2 2v10q0 2 2 2h1',
  check: 'm4 12 5 5 11-11',
  download: 'M12 2v13m-5-5 5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3',
  cpu: 'M5 5h14v14H5ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9Z',
  edit: 'M4 15 16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5',
  filter:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  layers: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  chart: 'M5 20v-6m7 6V4m7 16V9',
};

@Component({
  selector: 'app-icon',
  host: { 'aria-hidden': 'true' },
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path [attr.d]="icons[name]" />
  </svg>`,
})
export class IconComponent {
  readonly icons = icons;
  @Input({ required: true }) name!: keyof typeof icons;
}
