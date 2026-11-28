import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ErrorStore } from './error-store';

/** The single place where non-validation errors are shown. */
@Component({
  selector: 'app-error-banner',
  imports: [MatButtonModule, MatIconModule],
  styleUrl: './error-banner.component.scss',
  template: `
    @if (errorStore.error(); as error) {
      <div class="error-banner" role="alert">
        <mat-icon class="error-banner__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor" focusable="false">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-2h2v2Zm0-4h-2V7h2v6Z" />
          </svg>
        </mat-icon>
        <div class="error-banner__content">
          <p class="error-banner__title">{{ error.title }}</p>
          @if (error.detail) {
            <p class="error-banner__detail">{{ error.detail }}</p>
          }
          @if (error.traceId) {
            <p class="error-banner__trace">Trace ID: {{ error.traceId }}</p>
          }
        </div>
        <button matButton="outlined" type="button" class="error-banner__dismiss" (click)="errorStore.dismiss()">
          Dismiss
        </button>
      </div>
    }
  `,
})
export class ErrorBannerComponent {
  protected readonly errorStore = inject(ErrorStore);
}
