import { Component, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  styleUrl: './layout.component.css',
  template: `
    <div class="page" [class.sidebar-open]="sidebarOpen">
      <aside class="sidebar" id="app-sidebar" aria-label="Ana menü">
        <a class="brand" routerLink="/" (click)="closeSidebar()">
          <span class="brand-mark">AI</span>
          <span class="brand-copy"><strong>Talep Analizi</strong><small>Destek çalışma alanı</small></span>
        </a>
        <div class="sidebar-section-label">ÇALIŞMA ALANI</div>
        <nav class="sidebar-nav" aria-label="Sayfa gezinmesi">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page" (click)="closeSidebar()">
            <span class="sidebar-icon" aria-hidden="true">⌂</span><span>Yeni analiz</span>
          </a>
          <a routerLink="/dashboard" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="closeSidebar()">
            <span class="sidebar-icon" aria-hidden="true">▦</span><span>Yönetim paneli</span>
          </a>
          <a routerLink="/history" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="closeSidebar()">
            <span class="sidebar-icon" aria-hidden="true">◷</span><span>Geçmiş</span>
          </a>
        </nav>
        <div class="sidebar-bottom">
          <a class="sidebar-docs" href="/docs" (click)="closeSidebar()">
            <span class="sidebar-icon" aria-hidden="true">?</span><span>API dokümantasyonu</span>
          </a>
          <div class="sidebar-note">Tüm analizler bu cihazda, yerel modelle gerçekleştirilir.</div>
        </div>
      </aside>
      <div class="workspace">
        <header class="mobile-topbar">
          <button type="button" class="menu-toggle" aria-label="Menüyü aç" aria-controls="app-sidebar" [attr.aria-expanded]="sidebarOpen" (click)="toggleSidebar()">
            <span></span><span></span><span></span>
          </button>
          <a class="brand" routerLink="/" (click)="closeSidebar()">
            <span class="brand-mark">AI</span><span>Talep Analizi</span>
          </a>
        </header>
        <div class="content"><ng-content /></div>
        <footer class="footer">AI Talep Analizi · Destek operasyonları için akıllı çalışma alanı</footer>
      </div>
      @if (sidebarOpen) {
        <button type="button" class="sidebar-backdrop" aria-label="Menüyü kapat" (click)="closeSidebar()"></button>
      }
    </div>
  `,
})
export class LayoutComponent {
  @Input() title = '';
  sidebarOpen = false;

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  closeSidebar(): void {
    this.sidebarOpen = false;
  }
}
