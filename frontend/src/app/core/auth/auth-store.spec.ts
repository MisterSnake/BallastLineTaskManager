import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthStore } from './auth-store';
import { SESSION_STORAGE_KEY, Session } from './session';

describe('AuthStore', () => {
  const now = new Date('2026-11-28T12:00:00Z');
  const session: Session = {
    accessToken: 'token',
    expiresAt: '2026-11-28T13:00:00+00:00',
    user: { id: 'user-1', displayName: 'Ana' },
  };

  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => vi.useRealTimers());

  function createStore() {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const store = TestBed.inject(AuthStore);
    TestBed.tick();
    return { store, navigate };
  }

  const stored = () => sessionStorage.getItem(SESSION_STORAGE_KEY);
  const storeSession = (value: unknown) => sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));

  it('starts signed out when nothing is stored', () => {
    const { store, navigate } = createStore();

    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    expect(store.token()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('restores a stored session that has not expired', () => {
    storeSession(session);

    const { store } = createStore();

    expect(store.isAuthenticated()).toBe(true);
    expect(store.user()).toEqual(session.user);
    expect(store.token()).toBe('token');
  });

  it.each([
    ['an expired', { ...session, expiresAt: '2026-11-28T11:59:59Z' }],
    ['a malformed', { accessToken: 'token' }],
  ])('discards %s stored session', (_, value) => {
    storeSession(value);

    const { store } = createStore();

    expect(store.isAuthenticated()).toBe(false);
    expect(stored()).toBeNull();
  });

  it('exposes the identity and persists it when a session starts', () => {
    const { store } = createStore();

    store.start(session);
    TestBed.tick();

    expect(store.isAuthenticated()).toBe(true);
    expect(store.user()).toEqual({ id: 'user-1', displayName: 'Ana' });
    expect(store.token()).toBe('token');
    expect(JSON.parse(stored()!)).toEqual(session);
  });

  it('clears memory and storage and shows the login page on logout', () => {
    const { store, navigate } = createStore();
    store.start(session);
    TestBed.tick();

    store.end('logout');
    TestBed.tick();

    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    expect(store.token()).toBeNull();
    expect(stored()).toBeNull();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/login'], { queryParams: {}, replaceUrl: true });
  });

  it('tells the login page when the session ended because it expired', () => {
    const { store, navigate } = createStore();
    store.start(session);

    store.end('expired');

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/login'], {
      queryParams: { reason: 'expired' },
      replaceUrl: true,
    });
  });

  // Several calls can fail with 401 at once; only the first one ends the session.
  it('does nothing when there is no session to end', () => {
    const { store, navigate } = createStore();

    store.end('expired');

    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['started', (store: AuthStore) => store.start(session)],
    ['restored', null],
  ])('ends a %s session when its expiry passes', (_, begin) => {
    if (!begin) {
      storeSession(session);
    }
    const { store, navigate } = createStore();
    begin?.(store);
    TestBed.tick();

    vi.advanceTimersByTime(60 * 60 * 1000 - 1);
    expect(store.isAuthenticated()).toBe(true);

    vi.advanceTimersByTime(1);
    TestBed.tick();

    expect(store.isAuthenticated()).toBe(false);
    expect(stored()).toBeNull();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/login'], {
      queryParams: { reason: 'expired' },
      replaceUrl: true,
    });
  });

  it('does not let the timer of an earlier session end a later one', () => {
    const { store } = createStore();
    store.start(session);
    TestBed.tick();
    store.start({ ...session, accessToken: 'newer', expiresAt: '2026-11-28T14:00:00Z' });
    TestBed.tick();

    vi.advanceTimersByTime(60 * 60 * 1000);

    expect(store.token()).toBe('newer');
  });
});
