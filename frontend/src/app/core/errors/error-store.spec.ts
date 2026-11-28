import { TestBed } from '@angular/core/testing';
import { ErrorStore } from './error-store';

describe('ErrorStore', () => {
  let store: ErrorStore;

  beforeEach(() => {
    store = TestBed.inject(ErrorStore);
  });

  it('starts with no current error', () => {
    expect(store.error()).toBeNull();
  });

  it('sets the current error on report', () => {
    store.report({ status: 500, title: 'First' });

    expect(store.error()).toEqual({ status: 500, title: 'First' });
  });

  it('replaces the current error with a newer one', () => {
    store.report({ status: 500, title: 'First' });
    store.report({ status: 404, title: 'Second' });

    expect(store.error()).toEqual({ status: 404, title: 'Second' });
  });

  it('clears the current error on dismiss', () => {
    store.report({ status: 500, title: 'First' });

    store.dismiss();

    expect(store.error()).toBeNull();
  });
});
