# Tasks

## 1. Toolchain and repository scaffolding

- [x] 1.1 Verify prerequisites. `dotnet --list-sdks` shows an 11.0.x SDK, `node --version` is supported by Angular 22, and `docker info` succeeds. Record the versions found.
- [x] 1.2 Check that the key packages have versions compatible with `net11.0`: Npgsql.EntityFrameworkCore.PostgreSQL, Testcontainers.PostgreSql, MediatR, FluentValidation, Dapper, xunit.v3, coverlet.collector. Pick the PostgreSQL image tag (design Open Question). Record the chosen versions; they are verified by task 1.4 restoring.
- [x] 1.3 Add the tooling files, .NET ones in `backend/` and repository-wide ones at the root: `global.json` (SDK 11.0.x), `Directory.Build.props` (net11.0, Nullable, ImplicitUsings, TreatWarningsAsErrors), `Directory.Packages.props`, `.editorconfig`, `.gitignore` (.NET + Node + `artifacts/`), `.gitattributes`. Verify with `dotnet --version` from `backend/`, which should resolve to the pinned SDK.
- [x] 1.4 Create `backend/BallastLine.slnx` with the four `src` projects and two `tests` projects, with inward-only project references (D2). Verify that `dotnet build BallastLine.slnx` succeeds with zero warnings.
- [x] 1.5 Add the local tool manifest with `dotnet-ef` and `dotnet-reportgenerator-globaltool`. Verify that `dotnet tool restore` succeeds.
- [x] 1.6 Add `docker-compose.yml` with the PostgreSQL service, a named volume and a healthcheck. Verify that `docker compose up -d` reports the container as healthy.
- [x] 1.7 Write the initial root `README.md`: prerequisites, repository layout, starting the database with docker compose, and restoring tools. Verify that every command in it runs as written on this machine.

## 2. Architecture rules and combined coverage

- [x] 2.1 Write failing unit tests for the dependency rules: Domain references no other project and no EF Core/MediatR/Dapper assemblies, Application references only Domain, and Infrastructure does not reference Api. Run them and confirm they fail if a forbidden reference is added temporarily, then pass without it.
- [x] 2.2 Write a smoke integration test that starts the PostgreSQL Testcontainer through an assembly fixture and opens a connection. Run `dotnet test` and confirm it fails until the fixture exists.
- [x] 2.3 Implement `PostgresContainerFixture` (same image tag as docker-compose) to make 2.2 pass. Verify with `dotnet test`.
- [x] 2.4 Write `coverage.ps1` and `coverage.sh`. They run all tests with coverlet and merge the Cobertura outputs with ReportGenerator into `backend/artifacts/coverage`, excluding tests, migrations and the bootstrap (D8). Verify that a single HTML report and a text summary are produced and that both test projects contribute to it. If xUnit v3 and coverlet don't produce output, apply the fallback from design Risks and re-verify.
- [x] 2.5 Document the test and coverage commands in the README. Verify that each documented command runs as written.

## 3. Data access foundation and migrations

- [x] 3.1 Write failing unit tests: `AppDbContext` applies `IEntityTypeConfiguration` classes from the Infrastructure assembly, and the DI registration (`AddInfrastructure`) resolves `AppDbContext` and `IDbConnectionFactory` from configuration. Run them and see them fail.
- [x] 3.2 Implement `IDbConnectionFactory` (Application), the shared `NpgsqlDataSource`, the `NpgsqlConnectionFactory`, `AppDbContext` and `AddInfrastructure` (D3) to make 3.1 pass. Verify with `dotnet test`.
- [x] 3.3 Write a failing integration test: after applying migrations to the container, `__EFMigrationsHistory` contains `InitialCreate`, and a Dapper `SELECT 1` through `IDbConnectionFactory` returns 1.
- [x] 3.4 Generate the `InitialCreate` migration with `dotnet ef migrations add`, and make the fixture/factory apply migrations with `MigrateAsync` (D4), so 3.3 passes. Verify with `dotnet test`.
- [x] 3.5 Document the migration commands in the README: apply them to the docker-compose database, and add a new migration. Verify that `dotnet ef database update` succeeds against the compose database.

## 4. API host and ProblemDetails error handling

- [x] 4.1 Create `ApiFactory : WebApplicationFactory<Program>` with a container connection string and the test-only endpoints registered through an `IStartupFilter` (validated MediatR request, JSON body, throwing endpoint) (D6, D7). Verify that the factory boots in a trivial test.
- [x] 4.2 Write failing unit tests for `ValidationBehavior`, using a test-only request and validator: valid requests reach the handler, and invalid requests throw `ValidationException` with every failure and never call the handler.
- [x] 4.3 Implement `ValidationBehavior` and `AddApplication` (MediatR + validators from the assembly) to make 4.2 pass. Verify with `dotnet test`.
- [x] 4.4 Write failing unit tests for the exception handlers:
  - `ValidationExceptionHandler` gives 400 with an `errors` dictionary.
  - `BadHttpRequestExceptionHandler` gives 400.
  - `GlobalExceptionHandler` gives 500 with a generic title, no exception data outside Development, and logs with the trace id.
- [x] 4.5 Implement the handlers, `AddProblemDetails` with `traceId` customization, `UseExceptionHandler` and `UseStatusCodePages` in Api (D6) to make 4.4 pass. Verify with `dotnet test`.
- [x] 4.6 Write integration tests for every `api-error-responses` scenario:
  - `application/problem+json` content type, with `type`/`title`/`status` present
  - `traceId` present
  - single and multiple invalid fields give 400 with `errors`, and the handler is not invoked
  - invalid JSON gives 400
  - an unknown route gives 404
  - an unhandled exception gives 500 with no internal details in a non-Development environment

  Fix any gaps until they all pass.

## 5. Health endpoint

- [x] 5.1 Write failing unit tests for `DatabaseHealthCheck` with a substituted `IDbConnectionFactory`: a successful query returns Healthy, and a thrown exception returns Unhealthy without passing the exception through.
- [x] 5.2 Implement `DatabaseHealthCheck` (Infrastructure) to make 5.1 pass. Verify with `dotnet test`.
- [x] 5.3 Write failing unit tests for the JSON health response writer. Its output contains `status` and `entries.database.status`, and never contains exception messages, descriptions with connection data, or stack traces.
- [x] 5.4 Implement the response writer and map `/health` with health checks (D5) to make 5.3 pass. Verify with `dotnet test`.
- [x] 5.5 Write integration tests for every `service-health` scenario:
  - healthy gives 200 with database Healthy
  - an anonymous request is not 401/403
  - an unreachable database (factory variant with a bad port) gives 503 Unhealthy with no host, password or stack trace in the body

  Confirm they pass.
- [x] 5.6 Document running the API and checking `/health` in the README. Verify that `dotnet run --project src/BallastLine.Api` (from `backend/`) plus `curl <url>/health` returns Healthy with compose running.

## 6. Angular application foundation

- [x] 6.1 Generate the workspace in `frontend/` with Angular CLI 22.x: standalone, zoneless, SCSS, strict, no SSR, Vitest. Verify that `npm test` and `npm run build` succeed, and that `zone.js` appears nowhere in `angular.json`, polyfills or `package.json`.
- [x] 6.2 Add `proxy.conf.json` forwarding `/api` and `/health` to the API dev URL, and wire it into `ng serve` (D9). Verify that with the API running, `http://localhost:4200/health` returns the API's health JSON.
- [x] 6.3 Document the frontend prerequisites and the run, test, build and coverage (`ng test --coverage`) commands in the README. Verify that each documented command runs as written.

## 7. Frontend error handling

- [x] 7.1 Write failing unit tests for `toApiError` covering every `client-error-handling` parsing scenario: ProblemDetails 500 with traceId, validation 400 with field errors, network failure (status 0), and a non-ProblemDetails body.
- [x] 7.2 Implement the `ApiError` model and `toApiError` to make 7.1 pass. Verify with `npm test`.
- [x] 7.3 Write failing unit tests for `ErrorStore`: `report` sets the current error signal, a newer error replaces the current one, and `dismiss` clears it.
- [x] 7.4 Implement `ErrorStore` with signals to make 7.3 pass. Verify with `npm test`.
- [x] 7.5 Write failing unit tests for `problemDetailsInterceptor`, using `HttpTestingController`:
  - errors are re-thrown as `ApiError`
  - non-validation errors are reported to `ErrorStore`
  - 400 validation errors are not reported globally but do reach the caller
  - requests with `SKIP_GLOBAL_ERROR` are not reported
- [x] 7.6 Implement the interceptor and the `SKIP_GLOBAL_ERROR` token, and register them via `provideHttpClient(withInterceptors([...]))` to make 7.5 pass. Verify with `npm test`.
- [x] 7.7 Write failing component tests for `ErrorBannerComponent`: it renders the title, the detail and trace id when present, uses `role="alert"`, hides when no error is set, and the dismiss button clears the error.
- [x] 7.8 Implement `ErrorBannerComponent` (standalone, plain accessible HTML/CSS) and place it in the app shell to make 7.7 pass. Verify with `npm test`.

## 8. Home view with backend health

- [x] 8.1 Write failing unit tests for `HealthService`: it calls `GET /health` with `SKIP_GLOBAL_ERROR` and maps 200 to healthy and 503 to unhealthy.
- [x] 8.2 Implement `HealthService` to make 8.1 pass. Verify with `npm test`.
- [x] 8.3 Write failing component tests for `HomeComponent` covering every home-view scenario: loading indicator, healthy, unhealthy (503), and unreachable (network error).
- [x] 8.4 Implement `HomeComponent` (standalone, signal-based state via `httpResource`/`computed`, mobile-first responsive CSS) and route it as the default route to make 8.3 pass. Verify with `npm test`.

## 9. End-to-end verification

- [x] 9.1 Run the full local flow from the README on a clean clone: `docker compose up -d`, `dotnet tool restore`, `dotnet ef database update`, run the API, then `npm ci` and `npm start` in `frontend/`. Verify that the home view shows backend and database as healthy at 375px and 1280px viewport widths, with no horizontal scrolling.
- [x] 9.2 Stop the database container while the app is running and reload the home view. Verify that it shows the database as unavailable. Then stop the API and verify that it shows the backend as unreachable.
- [x] 9.3 Run `coverage.ps1` (and `coverage.sh` where a POSIX shell is available). Verify that one merged report covers both the unit and integration test projects, all tests pass, and the summary shows coverage for every layer that has code (Application, Infrastructure and Api). Domain has no source files yet, so it appears once it gets its first type. Report the totals.
- [x] 9.4 Run `npm test -- --coverage` in `frontend/` and `dotnet build` with warnings as errors. Verify that all frontend tests pass and the build has zero warnings. Report the results.

## Workflow follow-up

- Archive the change once implementation is reviewed and merged.
- Confirm that `openspec/specs/` contains `service-health`, `api-error-responses` and `client-error-handling` after archiving.
