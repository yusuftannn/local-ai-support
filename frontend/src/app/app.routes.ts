import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';
import { LayoutComponent } from './layout.component';
import { LoginComponent } from './login.component';
import { AnalyzeComponent } from './analyze.component';
import { DashboardComponent } from './dashboard.component';
import { HistoryComponent } from './history.component';
import { UsersComponent } from './users.component';

const sessionGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const login = route.routeConfig?.path === 'login';
  return inject(AuthService)
    .session()
    .pipe(
      map((user) => {
        if (!user) return login || router.parseUrl('/login');
        if (login) return router.parseUrl(user.role === 'admin' ? '/dashboard' : '/');
        return !route.data['admin'] || user.role === 'admin' || router.parseUrl('/');
      }),
    );
};

export const routes: Routes = [
  { path: 'login', component: LoginComponent, canActivate: [sessionGuard] },
  {
    path: '',
    component: LayoutComponent,
    canActivateChild: [sessionGuard],
    children: [
      { path: '', component: AnalyzeComponent },
      { path: 'dashboard', component: DashboardComponent, data: { admin: true } },
      { path: 'history', component: HistoryComponent },
      { path: 'users', component: UsersComponent, data: { admin: true } },
    ],
  },
  { path: '**', redirectTo: '' },
];
