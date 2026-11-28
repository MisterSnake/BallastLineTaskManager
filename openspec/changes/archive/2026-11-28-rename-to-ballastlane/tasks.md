# Tasks

## 1. Baseline

- [x] 1.1 On a clean tree, record the green baseline: `dotnet build BallastLine.slnx` (zero warnings), `dotnet test --solution BallastLine.slnx` (unit and integration) and `npm test` in `frontend/` all pass. Save the counts of passed tests to compare after the rename.

## 2. Frontend display text (TDD)

- [x] 2.1 Change the expectations in `app.component.spec.ts` and `toolbar.component.spec.ts` to `'BallastLane Task Manager'`. Run `npm test` and verify both specs fail.
- [x] 2.2 Change the `<title>` in `frontend/src/index.html` and the `<h1>` in `toolbar.component.html` to "BallastLane Task Manager". Run `npm test` and verify that the specs from 2.1 pass.
- [x] 2.3 Change `SESSION_STORAGE_KEY` in `session.ts` to `'ballastlane.session'`. Verify that the session specs pass and that no spec still uses `'ballastline.session'`.

## 3. Backend code identity (refactor guarded by the suite)

- [x] 3.1 Replace `BallastLine` with `BallastLane` (exact case) in every file under `backend/` (D2: skip `bin/` and `obj/`). This covers the namespaces and `using` directives, the `ProjectReference` paths, the `.slnx` entries, the assembly-name constants and `StartsWith` prefix in `DependencyRuleTests.cs`, the path in `StartupValidation.cs`, the type names in the EF designer and snapshot files (D3), and the filters in `coverage.ps1` and `coverage.sh`. Verify by searching `backend/` for `BallastLine` with exact case: no results.
- [x] 3.2 Use `git mv` to rename the six project folders, their `.csproj` files and `BallastLine.slnx` to `BallastLane.*`. Verify that `git status` shows them as renames (`R`), not as deletes plus adds.
- [x] 3.3 Delete every `backend/**/bin` and `backend/**/obj` folder (D5), then run `dotnet build BallastLane.slnx`. Verify zero warnings and zero errors.
- [x] 3.4 Run the unit tests (`dotnet test --project tests/BallastLane.UnitTests`). Verify that the pass count matches the baseline from 1.1, and that `DependencyRuleTests` checks the `BallastLane.*` assemblies (it does not pass because it found nothing to check).
- [x] 3.5 Run `dotnet ef migrations has-pending-model-changes --project src/BallastLane.Infrastructure --startup-project src/BallastLane.Api`. Verify that it reports no pending changes and that no new migration file was created.

## 4. Local runtime configuration

- [x] 4.1 Replace `ballastline` with `ballastlane` (exact case) in `docker-compose.yml` (project name, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, healthcheck), in `appsettings.Development.json` (connection string, demo email, demo password), in `appsettings.json` (JWT issuer and audience, already covered by 3.1) and in `UserSecretsId` in `BallastLane.Api.csproj`. Verify that the connection-string values in compose and in appsettings match.
- [x] 4.2 Run `docker compose up -d` to start a fresh `ballastlane` database, then `dotnet ef database update` with the renamed projects. Verify that all three migrations are applied to an empty database.
- [x] 4.3 Run the integration tests (`dotnet test --project tests/BallastLane.IntegrationTests`). Verify that the pass count matches the baseline from 1.1, including the demo-user seeding and JWT tests.
- [x] 4.4 Run the API. Verify that `/health` reports Healthy and that logging in with `demo@ballastlane.example` / `BallastLane-Demo-1` returns an access token.

## 5. Documentation

- [x] 5.1 Update `README.md`: the title, every project and solution path, every `ballastline` connection string, the demo credentials, and the example `curl` and PowerShell requests. Keep the `BallastLineTaskManager` clone URL and `cd` line (out of scope until the GitHub repository is renamed). Verify that every command in the README runs as written from a fresh database.
- [x] 5.2 Add a short "Upgrading from BallastLine" note to the README Troubleshooting section, following the design's Migration Plan: remove the old volume with `docker compose -p ballastline down -v`, delete `bin`/`obj`, set custom user secrets again, sign in again. Verify that following the note on a machine with the old setup ends with a working app.

## 6. Final verification

- [x] 6.1 Search tracked file contents and paths for `ballast[ _-]?line`, ignoring case. Verify that the only matches are under `openspec/changes/archive/`, in this change's own artifacts (`openspec/changes/rename-to-ballastlane/`), and in two places in the README: the `BallastLineTaskManager` clone URL and `cd` line, and the "Upgrading from BallastLine" note (its heading and its `docker compose -p ballastline down -v` command).
- [x] 6.2 Generate the combined coverage report (`backend/coverage.ps1` or `coverage.sh`). Verify that it includes every `BallastLane.*` assembly with non-zero coverage, roughly matching the baseline.
- [x] 6.3 Run the frontend app against the API. Verify that the browser tab and toolbar show "BallastLane Task Manager" on desktop and mobile widths, and that the demo login works.

## Workflow follow-up

- After merging, the repo owner may rename the GitHub repository to `BallastLaneTaskManager` and then update the README clone URL in a follow-up commit.
- Archive the change after review.
