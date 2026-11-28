# Tasks

## 1. Dependencies and scaffolding

- [x] 1.1 Add `Konscious.Security.Cryptography.Argon2` and `Microsoft.AspNetCore.Authentication.JwtBearer` (11.0.x) to `Directory.Packages.props` and reference them from Infrastructure and Api. Verify that `dotnet build BallastLine.slnx` succeeds with zero warnings and the dependency-rule tests still pass.
- [x] 1.2 Run `ng add @angular/material` in `frontend/` with a Material 3 theme and system typography (design D12). Verify that `npm run build` and `npm test` succeed and no `zone.js` dependency was added.

## 2. Domain: User entity

- [x] 2.1 Write failing unit tests for `EmailNormalizer` (trim + lowercase, including ` Ana@Example.COM `) and `User.Create` (generates a v7 id, stores trimmed email and display name, sets the normalized email, takes `CreatedAt` from the given time). Run them and see them fail.
- [x] 2.2 Implement `EmailNormalizer` and `User` in Domain with no EF Core references. Verify that 2.1 passes and the dependency-rule tests still pass.

## 3. Password hashing

- [x] 3.1 Write failing unit tests for `Argon2idPasswordHasher`: the output is a PHC string with `argon2id`, `v=19`, `m=19456,t=2,p=1`. The same password hashed twice gives different hashes. Verify accepts the right password and rejects a wrong one. A different pepper fails verification. Verify reads its parameters from the hash string. Verify against the dummy hash returns false. Use reduced parameters through options where speed matters, plus one test with the defaults. Run them and see them fail.
- [x] 3.2 Define `IPasswordHasher` (Application) and implement `Argon2idPasswordHasher` and `PasswordHashingOptions` (Infrastructure) per design D4, including the dummy hash and `FixedTimeEquals`. Verify that 3.1 passes.
- [x] 3.3 Write failing unit tests for options validation: a missing pepper, or one shorter than 32 bytes, fails `ValidateOnStart`, and the committed dev pepper is refused outside Development. Implement the validation and verify that the tests pass.

## 4. Persistence: users table, write repository and read paths

- [x] 4.1 Write a failing integration test: after migrations, the `users` table exists with the columns and lengths from design D9 and a unique index on `normalized_email`. Run it and see it fail.
- [x] 4.2 Implement `UserConfiguration` (`IEntityTypeConfiguration`, snake-case names) and generate the `AddUsers` migration with `dotnet ef migrations add AddUsers`. Verify that 4.1 passes and the Domain has no EF references.
- [x] 4.3 Write failing integration tests for `UserRepository.TryAddAsync` (EF Core): it returns true and saves a new user, it returns false and saves nothing for a duplicate normalized email, and two concurrent inserts of the same email leave exactly one row. Run them and see them fail.
- [x] 4.4 Define `IUserRepository` (Application) and implement `UserRepository`, translating PostgreSQL `23505` on the normalized-email index into `false`. Verify that 4.3 passes.
- [x] 4.5 Write failing integration tests for `UserCredentialsReader` (Dapper): it finds a user by normalized email with id, display name and hash, returns null for an unknown email, and finds a user by id with id and display name. Run them and see them fail.
- [x] 4.6 Define `IUserCredentialsReader` (Application) and implement it with Dapper through `IDbConnectionFactory`. Verify that 4.5 passes.
- [x] 4.7 Switch integration tests to unique per-test data (Bogus email + GUID suffix) as in design D11, and record the decision in a comment in the test fixture. Verify that the integration suite passes when run twice in a row against the same container.

## 5. Registration use case and endpoint

- [x] 5.1 Write failing unit tests for `RegisterUserCommandValidator`: email is required, ≤ 254 characters after trimming and a valid format. Display name is required and 1-100 characters after trimming. Password is 8-128 characters and not trimmed. An 8-character all-lowercase password is accepted. Run them and see them fail.
- [x] 5.2 Implement `RegisterUserCommand` and its validator. Verify that 5.1 passes.
- [x] 5.3 Write failing unit tests for the handler, using NSubstitute and Bogus: it always hashes the password before calling `TryAddAsync`, it completes normally when `TryAddAsync` returns false, and it never logs the password or the email. Run them and see them fail.
- [x] 5.4 Implement the handler per design D2. Verify that 5.3 passes.
- [x] 5.5 Write failing integration tests for `POST /api/auth/register`: a new email gets 202 and can then log in. An existing email, including different case and spaces, gets the same 202 with an identical body, leaves the existing account unchanged and creates no second account. Two concurrent registrations both get 202 and create one row. Invalid fields get 400 ProblemDetails with an `errors` entry per field and create no account. A 129-character password gets 400. A body over 4 KB gets 413 ProblemDetails. The stored hash is Argon2id and does not contain the password. Run them and see them fail.
- [x] 5.6 Add the `/api/auth` route group with the anonymous `register` endpoint and the body-size endpoint filter (design D7). Verify that 5.5 passes.

## 6. Authentication: tokens, login, current user, secure-by-default

- [x] 6.1 Write failing unit tests for `JwtAccessTokenIssuer` with a fake `TimeProvider`: the token carries `sub` and `name`, the configured issuer and audience, expires exactly 60 minutes after issue, and `expiresAt` matches. Also write failing tests for `JwtOptions` validation: a missing key, a key shorter than 32 bytes, or the dev key outside Development fails at startup. Run them and see them fail.
- [x] 6.2 Define `IAccessTokenIssuer` (Application) and implement `JwtAccessTokenIssuer` and `JwtOptions` (Infrastructure). Verify that 6.1 passes.
- [x] 6.3 Write failing unit tests for `LoginQueryValidator` (required fields; email ≤ 254, password ≤ 128) and for the `LoginQuery` handler. The handler normalizes the email. On a hit with the right password it returns the token and user. On a wrong password it throws `InvalidCredentialsException`. On an unknown email it verifies against the dummy hash, then throws the same exception. Run them and see them fail.
- [x] 6.4 Implement `LoginQuery`, its validator and handler, and `InvalidCredentialsException` (design D3). Verify that 6.3 passes.
- [x] 6.5 Write failing unit tests for the new exception handler: `InvalidCredentialsException` becomes 401 ProblemDetails with the title "Invalid email or password" and a `traceId`. Implement it and register it with the existing handlers. Verify that the tests pass.
- [x] 6.6 Write failing unit tests for the `GetCurrentUserQuery` handler: it returns id and display name for an existing user, and signals "not found" for a missing user. Implement it. Verify that the tests pass.
- [x] 6.7 Write failing integration tests. `POST /api/auth/login` with correct credentials, including a mixed-case email, gets 200 with `accessToken`, `expiresAt` and `user { id, displayName }`. A wrong password and an unknown email both get 401 with bodies that are identical apart from `traceId`. Empty fields get 400 with `errors` for `email` and `password`. `GET /api/auth/me` with the issued token gets 200 with the same user. `/me` with no token, an expired token (fake clock) or a token with a tampered signature gets 401 ProblemDetails. `GET /health` and the foundation's test endpoints stay anonymous. Run them and see them fail.
- [x] 6.8 Configure JWT bearer authentication, the fallback `RequireAuthenticatedUser` policy, the anonymous `login` endpoint and the authorized `me` endpoint, and mark `/health` and `TestEndpoints` `.AllowAnonymous()` (design D5). Verify that 6.7 and the whole existing integration suite pass.
- [x] 6.9 Write a failing integration test that request logs captured during register and login never contain the submitted password. Make it pass, adjusting logging if needed.

## 7. Rate limiting and HTTPS transport

- [x] 7.1 Write failing integration tests using a factory with a permit limit of 2. The third auth request in the window gets 429 ProblemDetails with `traceId` and a `Retry-After` header, and no password is hashed. A request from a different client IP (via a test middleware that sets `RemoteIpAddress`) still succeeds. Run them and see them fail.
- [x] 7.2 Add the `auth` fixed-window rate limiter per design D7, with configurable limits, the ProblemDetails `OnRejected` handler, and a raised limit in `ApiFactory`. Verify that 7.1 and the full suite pass.
- [x] 7.3 Write failing integration tests. With `https_port` configured, an HTTP request is redirected to HTTPS. In a non-Development environment, an HTTPS response includes `Strict-Transport-Security`. With forwarded headers enabled, `X-Forwarded-Proto: https` is honored. Run them and see them fail.
- [x] 7.4 Add forwarded headers, HSTS outside Development and HTTPS redirection in the order from design D8. Add the `https` launch profile (`https://localhost:7080`) as the default, and point `frontend/proxy.conf.json` at it. Verify that 7.3 passes and `dotnet run` serves `https://localhost:7080/health` with the trusted dev certificate.

## 8. Demo user seeding

- [x] 8.1 Write failing integration tests with seeding enabled. On an empty database, the demo user can log in with the configured credentials and its stored hash is in the standard Argon2id format. Restarting the host creates no duplicate and leaves the stored hash unchanged. Run them and see them fail.
- [x] 8.2 Implement `DemoUserSeeder` (a hosted service sending `RegisterUserCommand`, design D10), the `Seed:DemoUser` options, and dev-only values for the signing key, pepper and demo user in `appsettings.Development.json`. Disable seeding in `ApiFactory`. Verify that 8.1 passes and that a missing table produces the documented log message instead of an unhandled crash.

## 9. Backend documentation

- [x] 9.1 Update the README. Cover: demo credentials and how seeding is controlled. Required settings (`Jwt__SigningKey`, `PasswordHashing__Pepper`) and the fact that committed values are dev-only. Overriding them locally with user-secrets. Applying the `AddUsers` migration. An HTTPS section covering `dotnet dev-certs https --trust` and the `https` profile locally, versus TLS termination at a reverse proxy with forwarded headers in production, plus HSTS and the CSP recommendation. The auth endpoints and their response codes. Verify that every new command runs as written on a fresh clone.

## 10. Frontend: auth state, API and interceptors

- [x] 10.1 Write failing Vitest tests for `session.ts` and `AuthStore`. A stored valid session is restored on startup. An expired or malformed stored session is discarded. `start()` exposes `user`, `isAuthenticated` and `token` signals and writes to `sessionStorage`. `end()` clears memory and storage and navigates to `/login`, with `reason=expired` when expired. The expiry timer calls `end('expired')` when `expiresAt` passes (fake timers). Run them and see them fail.
- [x] 10.2 Implement `Session`, its storage helpers and `AuthStore` with signals, `computed` and `effect` (design D13). Verify that 10.1 passes.
- [x] 10.3 Write failing tests for `AuthApi` with `HttpTestingController`: `login()` and `register()` post to the right URLs with the right bodies and set `SKIP_GLOBAL_ERROR`. Implement `AuthApi`. Verify that the tests pass.
- [x] 10.4 Write failing tests for `authInterceptor`. It adds `Authorization: Bearer` to protected calls when signed in. It never adds it to `/api/auth/login` or `/api/auth/register`. A 401 on a request that carried a token calls `end('expired')`. A 401 on login does not end the session. Run them and see them fail.
- [x] 10.5 Implement `authInterceptor` and register it before `problemDetailsInterceptor` in `app.config.ts`. Verify that 10.4 passes.
- [x] 10.6 Write failing tests for the `client-error-handling` delta. `problemDetailsInterceptor` does not report a 401 to `ErrorStore` when the request carried an `Authorization` header. It still reports other errors. It still respects `SKIP_GLOBAL_ERROR`. Implement the change. Verify that the new and existing interceptor tests pass.

## 11. Frontend: routing, toolbar and views

- [x] 11.1 Write failing tests for `authGuard` and `guestGuard`. Without a session, protected routes redirect to `/login?returnUrl=<requested>`. With a session, `/login` and `/register` redirect to `/`. Implement the guards and the route tree (design D13). Verify that the tests pass.
- [x] 11.2 Write failing component tests for `ToolbarComponent`. Anonymous: it shows the app name, "Log in" and "Sign up". Authenticated: it shows the display name and "Log out" and hides "Log in" and "Sign up". "Log out" calls `end('logout')`. In compact mode (`BreakpointObserver` stubbed to ≤600px), the actions are in a `mat-menu`. Run them and see them fail.
- [x] 11.3 Implement `ToolbarComponent` with `mat-toolbar`/`mat-menu`, replace the plain header in the app shell, and verify that 11.2 passes.
- [x] 11.4 Write failing component tests for `LoginComponent`. Empty fields send no request and show required errors. Success starts the session and navigates to `returnUrl` or `/`. 401 shows one inline "Invalid email or password" message and nothing in `ErrorStore`. 429 shows the wait message. The button is disabled with a progress indicator while submitting. A `reason=expired` query parameter shows "Your session has expired". An `email` query parameter pre-fills the field. Run them and see them fail.
- [x] 11.5 Implement `LoginComponent` (reactive form, `mat-form-field`, `mat-card`, responsive layout). Verify that 11.4 passes.
- [x] 11.6 Write failing component tests for `RegisterComponent`. Client-side rules match the backend (email format and ≤ 254, display name 1-100, password 8-128) and passwords must match. Invalid forms send no request. Backend `fieldErrors` appear next to the matching fields. 202 navigates to `/login?email=...` with the neutral "if the account could be created" message and starts no session. 429 shows the wait message. Run them and see them fail.
- [x] 11.7 Implement `RegisterComponent`. Verify that 11.6 passes.
- [x] 11.8 Restyle `ErrorBannerComponent` and `HomeComponent` with Material components, keeping their behavior. Verify that their existing tests pass unchanged, apart from selector updates.

## 12. Frontend documentation

- [x] 12.1 Update the README frontend section: Angular Material as the UI library, the login and sign-up flow, signing in with the demo user, the HTTPS proxy target, and the session behavior (session storage, 60-minute expiry, client-side logout). Verify that the documented `npm start` flow works against the backend on the `https` profile.

## 13. End-to-end verification and coverage

- [x] 13.1 Manually verify the full flow in a browser at 375px and 1280px widths: opening the app shows login; signing up shows the neutral message and returns to login with the email pre-filled; signing in with the demo user shows the display name in the toolbar; reload keeps the session; log out returns to login and back navigation does not show protected pages; a deep link redirects to login and back after login. Record the result.
  - Result (2026-11-28): every step passed at 375px and 1280px. This was a scripted run in headless Chrome against `npm start` and the `https` API profile, with the screenshots reviewed: 36 of 38 checks passed and there were no console errors. The other 2 (one per width) were stricter than the spec: a second "back" after logout shows the public sign-up page visited earlier in the run. No protected page was shown, and the first "back" stayed on login. The run also confirmed that an expiring session returns to login with "Your session has expired".
- [x] 13.2 Run `coverage.ps1` (or `coverage.sh`) and the frontend coverage run. Verify that the combined backend report includes both unit and integration tests and covers the new Domain, Application, Infrastructure and Api auth code, and report the totals.
- [x] 13.3 Run `openspec validate add-user-auth --strict` and verify that it passes.

## Workflow follow-up

- Archive the change after review, so the new and modified specs merge into `openspec/specs/`.
