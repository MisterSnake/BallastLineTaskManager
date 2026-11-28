# Proposal

## Why

Users can sign up and log in, but once signed in they have nothing to do: the application has no domain feature yet. Task management is the core purpose of the product. This change adds personal tasks that users can create, view, edit and delete, as one vertical slice through backend and frontend, built on the existing authentication so every task belongs to exactly one user and is visible only to that user.

## What Changes

Affected applications: **both** (backend and frontend).

Backend:
- New `tasks` table (EF Core migration `AddTasks`) with id, owner (foreign key to `users`), title, description, status, due date, and creation and update timestamps.
- A new `/api/tasks` route group. Every endpoint requires an authenticated user, and the owner is always taken from the token's `sub` claim, never from the request:
  - `POST /api/tasks` creates a task and returns `201 Created` with the task and a `Location` header.
  - `GET /api/tasks` returns the caller's tasks, paginated in the database (`page`, `pageSize` ≤ 100), optionally filtered by `status`, sorted by due date and then creation time.
  - `GET /api/tasks/{id}` returns one task.
  - `PUT /api/tasks/{id}` replaces a task's title, description, status and due date.
  - `DELETE /api/tasks/{id}` deletes a task and returns `204`.
- A task owned by someone else is treated exactly like a task that does not exist: `404` ProblemDetails, so task ids belonging to other users are not revealed.
- Validation with FluentValidation, returned as `400` ProblemDetails with field errors: title required (1–200 characters after trimming), description optional (≤ 2000), status one of `Todo`, `InProgress`, `Done` (defaults to `Todo` on create), due date required and date-only.
- Due date rule: it must not be in the past (today counts as valid). It is checked on create, and on update only when the due date changes, so an overdue task can still be edited or marked done.

Frontend:
- A "Tasks" entry in the toolbar and a `/tasks` list view inside the authenticated area: a table on desktop and cards on mobile, with a Material paginator, a status filter, and empty and loading states.
- `/tasks/new` and `/tasks/:id` views sharing one task form (title, description, status select, due date picker that cannot pick past dates), with client-side rules matching the backend and backend field errors shown next to their fields.
- Delete with a confirmation dialog.
- Signal-based state, reusing the existing auth interceptor and ProblemDetails error handling.

Documentation:
- README updated with the `AddTasks` migration and the task endpoints and their response codes.

## Capabilities

### New Capabilities
- `task-management`: backend personal-task API — the task model and its validation rules, owner-scoped create, read, list, update and delete, pagination and filtering of the list, and the error responses for each operation.
- `client-task-management`: frontend task views — the task list with pagination and filtering, the create and edit form, deleting with confirmation, navigation to tasks, and responsive behavior.

### Modified Capabilities
- None. The toolbar requirement in `client-authentication` already designates the toolbar as the place for feature navigation, and the existing route guard protects new routes without changes to its requirements.

## Out of Scope

- Sharing tasks or assigning them to other users; any access to another user's tasks, including by administrators.
- Text search, tags, priority, subtasks, attachments and comments.
- Filters other than status (for example overdue or date range) and user-selectable sorting.
- Soft delete, archive, restore and undo.
- Optimistic concurrency control: concurrent updates to the same task use last write wins.
- Due times, time zones per user, reminders and notifications.
- Recurring tasks.
- Bulk operations (multi-select delete or status change).

## Impact

- **Backend code:** new Domain `TaskItem` entity and `TaskItemStatus` enum; Application commands, queries, validators and abstractions (task repository and task reader) under a `Tasks` feature folder; Infrastructure EF configuration, repository and Dapper reader; API `/api/tasks` route group and a not-found exception handler.
- **Database:** new migration `AddTasks` adding the `tasks` table, a foreign key to `users` with cascade delete, a check constraint on status, and an index supporting the owner-scoped, sorted list query.
- **New backend dependencies:** none.
- **Frontend code:** new `features/tasks` area (API service, store, list, form and confirm-dialog components), new child routes under the authenticated route, and a toolbar entry.
- **New frontend dependencies:** none beyond Angular Material modules already installed (`@angular/material` datepicker, table, paginator, select, dialog, chips).
- **README:** migration and task API documentation.
