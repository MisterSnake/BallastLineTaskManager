# Proposal

## Why

The application has no notion of users yet: anyone who opens the frontend can use it, and future features (task ownership, auditing) have no user identity to attach to. This change introduces public sign-up, login and logout, protects the frontend behind authentication, and does so following current password-storage and enumeration-prevention guidance so the foundation is secure from the start.

## What Changes

Affected applications: **both** (backend and frontend).

Backend:
- New `Users` table (EF Core migration) with email, normalized email (unique), display name, password hash and creation timestamp.
- `POST /api/auth/register` (anonymous): validates input and always answers `202 Accepted` with the same body and comparable timing, whether or not the email is already registered, so account existence is not revealed.
- `POST /api/auth/login` (anonymous): returns a signed JWT access token (60 minutes) plus `{ id, displayName }`; any failure returns one generic `401`.
- `GET /api/auth/me` (authenticated): returns the current user's `{ id, displayName }`.
- Passwords hashed with Argon2id, a unique random salt per user and a server-side pepper.
- Rate limiting on the `/api/auth` route group, with `429` returned as ProblemDetails.
- HTTPS: a local HTTPS profile with the .NET development certificate, HTTPS redirection, HSTS outside Development, and forwarded-header support for TLS termination at a reverse proxy.
- A demo user seeded at startup through the same hashing mechanism.

Frontend:
- Angular Material introduced as the UI component library.
- A toolbar shown on every page: "Log in" / "Sign up" when anonymous; the user's display name and "Log out" when authenticated. It is the place where future features will be added.
- Login and sign-up pages; every other route is guarded and redirects to login.
- Session (token, expiry, `{ id, displayName }`) kept in signal-based state and persisted in `sessionStorage`.
- An auth interceptor that attaches the bearer token to all calls except auth endpoints and ends the session on `401`.
- Logout flow that clears the session and returns to login.
- Existing error banner and home view restyled with Angular Material.

Documentation:
- README updated with the demo credentials, required secrets (JWT signing key, pepper), and how TLS/HTTPS is handled in local development versus production.

## Capabilities

### New Capabilities
- `user-registration`: public account creation — input validation and normalization, password policy, secure password storage, and enumeration-safe responses.
- `user-authentication`: backend login, token issuing, current-user endpoint, rate limiting, HTTPS transport and the seeded demo user.
- `client-authentication`: frontend session handling — login, sign-up and logout views, route protection, token attachment, session expiry and the application toolbar.

### Modified Capabilities
- `client-error-handling`: the shared error display must allow a view to handle its own errors (for example, showing a failed login inside the login form), and `401` responses from protected calls are handled by ending the session instead of showing a global error.

## Out of Scope

- Email verification, password reset and "forgot password".
- Refresh tokens, server-side token revocation and server-side logout.
- Roles, permissions and administration of users (listing, editing, deleting, disabling).
- Account lockout after failed attempts (rate limiting is the only brute-force control).
- External identity providers (OAuth / OpenID Connect).
- Multi-factor authentication.

## Impact

- **Backend code:** new Domain `User` entity; Application commands/queries, validators and abstractions (`IPasswordHasher`, `IJwtTokenIssuer`, user repository); Infrastructure persistence, hashing and token implementations; API `/api/auth` route group, authentication/authorization, rate limiting, HTTPS pipeline and startup seeding.
- **Database:** new migration adding the `Users` table and a unique index on the normalized email.
- **New backend dependencies:** an Argon2id implementation (`Konscious.Security.Cryptography.Argon2`) and `Microsoft.AspNetCore.Authentication.JwtBearer`.
- **Frontend code:** app shell, routes, interceptors, new `core/auth` and `features/auth` areas; existing error banner and home view restyled.
- **New frontend dependencies:** `@angular/material`, `@angular/cdk`.
- **Configuration and secrets:** JWT signing key and password pepper (user-secrets in development, environment variables in production); HTTPS launch profile; dev-server proxy pointed at HTTPS.
- **README:** setup, secrets, demo credentials and the HTTPS section.
