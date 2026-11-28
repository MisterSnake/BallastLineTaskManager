# Design

## Context

See proposal.md (Why) for the motivation. The old name appears in four forms, each with its own risk:

```
 Form                       Examples                                   Checked by
 -------------------------  -----------------------------------------  -------------------
 PascalCase identifier      namespaces, project/folder names, .slnx    compiler + tests
 PascalCase string literal  arch-test assembly names, EF designer      nothing (silent)
                            type names, coverage filters, JWT issuer
 lowercase identifier       compose project, DB name/user/password,    runtime only
                            UserSecretsId, demo email, session key
 Display text               <title>, toolbar <h1>, README              frontend specs
```

In Development, startup uses the secrets committed in `appsettings.Development.json`. User secrets only override them. If secrets stored under the old `UserSecretsId` stop being read, the API still starts, but it runs with the committed values instead of the developer's own.

## Goals / Non-Goals

**Goals:**
- Zero matches of the old name (any casing) in tracked files outside the exclusions listed in D2, including file and folder names.
- Git history follows every moved file (rename detection, not delete plus add).
- The build has zero warnings and every unit, integration and frontend test passes after the rename.

**Non-Goals:**
- No change to the database schema, the migration IDs or the API surface.
- No compatibility shims (for example, accepting old-issuer tokens or reading the old session key).

## Decisions

### D1. Treat the rename as a refactor guarded by the existing suite, plus TDD for visible text
The display text has specs (`app.component.spec.ts`, `toolbar.component.spec.ts`). Their expectations change to "BallastLane Task Manager" first and are run to see them fail, then the templates change. The backend rename changes no behavior, so the existing unit and integration suites are the safety net, and they must be green before and after. Alternative considered: a new test that scans the repo for the old name. Rejected because it would need to know about the excluded paths and adds upkeep. A verification search in the final task covers this instead.

### D2. Edit content with an exact-case replacement, then move files with `git mv`
The replacement uses two exact-case pairs, `BallastLine` -> `BallastLane` and `ballastline` -> `ballastlane`, so that every spelling keeps its casing. File contents are replaced first, then folders and files are renamed with `git mv` (projects, `.csproj`, `.slnx`). Folder moves are kept separate from content edits so Git can match each moved file to its old path.
Excluded: `openspec/changes/archive/**`, `bin/`, `obj/`, `node_modules/`, `.git/`, and the literal `BallastLineTaskManager` (the README clone URL and `cd` line), which stays until the GitHub repository is renamed.
Two places must name the old spelling and are also allowed to keep it: the README "Upgrading from BallastLine" note (its heading and its `docker compose -p ballastline down -v` command, which developers need to remove the old setup), and this change's own artifacts in `openspec/changes/rename-to-ballastlane/`, which describe the rename and move under the archive when the change is archived.
Alternative considered: IDE "rename project" refactorings. Rejected because they miss the string literals, the compose and appsettings values, and the docs.

### D3. Update the strings in EF Core migration designer and snapshot files, and add no new migration
The `.Designer.cs` files and `AppDbContextModelSnapshot.cs` refer to entities by CLR name (`"BallastLine.Domain.Users.User"`). They are updated with the same replacement. The migration IDs and the `Up`/`Down` bodies do not change, so `__EFMigrationsHistory` stays valid. Running `dotnet ef migrations has-pending-model-changes` afterwards proves the snapshot matches the model.

### D4. Change all local runtime identifiers together, with no compatibility code
The DB name, user and password change together in `docker-compose.yml`, `appsettings.Development.json` and the README so that they stay consistent. The compose project name change already gives a new volume (`ballastlane_<volume>`), so the fresh database comes from that and needs no extra step. The JWT issuer and audience, the session key and the demo credentials change without fallbacks: this is a dev-stage project, and the only effect is that users are signed out.

### D5. Delete `bin/` and `obj/` before the first build
Old `obj/` folders hold generated `AssemblyInfo` and `project.assets.json` files with the old names. Once projects move, these can cause duplicate-attribute or stale-reference build errors. Delete them before the first build after the move.

## Risks / Trade-offs

- [A string literal is missed and nothing fails: coverage filters match nothing, or the architecture tests check nothing] -> The final verification search for the old name in any casing must return only the exclusions listed in D2. The combined coverage report must show non-zero coverage for every `BallastLane.*` assembly.
- [A developer's existing `ballastline` volume is left behind and takes up disk space] -> The README explains how to remove it: `docker compose -p ballastline down -v`.
- [Developers who stored custom secrets lose them without warning, and the API starts with the committed dev values instead] -> A README note says to run the `user-secrets set` commands again.
- [Case-only collisions on Windows] -> Not a risk: "Line" -> "Lane" changes letters, not just case, so `git mv` works directly.
- [Merge conflicts with other branches in flight] -> Land the change on its own branch and merge it quickly. Other branches rebase onto it.

## Migration Plan

1. Before pulling (optional), remove the old database: `docker compose down -v`.
2. Pull, delete `backend/**/bin` and `backend/**/obj`, then `docker compose up -d`, `dotnet restore BallastLane.slnx` and `dotnet ef database update ...`.
3. If you used custom secrets, set them again under the new `UserSecretsId`.
4. Sign in again in the browser. The demo account is now `demo@ballastlane.example`.

Rollback: revert the commit and run the same steps with the old names.
