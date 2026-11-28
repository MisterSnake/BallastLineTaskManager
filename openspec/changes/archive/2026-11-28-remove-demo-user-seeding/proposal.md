# Proposal

## Why

The API creates a demo account at startup, but no product feature depends on it: anyone can create an account through sign-up. The seeder adds code, configuration, tests, documentation and a published demo password that all have to be maintained. We assume that nothing requires a ready-made account.

## What Changes

Affected application: **backend** (plus the root README). The frontend is not affected.

- **BREAKING** (local setup): the API no longer creates a demo account at startup. After a fresh setup, there is no account until someone signs up.
- Remove the startup seeder and its registration in the API, completely rather than only disabling it.
- Remove the `Seed:DemoUser` settings, including the committed demo credentials.
- Remove the tests that cover seeding, and the test setup that turns it off.
- Update the README: the quick start asks the reader to sign up, the API examples register their own account before logging in, and references to the demo account are removed or reworded.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-authentication`: remove the requirement that a demo user is seeded at startup.

## Impact

- **API:** `Seeding/DemoUserSeeder.cs`, `Program.cs` and `appsettings.Development.json`.
- **Infrastructure:** only a code comment that mentions the demo user. The logging settings it explains stay, because duplicate registrations still need them.
- **Tests:** `DemoUserSeedingTests.cs`, `DatabaseErrorLoggingTests.cs` and `ApiFactory.cs`.
- **Documentation:** the root README.
- **Existing databases:** a demo account that was already created stays, and its password remains public in the git history.
- **HTTP endpoints, database schema and dependencies:** no changes, so no migration is needed.

## Out of Scope

- Changes to registration, login or any other endpoint behavior.
- Deleting demo accounts from existing databases, by migration or by startup code.
- Any replacement way of creating accounts or sample data, such as a script.
- Rewriting git history or editing archived OpenSpec changes.
- Frontend changes.
