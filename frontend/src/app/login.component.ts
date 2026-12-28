import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-login',
  imports: [FormsModule, IconComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly accounts = [
    { label: 'Kullanıcı', email: 'user@demo.com', password: 'User123!', icon: 'user' },
    { label: 'Yönetici', email: 'admin@demo.com', password: 'Admin123!', icon: 'shield' },
  ] as const;
  email = '';
  password = '';
  visible = false;
  pending = signal(false);
  error = signal('');

  login(email = this.email, password = this.password) {
    if (this.pending()) return;
    this.pending.set(true);
    this.error.set('');
    this.auth.login(email.trim(), password).subscribe({
      next: (user) =>
        void this.router.navigateByUrl(user.role === 'admin' ? '/dashboard' : '/', {
          replaceUrl: true,
        }),
      error: (err) => {
        this.pending.set(false);
        this.error.set(
          err.status === 401
            ? 'E-posta adresi veya şifre hatalı.'
            : 'Sunucuya ulaşılamadı. Tekrar deneyin.',
        );
      },
    });
  }
}
