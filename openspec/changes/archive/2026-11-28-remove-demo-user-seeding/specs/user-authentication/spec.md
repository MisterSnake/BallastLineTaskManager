# Spec Delta

## REMOVED Requirements

### Requirement: Demo user is seeded
**Reason**: No product feature depends on a ready-made account, and anyone can create one through sign-up. Keeping the demo account means maintaining startup code, configuration, tests and a published password.
**Migration**: Create an account through the sign-up page or `POST /api/auth/register`. The `Seed:DemoUser` settings no longer have any effect and can be deleted. A demo account that already exists is not removed. Because its password is public, remove it from any database where that matters. For a local database, it can be recreated, which deletes all of its data.
