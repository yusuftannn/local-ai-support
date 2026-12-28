import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { IconComponent } from './icon.component';
import { AuthService } from './auth.service';
import { ApiService } from './api.service';

@Component({
  selector: 'app-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent, NgTemplateOutlet],
  styleUrl: './layout.component.css',
  template: `
    <ng-template #menu>
      <div class="sidebar">
        <a class="brand" [routerLink]="admin() ? '/dashboard' : '/'" (click)="drawer.close()">
          <img src="mark.svg" alt="" />TalepAI
        </a>
        <nav aria-label="Ana menü">
          <small>{{ admin() ? 'Yönetim' : 'Çalışma alanı' }}</small>
          @for (item of links; track item.path) {
            @if (admin() || !item.admin) {
              <a
                [routerLink]="item.path"
                routerLinkActive="active"
                [routerLinkActiveOptions]="{
                  paths: 'exact',
                  queryParams: 'ignored',
                  matrixParams: 'ignored',
                  fragment: 'ignored',
                }"
                ariaCurrentWhenActive="page"
                (click)="drawer.close()"
              >
                <app-icon [name]="item.icon" />{{
                  item.path === '/history' && admin() ? 'Tüm kayıtlar' : item.title
                }}
              </a>
            }
          }
        </nav>
        <div class="bottom">
          <div class="model">
            <span class="dot" [class.ready]="health()?.model_ready"></span>
            {{
              health() === undefined
                ? 'Kontrol ediliyor…'
                : health()?.model_ready
                  ? 'Model hazır'
                  : health()?.ollama_available
                    ? 'Model yüklenmeli'
                    : 'Model çevrimdışı'
            }}
            <span>{{ health()?.model || 'Yerel model' }}</span>
          </div>
          @if (logoutError()) {
            <p role="alert" class="error">Çıkış yapılamadı. Tekrar deneyin.</p>
          }
          <div class="profile">
            <span class="avatar">{{ initials() }}</span>
            <div>
              {{ auth.user()?.name }}<span>{{ admin() ? 'Yönetici' : 'Kullanıcı' }}</span>
            </div>
            <button class="icon-btn" aria-label="Çıkış yap" title="Çıkış yap" (click)="logout()">
              <app-icon name="exit" />
            </button>
          </div>
        </div>
      </div>
    </ng-template>
    <aside><ng-container *ngTemplateOutlet="menu" /></aside>
    <header>
      <button class="icon-btn" aria-label="Menüyü aç" (click)="drawer.showModal()">
        <app-icon name="menu" />
      </button>
      <div class="brand"><img src="mark.svg" alt="" />TalepAI</div>
    </header>
    <dialog
      #drawer
      aria-label="Ana menü"
      (click)="$event.target === drawer && drawer.close()"
      (window:resize)="closeIfDesktop(drawer)"
    >
      <button class="icon-btn close" aria-label="Menüyü kapat" (click)="drawer.close()">
        <app-icon name="close" />
      </button>
      <ng-container *ngTemplateOutlet="menu" />
    </dialog>
    <main>
      <div class="content"><router-outlet /></div>
    </main>
  `,
})
export class LayoutComponent {
  readonly auth = inject(AuthService);
  readonly admin = computed(() => this.auth.user()?.role === 'admin');
  readonly initials = computed(() =>
    this.auth
      .user()
      ?.name.split(' ')
      .map((n) => n[0])
      .join(''),
  );
  readonly health = toSignal(
    inject(ApiService)
      .health()
      .pipe(catchError(() => of(null))),
  );
  readonly logoutError = signal(false);
  readonly links = [
    { path: '/dashboard', title: 'Genel bakış', icon: 'dashboard', admin: true },
    { path: '/', title: 'Talep analizi', icon: 'spark', admin: false },
    { path: '/history', title: 'Kayıtlarım', icon: 'history', admin: false },
    { path: '/users', title: 'Kullanıcılar', icon: 'users', admin: true },
  ] as const;

  logout() {
    this.auth.logout().subscribe({ error: () => this.logoutError.set(true) });
  }
  closeIfDesktop(drawer: HTMLDialogElement) {
    if (window.innerWidth > 940 && drawer.open) drawer.close();
  }
}
