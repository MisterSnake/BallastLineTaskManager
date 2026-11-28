import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { problemDetailsInterceptor } from '../../core/http/problem-details.interceptor';
import { Task } from './task.model';

@Component({ template: '' })
class OtherPage {}

export function aTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Buy milk',
    description: null,
    status: 'Todo',
    dueDate: '2999-12-31',
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T09:00:00Z',
    ...overrides,
  };
}

export function pageOf(items: Task[], { page = 1, pageSize = 20, totalCount = items.length } = {}) {
  return { items, page, pageSize, totalCount };
}

/**
 * Lets requests, navigations and rendering catch up. `whenStable` cannot be used, because it waits for requests
 * that the test has not answered yet.
 */
export async function settle(): Promise<void> {
  for (let round = 0; round < 3; round++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
}

/** Renders a task page at a URL, with the application's error interceptor. */
export async function renderTaskPage<T>(component: Type<T>, path: string, url: string, { compact = false } = {}) {
  const breakpoint = new BehaviorSubject({ matches: compact, breakpoints: {} });
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path, component },
          { path: '**', component: OtherPage },
        ],
        withComponentInputBinding(),
      ),
      provideHttpClient(withInterceptors([problemDetailsInterceptor])),
      provideHttpClientTesting(),
      provideNativeDateAdapter(),
      { provide: BreakpointObserver, useValue: { observe: () => breakpoint } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  await settle();
  const element = harness.routeNativeElement!;

  const all = (selector: string) => Array.from(element.querySelectorAll<HTMLElement>(selector));
  const find = (selector: string) => element.querySelector<HTMLElement>(selector);
  // Dialogs and snack bars are rendered in an overlay outside the component.
  const overlay = (selector: string) => document.querySelector<HTMLElement>(selector);

  return {
    harness,
    element,
    all,
    find,
    overlay,
    breakpoint,
    backend: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
    async click(target: HTMLElement | null): Promise<void> {
      if (!target) {
        throw new Error('There is nothing to click.');
      }

      target.click();
      await settle();
    },
  };
}
