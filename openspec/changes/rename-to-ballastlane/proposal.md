# Proposal

## Why

The project is called "BallastLane", but the codebase, UI and docs all spell it "BallastLine". The name needs to be correct everywhere it appears (what users see, code identifiers, local runtime configuration and docs) before the wrong spelling spreads further.

## What Changes

- **UI text (frontend):** the browser title and toolbar heading become "BallastLane Task Manager".
- **Code identity (backend):** rename the six projects and folders (`BallastLine.Api`, `.Application`, `.Domain`, `.Infrastructure`, `.UnitTests`, `.IntegrationTests`), the solution file (`BallastLine.slnx` -> `BallastLane.slnx`), every root namespace and `using`, and the name strings the compiler does not check: the assembly names in the architecture tests, the `appsettings` path in the startup-validation tests, the CLR type names in the EF Core migration designer and snapshot files, and the coverage include/exclude filters in `coverage.ps1` and `coverage.sh`.
- **Local runtime configuration (both apps):**
  - **BREAKING (local dev):** the Docker Compose project name, the database name, the database user and the database password change from `ballastline`/`ballastline_local` to `ballastlane`/`ballastlane_local`. Existing local databases are not migrated: developers start from a fresh volume.
  - **BREAKING (local dev):** `UserSecretsId` changes to `ballastlane-api`, so secrets stored under the old id are no longer read.
  - The demo account becomes `demo@ballastlane.example` / `BallastLane-Demo-1`.
  - The JWT issuer and audience become `BallastLane.Api` / `BallastLane.Client`, so tokens already issued stop working.
  - The frontend session storage key becomes `ballastlane.session`, so existing browser sessions are signed out.
- **Docs:** update every reference in the README and add a short note on what developers must do after pulling this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. No spec states the product name: `client-authentication` refers only to "the application name". This change sets `skip_specs: true`.

## Impact

- **Applications affected:** both backend and frontend.
- **Code:** about 170 files across `backend/`, `frontend/src/`, `docker-compose.yml`, `README.md` and the coverage scripts. Project folders move with `git mv`.
- **APIs:** endpoints, routes and response shapes do not change. Only the token issuer and audience values change.
- **Database:** the schema does not change and there are no new migrations. Existing migration IDs and `__EFMigrationsHistory` stay the same. Only the designer metadata strings are updated.
- **Developers:** after pulling, each developer must recreate the local database volume and set any custom user secrets again (documented in the README).

## Out of Scope

- Renaming the GitHub repository (`MisterSnake/BallastLineTaskManager`) and the local clone folder. This is an outward-facing step for the repo owner. The README clone URL stays as it is until the repository is renamed.
- Archived OpenSpec changes under `openspec/changes/archive/`. They are historical records and stay unchanged.
- Migrating data from an existing `ballastline` database into the renamed one.
- Any behavior change other than the name.
