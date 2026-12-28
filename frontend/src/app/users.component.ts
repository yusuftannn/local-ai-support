import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { AuthService } from './auth.service';
import { IconComponent } from './icon.component';

@Component({
  imports: [IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Kullanıcılar</h1>
        <p>Demo hesapları ve rol bazında erişim yetkileri.</p>
      </div>
    </div>
    @if (users(); as accounts) {
      <section class="card">
        <h2>Demo hesapları</h2>
        @for (user of accounts; track user.email) {
          <div class="account row">
            <span class="tile" [class.teal]="user.role === 'user'"
              ><app-icon [name]="user.role === 'admin' ? 'shield' : 'user'"
            /></span>
            <div>
              <strong>{{ user.name }}</strong>
              <p class="subtle">{{ user.email }}</p>
            </div>
            <span class="pill" [class.success]="user.role === 'user'">{{
              user.role === 'admin' ? 'Yönetici' : 'Kullanıcı'
            }}</span>
          </div>
        }
      </section>
    } @else if (users() === null) {
      <div role="alert" class="error">Kullanıcılar yüklenemedi.</div>
    }
    <section class="card">
      <h2>Rol yetkileri</h2>
      <table>
        <thead>
          <tr>
            <th>İşlem</th>
            <th>Kullanıcı</th>
            <th>Yönetici</th>
          </tr>
        </thead>
        <tbody>
          @for (permission of permissions; track permission.title) {
            <tr>
              <td>{{ permission.title }}</td>
              <td>
                @if (permission.all) {
                  <app-icon name="check" /><span>Var</span>
                } @else {
                  —<span>Yok</span>
                }
              </td>
              <td><app-icon name="check" /><span>Var</span></td>
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
  styles: `
    .card + .card {
      margin-top: 22px;
    }
    .account {
      padding-top: 18px;
      flex-wrap: wrap;
    }
    .pill {
      margin-left: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 12px;
      font-size: 14px;
    }
    th,
    td {
      padding: 14px 4px;
      text-align: center;
    }
    th,
    td:not(:first-child) {
      color: var(--muted);
    }
    th:first-child,
    td:first-child {
      text-align: left;
    }
    td {
      border-top: 1px solid var(--line);
    }
    td app-icon {
      margin: auto;
      color: #118367;
    }
    td span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    @media (max-width: 500px) {
      .account .tile {
        display: none;
      }
      th,
      td {
        font-size: 13px;
      }
    }
  `,
})
export class UsersComponent {
  readonly users = toSignal(
    inject(AuthService)
      .users()
      .pipe(catchError(() => of(null))),
  );
  readonly permissions = [
    { title: 'Talep analizi ve yanıt taslağı', all: true },
    { title: 'Değerlendirme kaydetme', all: true },
    { title: 'Kendi kayıtlarını görüntüleme', all: true },
    { title: 'Tüm kayıtları görüntüleme ve CSV indirme', all: false },
    { title: 'Model performansını izleme', all: false },
    { title: 'Kullanıcı ve yetki listesini görüntüleme', all: false },
  ];
}
