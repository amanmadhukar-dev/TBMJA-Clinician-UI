import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { SessionTimeoutService } from '../../core/services/session-timeout.service';
import { ErrorBoundaryComponent } from '../../shared/components/error-boundary.component';
import { ZardButtonComponent } from 'Common-UI/v2/ui/button';

/** Authenticated shell. PRD: Clinical Specialist Home shows the Clinical Assessment card and the Dashboard tab only. */
@Component({
  selector: 'app-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ErrorBoundaryComponent,
    ZardButtonComponent,
  ],
  template: `
    <header class="sticky top-0 z-10 border-b bg-card">
      <div class="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 md:px-6">
        <a routerLink="/home" class="flex items-center gap-3 font-semibold text-primary">
          <img class="h-8 w-auto" src="images/MMULOGO.png" alt="Piramal Swasthya" />
          TBMJA Clinical Specialist
        </a>
        <div class="flex items-center gap-4">
          <div class="hidden text-right leading-tight sm:block">
            <p class="text-sm font-medium">{{ auth.user()?.fullName }}</p>
            <p class="text-xs text-muted-foreground">
              {{ auth.user()?.specialistType }}
            </p>
          </div>
          <button type="button" z-button zType="outline" (click)="logout()">Sign out</button>
        </div>
      </div>
      <nav class="mx-auto flex max-w-[1600px] gap-1 px-4 md:px-6" aria-label="Main">
        @for (t of tabs; track t.path) {
          <a
            [routerLink]="t.path"
            routerLinkActive="border-primary text-primary"
            [routerLinkActiveOptions]="{ exact: t.exact }"
            class="-mb-px border-b-2 border-transparent px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >{{ t.label }}</a
          >
        }
      </nav>
    </header>
    <main class="mx-auto w-full max-w-[1600px] p-4 md:p-6">
      <app-error-boundary><router-outlet /></app-error-boundary>
    </main>
  `,
})
export class LayoutComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirmation = inject(ConfirmationService);
  private readonly session = inject(SessionTimeoutService);

  protected readonly tabs = [
    { path: '/home', label: 'Home', exact: false },
    { path: '/dashboard', label: 'Dashboard', exact: true },
  ];

  protected logout(): void {
    this.confirmation
      .confirm('Sign out', 'Are you sure you want to sign out?', { okText: 'Sign out' })
      .subscribe((yes) => {
        if (!yes) return;
        this.session.stop();
        const done = () => {
          this.auth.clearSession();
          this.router.navigate(['/login']);
        };
        this.auth.logout().subscribe({ next: done, error: done });
      });
  }
}
