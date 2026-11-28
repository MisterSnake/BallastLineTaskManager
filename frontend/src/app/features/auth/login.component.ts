import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthApi } from '../../core/auth/auth-api';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiError } from '../../core/http/api-error';
import { failureMessage } from './auth-errors';
import { REGISTERED_STATE_KEY } from './registered-state';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

@Component({
  selector: 'app-login',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './login.component.html',
  styleUrl: './auth-page.scss',
})
export class LoginComponent {
  private readonly api = inject(AuthApi);
  private readonly store = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;

  protected readonly sessionExpired = this.query.get('reason') === 'expired';
  // Read during the navigation that creates the page, which is when its state is available.
  protected readonly justRegistered =
    this.router.currentNavigation()?.extras.state?.[REGISTERED_STATE_KEY] === true;

  // Only presence is checked: a login just has to match an account.
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: [this.query.get('email') ?? '', notBlank],
    password: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  protected readonly failure = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.failure.set(null);

    this.api.login(this.form.getRawValue()).subscribe({
      next: (session) => {
        this.store.start(session);
        void this.router.navigateByUrl(this.destination());
      },
      error: (error: ApiError) => {
        this.submitting.set(false);
        // One message for both causes: it must not say which field was wrong.
        this.failure.set(error.status === 401 ? INVALID_CREDENTIALS_MESSAGE : failureMessage(this.form, error));
      },
    });
  }

  // The parameter comes from the URL, so anything but a path within the application is ignored.
  private destination(): string {
    const returnUrl = this.query.get('returnUrl');

    return returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/';
  }
}

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}
