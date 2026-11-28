import { FormGroup } from '@angular/forms';
import { ApiError } from '../../core/http/api-error';

export const TOO_MANY_ATTEMPTS_MESSAGE = 'Too many attempts. Please wait a moment before trying again.';

/**
 * Puts the backend's field errors on the matching controls, under the `server` key, where they stay until the
 * value changes. Returns false when none matched, so that the failure still needs a message of its own.
 */
export function applyFieldErrors(form: FormGroup, error: ApiError): boolean {
  let applied = false;

  for (const [name, messages] of Object.entries(error.fieldErrors ?? {})) {
    const control = form.get(name);

    if (control) {
      control.setErrors({ server: messages.join(' ') });
      control.markAsTouched();
      applied = true;
    }
  }

  return applied;
}

/** The form-level message for a failed call, or null when the fields already show what went wrong. */
export function failureMessage(form: FormGroup, error: ApiError): string | null {
  if (error.status === 429) {
    return TOO_MANY_ATTEMPTS_MESSAGE;
  }

  return applyFieldErrors(form, error) ? null : error.title;
}
