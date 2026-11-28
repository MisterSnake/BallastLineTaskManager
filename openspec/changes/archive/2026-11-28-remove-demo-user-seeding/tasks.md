# Tasks

Run backend commands from `backend/`, with Docker running.

## 1. Baseline

- [x] 1.1 Run `dotnet test --solution BallastLane.slnx` and the combined coverage script (`./coverage.ps1` or `./coverage.sh`). Record the unit and integration pass counts and the coverage totals, and verify that all tests pass.

## 2. Remove seeding

- [x] 2.1 Write a temporary integration test that starts the API in Development against its own empty, migrated database with `Seed:DemoUser:Enabled=true`, and asserts that the `users` table stays empty. Run it and verify that it fails because the demo account is created.
- [x] 2.2 Delete `Seeding/DemoUserSeeder.cs`, remove its registration and `using` from `Program.cs`, and remove the `Seed` block and its comment from `appsettings.Development.json`. Verify that the temporary test from 2.1 passes, then delete that test.
- [x] 2.3 Delete `DemoUserSeedingTests.cs`, including its `LogEntryAssertions` helper. In `DatabaseErrorLoggingTests.cs`, delete the seeding test, the `Seeding` helper and any `using` that is no longer needed. In `ApiFactory.cs`, remove the setting that disables seeding and its comment. Verify that `dotnet build BallastLane.slnx` succeeds without warnings.
- [x] 2.4 In `Infrastructure/DependencyInjection.cs`, remove the mention of the demo user from the logging comment and keep the logging settings unchanged. Verify that `Registering_an_existing_email_logs_no_error` and `A_failed_write_that_is_not_a_duplicate_is_still_logged_as_an_error` pass.

## 3. README

- [x] 3.1 Remove the "Demo account" section, keeping its "Stopping" and "Running it again" subsections under "Quick start". Change step 5 of the quick start to sign up and then log in. Verify that no link points to `#demo-account` and that the remaining anchor links resolve.
- [x] 3.2 Change the bash and PowerShell task API examples to register an example account before logging in with it. Verify that both sets of commands work as written against a running API, apart from replacing the due date, and that they can be run a second time.
- [x] 3.3 Remove or reword the other demo account references: the troubleshooting row, the committed-secrets warning, the pepper note after the user-secrets commands, the sign-in instructions and the BallastLine upgrade steps. Keep the warning that changing the pepper stops existing accounts from signing in. Add a short note that a previously created demo account is not removed, that its password is public, and that recreating a local database removes it but deletes all its data. Verify by searching the README that every remaining mention of "demo" or "seed" belongs to that note.

## 4. Integration checks

- [x] 4.1 Run `dotnet test --solution BallastLane.slnx` and verify that all unit and integration tests pass. Compared with 1.1, the only tests missing are the deleted seeding tests. The unit test count is unchanged because no unit test covers seeding, and no new unit test is needed for removed behavior.
- [x] 4.2 Run the combined coverage script and verify that it produces one report for unit and integration tests, with no entry for the seeder. Compare the totals with 1.1 and explain any drop.
- [x] 4.3 Follow the README quick start on an empty database: start the API and the frontend, sign up, log in and open the task list. Verify that all steps work and that the API log shows no startup errors. Recreating the local database deletes its data, so ask first or use a separate empty database.
- [x] 4.4 Search tracked files, excluding `openspec/changes/` and `openspec/specs/`, for `seed` and `demo`. Verify that the only matches are the README note from 3.3 and unrelated text such as package lock hashes.
