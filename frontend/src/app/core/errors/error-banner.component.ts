import { Component, inject } from '@angular/core';
import { ErrorStore } from './error-store';

/** The single place where non-validation errors are shown. */
@Component({
  selector: 'app-error-banner',
  styleUrl: './error-banner.component.scss',
  template: `
    @if (errorStore.error(); as error) {
      <div class="error-banner" role="alert">
        <div class="error-banner__content">
          <p class="error-banner__title">{{ error.title }}</p>
          @if (error.detail) {
            <p class="error-banner__detail">{{ error.detail }}</p>
          }
          @if (error.traceId) {
            <p class="error-banner__trace">Trace ID: {{ error.traceId }}</p>
          }
        </div>
        <button type="button" class="error-banner__dismiss" (click)="errorStore.dismiss()">Dismiss</button>
      </div>
    }
  `,
})
export class ErrorBannerComponent {
  protected readonly errorStore = inject(ErrorStore);
}
