import { SESSION_STORAGE_KEY, Session, isExpired, readSession, writeSession } from './session';

describe('session storage', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  const session: Session = {
    accessToken: 'token',
    expiresAt: '2026-11-28T13:00:00+00:00',
    user: { id: 'user-1', displayName: 'Ana' },
  };

  beforeEach(() => sessionStorage.clear());

  it('reads back a stored session that has not expired', () => {
    writeSession(session);

    expect(readSession(now)).toEqual(session);
  });

  it('writes to session storage, not to local storage', () => {
    writeSession(session);

    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('removes the entry when there is no session', () => {
    writeSession(session);

    writeSession(null);

    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('returns null when nothing is stored', () => {
    expect(readSession(now)).toBeNull();
  });

  it('is expired from the moment of expiry', () => {
    const expiry = Date.parse(session.expiresAt);

    expect(isExpired(session, expiry - 1)).toBe(false);
    expect(isExpired(session, expiry)).toBe(true);
  });

  it('ignores an expired session', () => {
    writeSession(session);

    expect(readSession(Date.parse(session.expiresAt))).toBeNull();
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['JSON null', 'null'],
    ['an array', '[]'],
    ['no token', JSON.stringify({ ...session, accessToken: undefined })],
    ['an empty token', JSON.stringify({ ...session, accessToken: '' })],
    ['an unreadable expiry', JSON.stringify({ ...session, expiresAt: 'tomorrow' })],
    ['no user', JSON.stringify({ ...session, user: undefined })],
    ['a user without an id', JSON.stringify({ ...session, user: { displayName: 'Ana' } })],
    ['a user without a display name', JSON.stringify({ ...session, user: { id: 'user-1' } })],
  ])('ignores a malformed entry: %s', (_, stored) => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, stored);

    expect(readSession(now)).toBeNull();
  });
});
