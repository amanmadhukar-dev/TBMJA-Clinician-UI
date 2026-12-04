import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
} from '@angular/router';
import { inject } from '@angular/core';
import { provideZard } from 'Common-UI/v2/ui/provider';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { loadingInterceptor } from './core/interceptors/loading.interceptor';
import { GlobalErrorHandler } from './core/error/global-error-handler';
import { ErrorStateService } from './core/error/error-state.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Zard custom event-manager plugins used by Common-UI components (same as MMU-UI).
    provideZard(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideRouter(
      routes,
      withComponentInputBinding(),
      // Lazy-chunk load failures etc. land in the error boundary instead of a blank screen.
      withNavigationErrorHandler((e) => {
        inject(ErrorStateService).fatal({
          message: 'This page could not be loaded.',
          detail: String(e.error),
        });
      }),
    ),
    // Order matters: auth header -> spinner -> error handling -> network.
    provideHttpClient(withInterceptors([authInterceptor, loadingInterceptor, errorInterceptor])),
  ],
};
