import { Routes } from '@angular/router';
import { authGuard, loginRedirectGuard } from './core/guards/auth.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';

/** Feature pages are lazy-loaded; the heavy Cornerstone bundle only loads on the beneficiary route. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  {
    path: 'login',
    canActivate: [loginRedirectGuard],
    title: 'Sign in',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivateChild: [authGuard], // canActivate would not rerun on child-to-child navigation
    loadComponent: () =>
      import('./features/layout/layout.component').then((m) => m.LayoutComponent),
    children: [
      {
        path: 'home',
        title: 'Home',
        loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'dashboard',
        title: 'Dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      ...(['all', 'cxr'] as const).flatMap((section) => {
        const path = section === 'cxr' ? 'cxr-assessment' : 'clinical-assessment';
        const title = section === 'cxr' ? 'CXR Assessment' : 'Clinical Assessment';
        return [
          {
            path,
            title,
            data: { section }, // bound to the component's `section` input
            loadComponent: () =>
              import('./features/clinical-assessment/case-list.component').then(
                (m) => m.CaseListComponent,
              ),
          },
          {
            path: `${path}/:id`,
            title: 'Beneficiary assessment',
            data: { section },
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./features/clinical-assessment/case-detail.component').then(
                (m) => m.CaseDetailComponent,
              ),
          },
        ];
      }),
    ],
  },
  { path: '**', redirectTo: 'home' },
];
