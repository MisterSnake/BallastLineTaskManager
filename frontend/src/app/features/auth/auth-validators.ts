import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

/** The limits of the account fields, the same as the backend's. */
export const ACCOUNT_LIMITS = {
  emailMaxLength: 254,
  displayNameMaxLength: 100,
  passwordMinLength: 8,
  passwordMaxLength: 128,
} as const;

/**
 * Required, well formed and short enough, ignoring surrounding spaces as the backend does. The backend accepts
 * the same format as `Validators.email`.
 */
export function emailAddress(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value.trim();

  if (!value) {
    return { required: true };
  }

  if (value.length > ACCOUNT_LIMITS.emailMaxLength) {
    return { maxlength: true };
  }

  return Validators.email({ value } as AbstractControl);
}

/** Required and at most `maxLength` characters, ignoring surrounding spaces. */
export function trimmedText(maxLength: number): ValidatorFn {
  return (control: AbstractControl<string>) => {
    const value = control.value.trim();

    if (!value) {
      return { required: true };
    }

    return value.length > maxLength ? { maxlength: true } : null;
  };
}

/** Requires the same value as another control. */
export function matching(other: () => AbstractControl<string>): ValidatorFn {
  // An empty value is left to `required`. This also covers the first run, before the other control exists.
  return (control: AbstractControl<string>) =>
    !control.value || control.value === other().value ? null : { mismatch: true };
}
