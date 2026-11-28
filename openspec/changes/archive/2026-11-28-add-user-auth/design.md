# Design

## Context

See proposal.md (Why). Requirements live in `specs/user-registration`, `specs/user-authentication`, `specs/client-authentication` and the `specs/client-error-handling` delta.

Current state that shapes the approach:

- **Backend:** Clean Architecture projects exist. MediatR 12.5 is used with `ValidationBehavior` (FluentValidation), and validation failures are already turned into 400 ProblemDetails. `AddProblemDetails` + `UseStatusCodePages` already turn empty-body error statuses into ProblemDetails. `AppDbContext` applies `IEntityTypeConfiguration` classes from Infrastructure. A single `NpgsqlDataSource` serves both EF Core and Dapper (`IDbConnectionFactory`). There are no tables yet. `Program.cs` has no authentication, no HTTPS and no endpoints besides `/health`. The only launch profile is `http://localhost:5080`.
- **Frontend:** Angular 22, standalone and zoneless. `problemDetailsInterceptor` converts failures to `ApiError` and reports non-validation errors to `ErrorStore`, unless the request sets `SKIP_GLOBAL_ERROR`. The app shell has a plain header, `<app-error-banner>` and a `<router-outlet>`. There is one route (`HomeComponent`). The dev server proxies `/api` and `/health` to `http://localhost:5080`. No UI library is installed.
- **Tests:** a Testcontainers PostgreSQL fixture and `ApiFactory` (WebApplicationFactory) already exist. The integration tests map extra `TestEndpoints`. The foundation left test-data isolation as an open question "for the first change that adds tables", which is this one.

## Goals / Non-Goals

**Goals:**
- Use one password-hashing service for registration, login verification, dummy verification and seeding.
- Make the enumeration-safe behavior come from the structure of the code (one code path), not from careful branching that someone could later break.
- Make the API secure by default: every endpoint needs authentication unless it explicitly opts out.
- Keep auth state in one signal-based store that the whole frontend reads.
- Choose and introduce the UI library (Angular Material) and restyle the existing components with it.

**Non-Goals:**
- Pepper or signing-key rotation (see Risks).
- Distributed rate limiting. The limiter is in-memory and per instance.
- A generic user repository with listing or paging. Only the access paths this change needs are added, so no list endpoint is introduced and pagination does not apply.

## Decisions

### 1. Backend layer map and CQRS

```
Domain           User (Id, Email, NormalizedEmail, DisplayName, PasswordHash, CreatedAt)
                   User.Create(...) normalizes email (trim + lowercase) and trims display name
                   EmailNormalizer (pure function, shared with login)

Application      Abstractions/Security:  IPasswordHasher, IAccessTokenIssuer
                 Abstractions/Users:     IUserRepository (write), IUserCredentialsReader (read)
                 Users/Register:   RegisterUserCommand  + validator + handler     -> command
                 Users/Login:      LoginQuery           + validator + handler     -> query
                 Users/GetCurrent: GetCurrentUserQuery  + handler                 -> query
                 InvalidCredentialsException (-> 401 by the API's exception handler)

Infrastructure   Persistence/Configurations/UserConfiguration (IEntityTypeConfiguration)
                 Persistence/Users/UserRepository        (EF Core)
                 Persistence/Users/UserCredentialsReader (Dapper)
                 Security/Argon2idPasswordHasher, Security/JwtAccessTokenIssuer
                 Options: PasswordHashingOptions, JwtOptions (validated on start)
                 Migration: AddUsers

Api              Endpoints/AuthEndpoints   route group /api/auth (rate limited)
                 Authentication/authorization setup, fallback policy
                 HTTPS / HSTS / forwarded headers, rate limiter, body-size filter
                 Seeding/DemoUserSeeder (hosted service)
```

| Use case | Type | Data access | Notes |
|---|---|---|---|
| Register | Command `RegisterUserCommand` | **EF Core** insert through `IUserRepository.TryAddAsync` | Always hashes first; a duplicate is detected by the unique index, not by reading first |
| Login | Query `LoginQuery` → `LoginResult` | **Dapper** `SELECT id, display_name, password_hash FROM users WHERE normalized_email = @e` | Verifies the hash (or the dummy hash), then issues the token. Issuing a token changes no state, so this is a query |
| Current user | Query `GetCurrentUserQuery` | **Dapper** `SELECT id, display_name ... WHERE id = @id` | User id comes from the `sub` claim; 401 if the user no longer exists |
| Seed demo user | Sends `RegisterUserCommand` | EF Core (through the command) | Same validation and hashing as real registration |

`TimeProvider` is injected wherever time is read (`CreatedAt`, token expiry), so unit tests can control the clock. Ids are `Guid.CreateVersion7()`, created in the Domain.

### 2. Enumeration-safe registration: hash, then insert, catch the unique violation

The `RegisterUserCommand` handler always: validates → hashes the password → builds `User` → calls `IUserRepository.TryAddAsync(user)`. The repository calls `SaveChangesAsync` and translates PostgreSQL error `23505` on the `normalized_email` index into `false`. The handler ignores the result except for an information log without the email, and the endpoint always returns `202` with an empty body.

- **Why:** there is one code path. The expensive Argon2 step always runs, so timing is equal by construction. The concurrent-duplicate case (spec scenario) is handled by the database, with no race between "check" and "insert".
- **Alternative rejected:** check existence first, then hash a dummy on the duplicate path. That needs two branches that must be kept balanced by hand, and it still races under concurrency.
- **Validation is safe to return.** A 400 response describes the input, never whether the account exists, and validation runs before any database access.

### 3. Enumeration-safe login: dummy hash verification

`Argon2idPasswordHasher` computes a dummy hash once, at construction, from a random password with the same parameters. When the Dapper read finds no user, the handler calls `Verify(password, dummyHash)` and discards the result, then throws `InvalidCredentialsException`. A wrong password throws the same exception. The API's exception handler maps it to `401` with the title "Invalid email or password". Both failure paths produce the same body (apart from `traceId`) and perform the same Argon2 work.

`InvalidCredentialsException` is handled by a new `IExceptionHandler` registered alongside the existing ones, keeping the RFC 9457 pipeline in one place.

### 4. Password hashing: Argon2id with a native secret as pepper

- **Library:** `Konscious.Security.Cryptography.Argon2` (MIT, managed code, supports Argon2id and the Argon2 `secret` input). Rejected alternatives: `Isopoh.Cryptography.Argon2`, which is also viable but less widely used, and ASP.NET Identity's `PasswordHasher`, which uses PBKDF2, not a memory-hard function.
- **Parameters:** OWASP minimum for Argon2id: m = 19 MiB (19456 KiB), t = 2, p = 1, a 16-byte salt from `RandomNumberGenerator`, and a 32-byte output. They live in `PasswordHashingOptions` so they can be raised later without code changes.
- **Pepper:** passed as Argon2's built-in `secret` (`KnownSecret`) rather than HMAC-ing the password first. This is the mechanism the algorithm defines for the purpose. The pepper is at least 32 bytes, base64 in configuration, and never stored in the database.
- **Stored format:** a PHC-style string `$argon2id$v=19$m=19456,t=2,p=1$<salt-b64>$<hash-b64>`. Verification reads the parameters from the string, so hashes stay verifiable after the defaults change. Comparison uses `CryptographicOperations.FixedTimeEquals`.
- **Cost guard:** a password longer than 128 characters is rejected by validation before hashing, on both register and login.

### 5. Access tokens: JWT with the built-in bearer handler

- `Microsoft.AspNetCore.Authentication.JwtBearer`, HS256, key of at least 32 bytes from `Jwt:SigningKey`, plus `Jwt:Issuer` and `Jwt:Audience`. Lifetime is 60 minutes and `ClockSkew` is 30 seconds. Claims: `sub` (user id) and `name` (display name). Default inbound claim mapping is turned off so the claims are read by their JWT names.
- `JwtAccessTokenIssuer` (Infrastructure) creates the token and returns `(token, expiresAt)`. The login response is `{ accessToken, expiresAt, user: { id, displayName } }`.
- **Secure by default:** `AddAuthorization` with a fallback policy of `RequireAuthenticatedUser()`. `/health`, `register` and `login` are marked `.AllowAnonymous()`. The bearer handler's empty 401 challenge is turned into ProblemDetails by the existing status-code-pages setup.
- **Alternative rejected:** cookie authentication. The project context requires an interceptor-attached token, and the session-storage decision was made during exploration.

### 6. Configuration and secrets

| Setting | Development | Other environments |
|---|---|---|
| `Jwt:SigningKey`, `PasswordHashing:Pepper` | Dev-only values committed in `appsettings.Development.json`, clearly labelled | Environment variables (`Jwt__SigningKey`, `PasswordHashing__Pepper`) or a secret store |
| `Seed:DemoUser:Enabled/Email/DisplayName/Password` | Enabled, documented demo credentials | Disabled by default |
| `RateLimiting:Auth:PermitLimit/WindowSeconds` | 10 / 60 | 10 / 60 |

Options are bound with `ValidateOnStart`: missing or short key or pepper fails startup with a clear message. Outside Development, startup also refuses the committed dev values.

- **Why commit dev values:** a reviewer can clone the repository and run it with no secret-setup step, while real environments can never accidentally use them. **Alternative:** user-secrets only. That is more correct, but it adds a mandatory manual step and a confusing startup failure for a demo submission. The README describes how to override the values with user-secrets locally.

### 7. Rate limiting and request size

- The built-in `AddRateLimiter` with a fixed-window policy `"auth"` partitioned by `RemoteIpAddress`, applied to the `/api/auth` group with `.RequireRateLimiting("auth")`. `OnRejected` writes a 429 ProblemDetails (through `IProblemDetailsService`, so `traceId` is included) with `Retry-After`.
- A body-size endpoint filter on the group rejects `Content-Length` over 4 KB with 413 ProblemDetails, before model binding. Kestrel's `MaxRequestBodySize` is also set for the group via `RequestSizeLimit` metadata. The filter exists because TestServer does not enforce Kestrel limits, which makes the behavior testable.
- **Integration tests:** `ApiFactory` raises the permit limit so normal tests are not throttled. A dedicated test class uses a factory with a limit of 2 to check the 429 path.

### 8. HTTPS and transport

- `launchSettings.json` gets an `https` profile (`https://localhost:7080;http://localhost:5080`), listed first so it is the default for `dotnet run`. The `http` profile stays for tooling.
- Pipeline: `UseForwardedHeaders` (enabled by the standard `ASPNETCORE_FORWARDEDHEADERS_ENABLED`, with trusted proxies configurable) → `UseHsts` outside Development → `UseHttpsRedirection` → error handling → rate limiter → authentication → authorization.
- The dev-server proxy targets `https://localhost:7080` with `secure: false`. The browser talks to `ng serve` on `http://localhost:4200`, which stays local-only and is documented as such.
- **README:** local development uses `dotnet dev-certs https --trust`. In production, TLS normally terminates at a reverse proxy or ingress. The API then runs on HTTP inside the network, with forwarded headers enabled so redirection, HSTS and per-IP rate limiting see the real scheme and client IP.
- **Tests:** WebApplicationFactory uses HTTP with no HTTPS port configured, so redirection is skipped. A dedicated test sets `https_port` and checks the redirect.

### 9. Database change and migration

Migration `AddUsers` creates:

```
users
  id               uuid          PK
  email            varchar(254)  not null      -- trimmed, original case, for display
  normalized_email varchar(254)  not null      -- unique index ix_users_normalized_email
  display_name     varchar(100)  not null
  password_hash    varchar(255)  not null      -- PHC string
  created_at       timestamptz   not null
```

Mapped only by `UserConfiguration`. Snake-case table and column names are set explicitly in the configuration. Dapper queries use the same names. Rollback means reverting the migration (`dotnet ef database update InitialCreate`), which drops the table.

### 10. Demo user seeding

`DemoUserSeeder` is an `IHostedService` that runs once at startup when `Seed:DemoUser:Enabled` is true and sends `RegisterUserCommand` through MediatR. Because registration is idempotent by design (a duplicate is a silent no-op), seeding is idempotent too, and it never overwrites an existing account. It needs the migration to be applied first. If the table is missing, it logs a clear error pointing to the README rather than crashing in a confusing way. Rejected alternative: EF `HasData`, because the hash is salted and peppered at runtime and must not be a static value in a migration.

### 11. Integration-test data isolation

This resolves the foundation's open question. Tests use **unique data per test** (Bogus emails with a GUID suffix) against the shared container, rather than Respawn or transaction rollback. Every auth test can be written that way, it keeps tests parallel-safe, and it adds no dependency. Seeding is disabled in `ApiFactory`, except in a dedicated seeding test. Respawn can still be added when a feature needs empty-table assertions, such as list counts.

The existing `TestEndpoints` are marked `.AllowAnonymous()` so the fallback policy does not turn the foundation's error-contract tests into 401s.

### 12. UI library: Angular Material

Chosen during exploration. Justification for the record:
- It's first-party, so its versions track Angular 22 and it supports zoneless and signals.
- `mat-toolbar` + `mat-menu` cover the toolbar and its future items. `mat-form-field`/`mat-error` work with reactive forms for field-level messages, including ProblemDetails `errors`.
- It has CDK `BreakpointObserver` for responsive behavior and strong built-in accessibility.
- It's the smallest dependency footprint of the candidates (`@angular/material`, `@angular/cdk`).

Alternatives: PrimeNG has broader widgets (a stronger data table), which could matter later for task lists, but it's a third-party release cadence and theming system. Spartan is headless with Tailwind, which means more custom markup and a second styling system. Setup: `ng add @angular/material` with a Material 3 theme in `styles.scss` (one custom primary palette), using system typography so no font download is needed.

### 13. Frontend structure and signal state

```
core/auth/
  auth-store.ts          AuthStore (providedIn root)
                           private session = signal<Session | null>(restore())
                           user = computed(() => session()?.user ?? null)
                           isAuthenticated = computed(() => user() !== null)
                           token = computed(...)
                           start(loginResult), end(reason?: 'expired' | 'logout')
                           effect: persist to sessionStorage; schedule expiry timer
  auth-api.ts            login(), register()  (both set SKIP_GLOBAL_ERROR)
  auth.interceptor.ts    attach Bearer except /api/auth/login|register;
                           on 401 for a request that carried a token -> store.end('expired')
  auth.guards.ts         authGuard (CanMatchFn -> /login?returnUrl=...),
                           guestGuard (redirect authenticated users to /)
  session.ts             Session type + storage (de)serialization and expiry check
core/layout/
  toolbar.component.ts   mat-toolbar; reads AuthStore signals;
                           isCompact = toSignal(BreakpointObserver '(max-width: 600px)')
features/auth/
  login.component.ts     reactive form; inline error signal; returnUrl handling
  register.component.ts  reactive form + passwords-match validator; maps ApiError.fieldErrors
features/home/           unchanged logic, restyled with mat-card
core/errors/             ErrorBanner restyled (Material surface + icon + dismiss button)
```

- **Session start:** `AuthStore` restores from `sessionStorage` on construction and drops an expired or malformed entry. `start()` stores `{ accessToken, expiresAt, user }`. An `effect` writes or removes the storage entry and (re)schedules a single `setTimeout` for the expiry, which calls `end('expired')`. `end()` clears state and navigates to `/login`, passing `reason=expired` when applicable so the login page shows "Your session has expired".
- **Interceptor order:** `withInterceptors([authInterceptor, problemDetailsInterceptor])`. Auth is outermost, so it sees errors after `problemDetailsInterceptor` has converted them. To keep a 401 from reaching the global banner, `problemDetailsInterceptor` skips reporting a 401 when the request carried an `Authorization` header. This is the `client-error-handling` delta. The auth interceptor then ends the session.
- **Login and register errors:** both calls set `SKIP_GLOBAL_ERROR`. Login maps 401 → "Invalid email or password" and 429 → "Too many attempts, try again later" into a component `signal<string | null>`. Register maps `fieldErrors` onto form controls (`setErrors({ server: msg })`) and shows a 429 message the same way. A 5xx or network error is shown inline as the `ApiError` title.
- **Routing:** `/login` and `/register` use `canMatch: [guestGuard]`. A parent route with `canMatch: [authGuard]` wraps everything else, including `''` → `HomeComponent`. The fallback `**` redirects to `''`, which redirects to login when there's no session. Logout uses `replaceUrl`, so the back button can't show cached protected views, and the guard blocks them anyway.
- **Forms:** reactive forms (`FormBuilder.nonNullable`) with `mat-error`. Signal Forms were considered, but reactive forms are the stable, documented integration with Material form fields.
- **Responsive:** auth pages center a `mat-card` with `max-width: 420px` and `width: 100%` and padding that shrinks at ≤600px. The toolbar shows inline buttons on wide screens. At ≤600px, it collapses the user name and actions into a `mat-menu` behind an account icon button. It's verified at 375px and 1280px.

## Risks / Trade-offs

- [The token in `sessionStorage` can be read by XSS] → It expires after 60 minutes. Angular escapes templates by default, and `innerHTML`/`bypassSecurityTrust*` are not used. A Content-Security-Policy is recommended in the production section of the README. Moving to httpOnly refresh cookies is listed as future work.
- [Logout is client-side only; a stolen token stays valid until it expires] → Accepted for this change. Server-side revocation is out of scope and noted in the proposal.
- [Argon2 at 19 MiB per hash can exhaust memory under a flood of requests] → Per-IP rate limiting, length limits checked before hashing, and the body-size limit. Parameters are configurable.
- [The in-memory rate limiter is per instance and keyed by IP] → It's fine for a single instance. Behind a proxy, forwarded headers must be enabled or every client shares the proxy's IP. The README calls this out.
- [The vague 202 sign-up message can confuse a user who mistyped an existing email] → It's an intentional trade-off for enumeration safety, chosen during exploration. The login page pre-fills the email to make the next step obvious.
- [Small timing differences remain, such as a successful insert versus a unique-violation rollback, or a Dapper hit versus a miss] → They're negligible next to the Argon2 cost (tens of milliseconds). Integration tests check that responses are identical, not timing.
- [Pepper rotation is impossible without rehashing, and losing the pepper locks out every account] → It's documented in the README as a critical secret. Rotation, for example by storing a pepper version in the hash string, is deferred.
- [Committed dev secrets could be used in production by mistake] → Startup refuses those exact values outside Development.
- [Adding a fallback authorization policy can break existing anonymous routes] → `/health` and the test endpoints are explicitly anonymous. Integration tests cover both.

## Migration Plan

1. Apply `AddUsers` (`dotnet ef database update`, as documented in the README).
2. Trust the dev certificate once (`dotnet dev-certs https --trust`) and run with the `https` profile.
3. For non-Development environments, provide `Jwt__SigningKey` and `PasswordHashing__Pepper`, and enable forwarded headers when behind a TLS-terminating proxy.
4. Rollback: revert the code and run `dotnet ef database update InitialCreate`, which drops `users`. No other data is affected.

## Open Questions

- Exact Material 3 primary palette or brand color. Purely visual, can be changed at any time.
