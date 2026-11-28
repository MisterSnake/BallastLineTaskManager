# Proposal

## Why

The repository has no application code yet. Every later feature depends on the same base: the backend's Clean Architecture layout, a working database connection, consistent error responses, integration tests that run against a real database, a single combined coverage report, and an Angular app that can call the API and show its errors. Building that base once now, as a tested walking skeleton, means feature changes only have to deal with behavior.

## What Changes

**Affected applications: both backend and frontend.**

- Create the monorepo layout: `backend/` (.NET 11) and `frontend/` (Angular 22), with the .NET tooling files in `backend/` (`global.json`, `Directory.Build.props`, `Directory.Packages.props`, `.slnx` solution) and repository-wide files at the root (`.editorconfig`, `.gitignore`, `docker-compose.yml`).
- Create the backend Clean Architecture projects: `Domain`, `Application`, `Infrastructure` and `Api`, with references that only point inward, plus a unit test project and an integration test project.
- Wire up the cross-cutting backend pieces:
  - MediatR, with a FluentValidation pipeline behavior.
  - EF Core (Npgsql) `DbContext`, with an initial migration.
  - A Dapper connection factory for reads.
  - A global exception handler that returns ProblemDetails (RFC 9457).
- Add a `/health` endpoint that reports the status of the API and the PostgreSQL connection, covered by unit and integration tests.
- Add integration test infrastructure: a `WebApplicationFactory` that runs against a PostgreSQL Testcontainer and applies migrations.
- Add a single script in `backend/` that runs both unit and integration tests and merges their coverage into one report.
- Create the Angular app: standalone components, zoneless change detection, signals, strict TypeScript, Vitest, and a dev-server proxy to the API.
- Add frontend ProblemDetails handling: an HTTP interceptor that turns error responses into a typed error model, plus a signal-based error state and a minimal display in the app shell.
- Add a minimal home view that calls `/health` and shows the result, which proves the whole frontend-to-database path works.
- Write the root README: prerequisites (.NET 11 SDK, Node 22.22+/24.15+/26+, Docker), and how to run the database, backend, frontend, migrations, tests and coverage.

## Capabilities

### New Capabilities
- `service-health`: Reports whether the API and its database dependency are available.
- `api-error-responses`: How the backend turns validation failures, unknown routes and unhandled exceptions into ProblemDetails responses.
- `client-error-handling`: How the frontend parses ProblemDetails responses (and non-ProblemDetails failures) into a consistent error model and shows them to the user.

### Modified Capabilities
None (there are no existing specs).

## Out of Scope

- Authentication and authorization: no login, tokens, JWT validation or users. This includes the frontend **auth token interceptor**, which comes with the auth change.
- Choosing a UI component library. This change only renders minimal, library-free markup. The first change with real UI must propose and justify a library.
- Any business domain entities or features (tasks, projects, etc.).
- CI/CD pipelines, such as GitHub Actions. They will be their own change.
- Orchestration tooling (.NET Aspire, Nx). Local development uses plain `docker compose`, `dotnet` and `npm`.
- Production deployment, containerizing the API or SPA, and environment-specific hosting configuration.
- Server-side rendering (SSR) for Angular.

## Impact

- **New code:** all of `backend/` and `frontend/`, plus root repository files and `README.md`.
- **New API surface:** `GET /health`, and ProblemDetails as the error contract for every endpoint.
- **Database:** PostgreSQL. Schema is created only by EF Core migrations. The initial migration sets up the migrations history and contains no business tables.
- **Dependencies (backend):**
  - Main: MediatR, FluentValidation, EF Core + Npgsql, Dapper.
  - Unit tests: xUnit, Shouldly, NSubstitute, Bogus.
  - Integration tests: Testcontainers.PostgreSql, Microsoft.AspNetCore.Mvc.Testing.
  - Coverage: coverlet, ReportGenerator.
- **Dependencies (frontend):** Angular 22.x, Vitest.
- **Developer prerequisites:** .NET 11 SDK, Node.js (a version Angular 22 supports), Docker.
