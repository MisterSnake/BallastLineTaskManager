# Design

## Context

The repository is empty apart from `openspec/`. See proposal.md (Why) for motivation. The stack is fixed by the project context: .NET 11 (SDK 11.0.x, C# 15), Angular 22.x, PostgreSQL, Clean Architecture with CQRS/MediatR, EF Core for writes, Dapper for reads, and TDD with one combined coverage report. The development machine has Node 26 (Angular 22 supports `^22.22.3 || ^24.15.0 || >=26`). It does not have the .NET 11 SDK yet, and Docker has not been checked. Both are prerequisites.

Requirements are defined in `specs/service-health`, `specs/api-error-responses` and `specs/client-error-handling`.

## Goals / Non-Goals

**Goals:**
- Build a walking skeleton where every layer and test type is exercised at least once: Angular -> API -> PostgreSQL, unit tests, Testcontainers integration tests, and the merged coverage report.
- Set conventions (naming, folder layout, package management, error contract) that feature changes copy rather than reinvent.

**Non-Goals:**
- No MediatR command or query handlers for business features. The pipeline (behaviors, registration) is wired and unit-tested with test-only requests.
- No repository implementations. The repository pattern starts with the first aggregate.
- No styling system or UI library. Only minimal native CSS is used.

## Decisions

### D1. Repository layout and naming

```
/
+-- README.md, .editorconfig, .gitignore, .gitattributes
+-- docker-compose.yml              # postgres
+-- backend/
|   +-- global.json                 # SDK 11.0.100, rollForward: latestFeature
|   +-- Directory.Build.props       # net11.0, Nullable, ImplicitUsings, TreatWarningsAsErrors
|   +-- Directory.Packages.props    # Central Package Management
|   +-- .config/dotnet-tools.json   # dotnet-ef, dotnet-reportgenerator-globaltool
|   +-- BallastLine.slnx
|   +-- coverage.ps1 / coverage.sh  # unit + integration -> merged report
|   +-- src/
|   |   +-- BallastLine.Domain/
|   |   +-- BallastLine.Application/
|   |   +-- BallastLine.Infrastructure/
|   |   +-- BallastLine.Api/
|   +-- tests/
|       +-- BallastLine.UnitTests/
|       +-- BallastLine.IntegrationTests/
+-- frontend/                       # Angular CLI workspace
```

- **Self-contained applications:** everything that only the backend uses lives in `backend/`, as the frontend's files live in `frontend/`. The root holds only what covers the whole repository, plus the development database. Backend commands run from `backend/`, because `dotnet` resolves `global.json` and the local tool manifest from the current directory upward. Alternative considered: .NET tooling files at the root, so that commands run from there. It was rejected because it mixes backend files with repository-wide ones.
- **Solution format:** `.slnx` is the default in the .NET 10+ SDK. It's readable and merges cleanly.
- **Package management:** Central Package Management (`Directory.Packages.props`) keeps every package on one version across all six projects. The alternative, per-project versions, drifts over time.
- **Tool versions:** a local tool manifest pins `dotnet-ef` and ReportGenerator, so the README commands work after a plain `dotnet tool restore`.
- **Test projects:** one unit test project and one integration test project, rather than one test project per layer. Test folders mirror the layer namespaces. This matches the "two kinds of tests, one report" model and keeps the solution small. It can be split later if build times grow.

### D2. Clean Architecture dependency rules

```
  Api ----------> Infrastructure ----> Application ----> Domain
   |                                        ^
   +----------------------------------------+
```

- **Domain:** no package references.
- **Application:** MediatR, FluentValidation. Defines abstractions such as `IDbConnectionFactory` for reads and a future `IUnitOfWork` and repositories for writes.
- **Infrastructure:** EF Core + Npgsql, Dapper. Implements the Application abstractions.
- **Api:** composition root, endpoints, exception handlers.
- Each layer exposes an `Add<Layer>(IServiceCollection, IConfiguration)` extension, so `Program.cs` stays a thin composition root.
- Dependency rules are enforced by unit tests that inspect assembly references, for example "Domain references no other project or EF assembly". Tests fail if a rule is broken, rather than relying on code review. Alternative considered: NetArchTest or ArchUnitNET. Plain reflection tests are enough for now and avoid a dependency.

### D3. Data access foundation (EF Core for writes, Dapper for reads)

- **Writes:** `AppDbContext` in `Infrastructure/Persistence`. It applies every `IEntityTypeConfiguration<>` from the Infrastructure assembly (`ApplyConfigurationsFromAssembly`), so future Domain entities stay free of EF. There are no entities yet.
- **Reads:** `IDbConnectionFactory` (Application) is implemented in Infrastructure on top of one shared `NpgsqlDataSource` singleton. Dapper queries open connections through it. EF Core uses the same data source (`UseNpgsql(dataSource)`), so connection pooling and configuration are defined once.
- **Connection string:** `ConnectionStrings:Default`. Dev values come from `appsettings.Development.json` (pointing at docker-compose with non-secret local credentials). User secrets or environment variables override them.
- **Data access paths in this change:**
  - Health check: **read**, through `IDbConnectionFactory` (Dapper `SELECT 1`). This exercises the read path for real.
  - Migrations: EF Core.
  - There are no write paths yet.

### D4. Migrations

- **Initial migration:** `InitialCreate`, generated from an empty model. It only creates `__EFMigrationsHistory`, but it makes "the schema exists only through migrations" true from the first commit. Migrations live in `Infrastructure/Persistence/Migrations`.
- **Dev:** migrations are applied explicitly with `dotnet ef database update --project src/BallastLine.Infrastructure --startup-project src/BallastLine.Api` (from `backend/`), documented in the README.
- **Startup:** the API does **not** migrate automatically on startup. Alternative considered: auto-migrate in Development. It was rejected because it hides migration errors and doesn't carry over to production.
- **Integration tests:** the fixture calls `Database.MigrateAsync()` against the container once per test run, so tests always run against the real migration chain. Tests never call `EnsureCreated`.

### D5. Health endpoint

- **Mechanism:** ASP.NET Core Health Checks (`AddHealthChecks()` + `MapHealthChecks("/health")`), with a custom `DatabaseHealthCheck` in Infrastructure that uses `IDbConnectionFactory`, and a custom JSON response writer in Api that outputs `{ status, entries: { database: { status } } }` with no exception data. This satisfies the spec's no-leak rule.
- **Not MediatR:** health checks are infrastructure plumbing, not a use case. Going through MediatR would add a layer with no benefit and lose the built-in 200/503 status mapping.
- **Alternative considered:** the `AspNetCore.HealthChecks.NpgSql` package. A custom check is about 15 lines, can be unit-tested with a substituted factory, and exercises our own read path.
- **Error contract exception:** the 503 unhealthy response keeps the health report format (`application/json`) instead of ProblemDetails. ProblemDetails needs a numeric `status` equal to the HTTP code, while the report's `status` is `Unhealthy`. `api-error-responses` states this as its only exception.
- **Routes:** `/health` stays at the root. Future business endpoints go under `/api/...`.

### D6. Error handling pipeline (ProblemDetails)

```
 request --> [Exception handler middleware] --> [Status code pages] --> endpoints
                    |                                   |
     IExceptionHandler chain (in order):          404/405 w/o body
       1. ValidationExceptionHandler -> 400 + errors     -> ProblemDetails
       2. BadHttpRequestExceptionHandler -> 400
       3. GlobalExceptionHandler -> 500 (generic), logs
                    |
                    v
      IProblemDetailsService (AddProblemDetails)
        CustomizeProblemDetails: add traceId (Activity.Current?.Id ?? HttpContext.TraceIdentifier)
```

- `builder.Services.AddProblemDetails(...)` + `app.UseExceptionHandler()` + `app.UseStatusCodePages()` are the framework-native RFC 9457 path. The alternative, hand-written middleware, duplicates what the framework already provides.
- **Validation:** a MediatR `ValidationBehavior<TRequest,TResponse>` runs every registered `IValidator<TRequest>`. On failure it throws `ValidationException` (FluentValidation), which `ValidationExceptionHandler` maps to `ValidationProblemDetails` with an `errors` dictionary.
  - Alternative considered: a Result pattern instead of exceptions. It was rejected for now because it's more ceremony for every handler. It can be revisited later without changing the HTTP contract.
- **Non-Development environments:** `GlobalExceptionHandler` logs the exception with the trace id and returns `title: "An unexpected error occurred."`, with no `detail` and no exception data. In Development it may include `detail` for convenience. The spec only prohibits it outside Development.
- **How integration tests get endpoints:** there are no business endpoints yet, but the validation, malformed-body and 500 scenarios need endpoints to hit. The integration test project's `WebApplicationFactory` registers **test-only endpoints** through an `IStartupFilter`: one that sends a validated MediatR request, one that accepts a JSON body, and one that throws. These are never compiled into the Api assembly.

### D7. Integration test infrastructure

- `PostgresContainerFixture` is an xUnit assembly fixture that starts `postgres` through `Testcontainers.PostgreSql`, using the **same image tag as docker-compose**, once per test run.
- `ApiFactory : WebApplicationFactory<Program>` overrides `ConnectionStrings:Default` with the container's connection string, adds the test-only endpoints and runs migrations.
- **Isolation between tests:** the skeleton has no data. When the first tables appear, Respawn (or transaction rollback) will be introduced. This is noted as an open question rather than built now.
- **Health "unhealthy" scenario:** a factory variant points `ConnectionStrings:Default` at an unreachable port. No container is stopped, which keeps tests fast and deterministic.

### D8. Test stack and the combined coverage report

- **Test frameworks:** xUnit v3, Shouldly, NSubstitute, Bogus (unit), plus Testcontainers.PostgreSql and Microsoft.AspNetCore.Mvc.Testing (integration).
- **Coverage collection:** `coverlet.MTP` in both test projects, producing Cobertura XML per project. This is the fallback from Risks: xUnit v3 4.x runs on Microsoft.Testing.Platform, which the .NET 11 SDK cannot run through VSTest, so `coverlet.collector` does not work. `global.json` selects the Microsoft.Testing.Platform runner.
- **Merging:** the `coverage.ps1` / `coverage.sh` scripts run:

  ```
  dotnet test --solution BallastLine.slnx --results-directory artifacts/test-results --results-directory-layout per-module
              --coverlet --coverlet-output-format cobertura --coverlet-include "[BallastLine.*]*" (plus exclusions)
  dotnet reportgenerator -reports:"artifacts/test-results/**/*cobertura*.xml"
                         -targetdir:artifacts/coverage -reporttypes:"Html;Cobertura;TextSummary"
  ```

  ReportGenerator merges both projects' results into **one** report and prints a text summary. Coverage excludes test projects, generated `Migrations/*` and `Program.cs`'s top-level bootstrap.
- **Alternative considered:** Microsoft's own code coverage extension for Microsoft.Testing.Platform. Coverlet and ReportGenerator are the most widely documented pair. They can be swapped later without touching tests.
- **Frontend coverage:** produced separately by Vitest (`ng test --coverage`). The "combined unit + integration" rule applies to the backend, where both test types exist. The README documents both commands.

### D9. Frontend architecture

- **Generation:** created with `ng new` (Angular CLI 22.x): standalone, zoneless (`provideZonelessChangeDetection`, no `zone.js` in polyfills), SCSS, strict mode, no SSR, Vitest as the test runner. `npm` is the package manager. The workspace lives in `frontend/` with its own `package.json`. There's no root-level JS workspace, since there's only one JS app.
- **Dev connectivity:** `proxy.conf.json` forwards `/api` and `/health` to the API's dev URL, so the browser stays same-origin in dev and needs no CORS. Production hosting is out of scope.
- **Structure:**

  ```
  src/app/
  +-- core/
  |   +-- http/
  |   |   +-- api-error.ts                  # ApiError model + toApiError() mapper
  |   |   +-- problem-details.interceptor.ts# functional HttpInterceptorFn
  |   |   +-- http-context-tokens.ts        # SKIP_GLOBAL_ERROR
  |   +-- errors/
  |       +-- error-store.ts                # signal-based global error state
  |       +-- error-banner.component.ts     # standalone, shown in app shell
  +-- features/
  |   +-- home/
  |       +-- health.service.ts             # GET /health -> typed status
  |       +-- home.component.ts             # standalone, signal state
  +-- app.config.ts / app.routes.ts / app.component.ts
  ```

- **Error model:** `ApiError { status: number; title: string; detail?: string; traceId?: string; fieldErrors?: Record<string, string[]> }`. `toApiError(HttpErrorResponse)` is a pure function, so it's straightforward to unit-test against every spec scenario. It covers ProblemDetails, validation ProblemDetails, status 0 (network), and non-JSON bodies.
- **Interceptor:** `problemDetailsInterceptor` catches errors, maps them with `toApiError`, and re-throws the `ApiError` so callers always get the same type. Non-validation errors (not a 400 with `fieldErrors`) are also pushed to `ErrorStore`, unless the request sets the `SKIP_GLOBAL_ERROR` `HttpContextToken`.
  - The token exists for calls whose view handles errors itself. The health call uses it, because a 503 from `/health` is an expected state, not a global error.
  - The future auth interceptor will be registered **before** this one in `withInterceptors([...])`.
- **State:**
  - `ErrorStore` holds a `signal<ApiError | null>`, with `report()` and `dismiss()`. It shows one error at a time; a newer error replaces the current one. Keeping a queue isn't needed yet.
  - `HealthService` wraps Angular's signal-based `httpResource` and exposes a `computed` state, `loading | healthy | unhealthy | unreachable`, which `HomeComponent` maps to what it shows. Only a 503 means unhealthy; every other failure, including a proxy's 502 when the API is down, means unreachable. There are no RxJS subscriptions in components.
- **Display:** `ErrorBannerComponent` uses `role="alert"`, shows the title, the detail and trace id when present, and has a dismiss button. It sits at the top of the app shell.
- **Responsive behavior:** mobile-first CSS with flexbox. Content sits in a centered container (`max-width` ~ 960px, fluid below it), and the banner and health card span the full width on narrow screens. One breakpoint (~600px) adjusts padding and typography. Verified at 375px and 1280px widths.
- **No UI library yet:** this change renders two small pieces (a banner and a status card) in plain, accessible HTML and CSS. Committing to a library (Angular Material, PrimeNG, Spartan, etc.) now would be a decision made without the requirements that should drive it. The project context requires the first change with real UI to propose and justify one. These two components are expected to be restyled then.

## Risks / Trade-offs

- [.NET 11 is STS and was released two weeks ago. Some third-party packages may lag behind, especially Npgsql EF provider 11.x and Testcontainers.] -> Check package availability on `net11.0` as the first implementation task. If a package isn't ready, use its latest version that runs on `net11.0` and record it in the README.
- [The .NET 11 SDK and Docker aren't installed yet.] -> The README prerequisites come first. Implementation starts with a toolchain check task.
- [coverlet.collector and xUnit v3 / Microsoft.Testing.Platform compatibility could break `--collect`.] -> Prove the coverage script on the skeleton early, in the same task that adds the first test. If needed, fall back to `coverlet.MTP` or Microsoft code coverage with Cobertura output. ReportGenerator merging stays the same.
- [Testcontainers needs Docker, which makes integration tests slower and depend on the environment.] -> Use one container per test run (assembly fixture) and an Alpine Postgres image.
- [Exceptions for validation add overhead and could be used for control flow.] -> They're limited to validation at the pipeline boundary. Domain errors in future changes should be modeled explicitly.
- [Test-only endpoints could drift from real endpoint behavior.] -> They go through the same pipeline: MediatR, validation behavior, and exception handlers. Only the route registration is test-specific.
- [The plain-CSS components will be thrown away when a UI library is chosen.] -> They're intentionally tiny, and their logic (ErrorStore, toApiError, health state) is independent of the library and stays.

## Migration Plan

There's nothing to migrate: this is a greenfield setup. The `InitialCreate` migration is the first entry in the migration history. Rollback means reverting the commit. No deployed environment exists.

## Open Questions

- Test data isolation (Respawn vs. per-test transactions) for the first change that adds tables. This doesn't affect the skeleton.
- Exact PostgreSQL major version tag (for example `postgres:18-alpine`). Pick the latest stable major supported by Npgsql at implementation time, and use the same tag in docker-compose and Testcontainers.
