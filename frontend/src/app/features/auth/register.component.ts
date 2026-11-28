import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from '../../core/auth/auth-api';
import { ApiError } from '../../core/http/api-error';
import { failureMessage } from './auth-errors';
import { REGISTERED_STATE_KEY } from './registered-state';
import { ACCOUNT_LIMITS, emailAddress, matching, trimmedText } from './auth-validators';

@Component({
  selector: 'app-register',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './register.component.html',
  styleUrl: './auth-page.scss',
})
export class RegisterComponent {
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);

  protected readonly limits = ACCOUNT_LIMITS;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', emailAddress],
    displayName: ['', trimmedText(ACCOUNT_LIMITS.displayNameMaxLength)],
    // Not trimmed, and no composition rules.
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(ACCOUNT_LIMITS.passwordMinLength),
        Validators.maxLength(ACCOUNT_LIMITS.passwordMaxLength),
      ],
    ],
    confirmPassword: [
      '',
      [Validators.required, matching((): AbstractControl<string> => this.form.controls.password)],
    ],
  });

  protected readonly submitting = signal(false);
  protected readonly failure = signal<string | null>(null);

  constructor() {
    const { password, confirmPassword } = this.form.controls;

    // The confirmation's validity also depends on the password.
    password.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => confirmPassword.updateValueAndValidity());
  }

  protected submit(): void {
    if (this.form.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.failure.set(null);

    const { email, displayName, password } = this.form.getRawValue();

    this.api.register({ email, displayName, password }).subscribe({
      // The answer does not say whether an account was created, so no session starts here.
      next: () =>
        void this.router.navigate(['/login'], {
          queryParams: { email: email.trim() },
          state: { [REGISTERED_STATE_KEY]: true },
        }),
      error: (error: ApiError) => {
        this.submitting.set(false);
        this.failure.set(failureMessage(this.form, error));
      },
    });
  }
}
