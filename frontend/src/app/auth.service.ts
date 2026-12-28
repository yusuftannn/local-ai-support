import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, of, tap, throwError } from 'rxjs';

export interface User {
  email: string;
  name: string;
  role: 'admin' | 'user';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  readonly user = signal<User | null>(null);
  private changes =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('talep-session');

  constructor() {
    // The session cookie is shared across tabs. Clear the previous account's view.
    if (this.changes) this.changes.onmessage = () => location.replace('/login');
  }

  session() {
    return this.http.get<User>('/api/me').pipe(
      catchError(() => of(null)),
      tap((user) => this.user.set(user)),
    );
  }

  login(email: string, password: string) {
    return this.http.post<User>('/api/login', { email, password }).pipe(
      tap((user) => {
        this.user.set(user);
        this.changes?.postMessage('login');
      }),
    );
  }

  users() {
    return this.http.get<User[]>('/api/users');
  }

  logout() {
    return this.http.post<void>('/api/logout', {}).pipe(tap(() => this.endSession()));
  }

  endSession() {
    this.user.set(null);
    this.changes?.postMessage('logout');
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}

export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  return next(req).pipe(
    catchError((error) => {
      if (error.status === 401 && auth.user() && req.url !== '/api/me' && req.url !== '/api/login')
        auth.endSession();
      return throwError(() => error);
    }),
  );
};
