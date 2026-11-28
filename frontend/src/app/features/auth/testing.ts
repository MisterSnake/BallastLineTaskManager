import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';

@Component({ template: '' })
class OtherPage {}

/** Renders an auth page at its route, with the application's interceptors, and offers the usual interactions. */
export async function renderPage<T>(component: Type<T>, path: string, url = `/${path}`) {
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path, component },
        { path: '**', component: OtherPage },
      ]),
      provideHttpClient(withInterceptors([authInterceptor, problemDetailsInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const element = harness.routeNativeElement!;
  const stable = () => harness.fixture.whenStable();

  const input = (name: string) => element.querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
  const field = (name: string) => input(name).closest('mat-form-field')!;

  return {
    element,
    stable,
    backend: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
    input,
    fieldError: (name: string) => field(name).querySelector('mat-error')?.textContent?.trim(),
    submitButton: () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!,
    alert: () => element.querySelector('[role="alert"]')?.textContent?.trim(),
    async fill(values: Record<string, string>): Promise<void> {
      for (const [name, value] of Object.entries(values)) {
        input(name).value = value;
        input(name).dispatchEvent(new Event('input'));
      }
      await stable();
    },
    async submit(): Promise<void> {
      element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await stable();
    },
  };
}

export function problem(status: number, title: string, errors?: Record<string, string[]>) {
  return { type: 'about:blank', title, status, traceId: 't-1', ...(errors && { errors }) };
}
