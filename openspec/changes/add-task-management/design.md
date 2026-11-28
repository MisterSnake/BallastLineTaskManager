# Design

## Context

See proposal.md (Why). Requirements live in `specs/task-management` (backend) and `specs/client-task-management` (frontend).

Current state that shapes the approach:

- **Backend:** Clean Architecture with MediatR, `ValidationBehavior` (FluentValidation) and a `ValidationExceptionHandler` that turns validation failures into 400 ProblemDetails with camel-cased field keys. JWT bearer authentication with `MapInboundClaims = false`, so the user id is the `sub` claim, and a fallback policy that requires an authenticated user on every endpoint unless it opts out. `TimeProvider.System` is registered in Application. `users` uses snake-case names in `UserConfiguration`; EF Core writes through repositories, Dapper reads through `IDbConnectionFactory` over one shared `NpgsqlDataSource`. Domain types are EF-free. Exception handlers are registered in order in `ErrorHandlingExtensions`.
- **Frontend:** Angular 22, standalone, zoneless, Angular Material already installed and used (toolbar, login, register, home). `authGuard` protects all children of the `''` route, `authInterceptor` attaches the token, and `problemDetailsInterceptor` reports non-validation errors to `ErrorStore` unless the request sets `SKIP_GLOBAL_ERROR`. The toolbar already switches to a `mat-menu` at ≤600px through `BreakpointObserver`.
- **Tests:** Testcontainers PostgreSQL fixture, `ApiFactory`, `AuthApi` helper for signing in, and per-test unique data via Bogus.

## Goals / Non-Goals

**Goals:**
- Make owner scoping come from the shape of the data access code: no task read or write path exists without an owner id, so "forgot to check the owner" cannot happen.
- One definition of the due-date rule, shared by create and update.
- Frontend list state driven entirely by the URL, so pagination and filters survive reload and back/forward.

**Non-Goals:**
- A generic repository or a generic CRUD framework. Only the task access paths are added.
- Rate limiting on task endpoints. The existing limiter protects the auth group only; task endpoints require a valid token.
- Any change to the authentication or error-handling capabilities.

## Decisions

### 1. Backend layer map and CQRS

The entity is named `TaskItem`, not `Task`, to avoid clashing with `System.Threading.Tasks.Task` in every async signature. The API and UI still call it a task.

```
Domain           TaskItem (Id, OwnerId, Title, Description?, Status, DueDate: DateOnly,
                           CreatedAt, UpdatedAt)
                   TaskItem.Create(ownerId, title, description, status, dueDate, now)
                   TaskItem.Update(title, description, status, dueDate, now)
                     both trim title, turn a blank description into null, set timestamps
                 TaskItemStatus enum { Todo, InProgress, Done }

Application      Abstractions/Tasks:  ITaskRepository (write), ITaskReader (read)
                 Common: PagedResult<T>(Items, Page, PageSize, TotalCount)
                 Tasks/TaskInputRules     shared FluentValidation rules + DueDatePolicy
                 Tasks/Create:  CreateTaskCommand   + validator + handler   -> command
                 Tasks/Update:  UpdateTaskCommand   + validator + handler   -> command
                 Tasks/Delete:  DeleteTaskCommand   + handler               -> command
                 Tasks/GetById: GetTaskByIdQuery    + handler               -> query
                 Tasks/List:    ListTasksQuery      + validator + handler   -> query
                 TaskNotFoundException  (-> 404)
                 TaskOwnerNotFoundException (-> 401)

Infrastructure   Persistence/Configurations/TaskItemConfiguration (IEntityTypeConfiguration)
                 Persistence/Tasks/TaskRepository  (EF Core)
                 Persistence/Tasks/TaskReader      (Dapper)
                 Migration: AddTasks

Api              Endpoints/TaskEndpoints  route group /api/tasks, .RequireAuthorization()
                 Endpoints/TaskRequests   CreateTaskRequest, UpdateTaskRequest (body DTOs)
                 Authentication/ClaimsPrincipalExtensions.GetUserId()
                 ErrorHandling/TaskNotFoundExceptionHandler, TaskOwnerNotFoundExceptionHandler
```

| Use case | Type | Data access | Notes |
|---|---|---|---|
| Create | Command `CreateTaskCommand` → `TaskDto` | **EF Core** insert via `ITaskRepository.AddAsync` | FK violation on `owner_id` (`23503`) → `TaskOwnerNotFoundException` → 401 |
| Read one | Query `GetTaskByIdQuery` → `TaskDto?` | **Dapper** `SELECT … FROM tasks WHERE id = @id AND owner_id = @ownerId` | `null` → `TaskNotFoundException` |
| List | Query `ListTasksQuery` → `PagedResult<TaskDto>` | **Dapper** count + page, `LIMIT/OFFSET` in SQL (decision 5) | Status filter optional |
| Update | Command `UpdateTaskCommand` → `TaskDto` | **EF Core** load tracked entity by `id AND owner_id`, `TaskItem.Update`, `SaveChanges` | Needs the stored due date for the "changed" rule (decision 3) |
| Delete | Command `DeleteTaskCommand` | **EF Core** `ExecuteDeleteAsync` on `id AND owner_id` | 0 rows → `TaskNotFoundException` |

The update handler maps the saved entity to `TaskDto` directly instead of re-reading through Dapper; the create handler does the same. Reads that are not the result of a write go through Dapper.

### 2. Owner scoping

- Endpoints read the user id with `principal.GetUserId()` (parses `sub`; a missing or malformed claim throws, which cannot happen for tokens we issue and results in 500 rather than silent access).
- Body DTOs (`CreateTaskRequest`, `UpdateTaskRequest`) have no owner field. The endpoint builds the command with `OwnerId` from the token, so an `ownerId` in JSON is simply ignored, as the spec requires. MediatR commands are never bound directly from the body.
- Every `ITaskRepository` and `ITaskReader` method takes `ownerId` as a required parameter and includes it in the `WHERE` clause. There is no method that loads a task by id alone.
- "Not found" and "not yours" are the same code path (the query returns nothing), so their responses are identical by construction. `TaskNotFoundExceptionHandler` writes a fixed 404 ProblemDetails (`title: "Task not found"`) with no id in it.
- Route `/{id:guid}`: a non-GUID id does not match the route and gets the existing 404 ProblemDetails.
- Considered: 403 for other users' tasks. Rejected because it reveals that the id exists.

### 3. Due-date rule

- `DueDatePolicy.IsAcceptable(DateOnly dueDate, DateOnly todayUtc) => dueDate >= todayUtc.AddDays(-1)`, with `todayUtc` from `TimeProvider.GetUtcNow()`. It is one pure function, unit-tested at the boundaries.
- **Create:** `CreateTaskCommandValidator` gets `TimeProvider` injected and applies the policy as a normal FluentValidation rule on `DueDate`, so the failure is a regular 400 with an `errors.dueDate` entry.
- **Update:** the validator checks only shape (required, valid). The handler loads the entity, and only if `command.DueDate != entity.DueDate` applies the policy; a failure throws a FluentValidation `ValidationException` for `DueDate`, which the existing handler turns into the same 400 shape. Nothing is saved.
- Considered: putting the check in the domain entity. Rejected: "today" is an application concern (clock and leeway), and the entity would need a clock parameter just for this.
- Considered: the client sending its time zone or local date. Rejected: extra API surface and trust in client input; the one-day leeway covers every UTC offset west of UTC, and offsets east of UTC only make "local today" later, never earlier.

### 4. Database: `tasks` table and the `AddTasks` migration

```
tasks
  id           uuid          PK pk_tasks                 (Guid v7, generated in Domain)
  owner_id     uuid          NOT NULL  FK fk_tasks_users_owner_id -> users(id) ON DELETE CASCADE
  title        varchar(200)  NOT NULL
  description  varchar(2000) NULL
  status       varchar(20)   NOT NULL  CHECK ck_tasks_status IN ('Todo','InProgress','Done')
  due_date     date          NOT NULL
  created_at   timestamptz   NOT NULL
  updated_at   timestamptz   NOT NULL
  INDEX ix_tasks_owner_id_due_date_created_at (owner_id, due_date, created_at, id)
```

- Mapped by `TaskItemConfiguration`; the status uses `HasConversion<string>()` so EF and Dapper agree on the stored text, and a readable value appears in SQL. Considered: integer enum storage. Rejected: unreadable in queries, and Dapper and EF would have to agree on numbering.
- The index serves the owner-scoped list in its sort order; the trailing `id` makes ordering deterministic for paging and covers the count. The status filter is applied on top of the owner range. A per-user task list is small enough that a separate status index is not justified now.
- Generated with `dotnet ef migrations add AddTasks`; it depends only on `AddUsers`. Rollback is `dotnet ef database update AddUsers`, which drops the table and its data.

### 5. List query and pagination

- Endpoint binds `page` and `pageSize` as `int?` and `status` as `string?`; `ListTasksQueryValidator` checks `page >= 1`, `1 <= pageSize <= 100` and that `status` is a valid `TaskItemStatus` name (case-sensitive, matching the JSON representation). Binding `status` as a string rather than the enum gives an `errors.status` entry instead of a generic binding 400.
- One Dapper round trip with `QueryMultipleAsync`:

  ```sql
  SELECT count(*) FROM tasks WHERE owner_id = @ownerId AND (@status IS NULL OR status = @status);
  SELECT id, title, description, status, due_date, created_at, updated_at
  FROM tasks
  WHERE owner_id = @ownerId AND (@status IS NULL OR status = @status)
  ORDER BY due_date, created_at, id
  LIMIT @pageSize OFFSET @offset;
  ```

  Considered: `count(*) OVER()` in the page query. Rejected: a page beyond the end returns no rows, so it would lose `totalCount`, which the spec requires.
- Offset paging is fine at personal-list sizes. Keyset paging is unnecessary and would complicate the "go to page N" UI.

### 6. API surface details

- `TaskEndpoints.MapTaskEndpoints()` adds group `/api/tasks` with `.RequireAuthorization()` (explicit, even though the fallback policy would also apply) and a `RequestSizeLimitAttribute` of 16 KB, well above the largest valid body (2000-character description).
- JSON: `JsonStringEnumConverter` added to `ConfigureHttpJsonOptions`, so statuses are strings in and out; an unknown status string in a body fails deserialization and returns the existing malformed-body 400 ProblemDetails. `DateOnly` serializes as `YYYY-MM-DD` natively.
- `POST` returns `Results.Created($"/api/tasks/{id}", dto)`; `PUT` returns 200 with the DTO; `DELETE` returns `Results.NoContent()`.
- New exception handlers are registered before `GlobalExceptionHandler`, alongside the existing ones.

### 7. Dapper and `DateOnly`

Npgsql reads `date` as `DateOnly`. To avoid depending on Dapper's built-in handling, a small `DateOnlyTypeHandler` is registered once in Infrastructure, and the integration tests read a task back through `TaskReader` to prove the round trip. Row mapping uses a private row record with explicit column aliases, as `UserCredentialsReader` does.

### 8. Frontend structure

Angular Material is already the project's UI library (chosen in `add-user-auth`); this change adds the datepicker, table, paginator, select, button-toggle, dialog and snack-bar modules. No new packages.

```
features/tasks/
  task.model.ts            Task, TaskStatus, TaskInput, PagedResult<T>; status labels
  tasks-api.ts             list(params), get(id), create(input), update(id, input), remove(id)
  task-date.ts             toIsoDate(Date) / fromIsoDate(string) using LOCAL date parts; localToday()
  task-list.component.ts   routed  /tasks
  task-edit.component.ts   routed  /tasks/new  and  /tasks/:id   (hosts the form)
  task-form.component.ts   presentational form: inputs task?, serverErrors; output save/cancel
  confirm-delete.dialog.ts dialog naming the task
```

- **Routing:** `tasks`, `tasks/new`, `tasks/:id` added as lazy `loadComponent` children of the existing guarded `''` route, so the guard and return-url behavior apply without changes. `tasks/new` is declared before `tasks/:id`.
- **Toolbar:** a "Tasks" `routerLink` shown only when authenticated, in both the inline actions and the compact menu.
- **List state (signals):** `queryParams = toSignal(route.queryParamMap)` → `computed` `{ page, pageSize, status }` with defaults and clamping. A `httpResource` (or `resource` over `TasksApi.list`) is keyed on that computed, so changing the URL refetches. The paginator and status `mat-button-toggle-group` only call `router.navigate([], { queryParams, queryParamsHandling: 'merge' })`; changing the filter or page size resets `page` to 1. `isLoading`, `items`, `totalCount` are `computed` from the resource. After a delete, the component reloads the resource; if `items` would be empty and `page > 1`, it navigates to `page - 1`.
- **Overdue:** `computed` per row: `status !== 'Done' && dueDate < localToday()`.
- **Edit page:** reads `:id` with `input()` via `withComponentInputBinding` (already configured, or added). For an existing task, loads it with `SKIP_GLOBAL_ERROR`; a 404 sets a `notFound` signal and shows the "Task not found" card; any other error is pushed to `ErrorStore` manually, so it still appears in the shared display. Save calls create or update; a 400 passes `fieldErrors` to the form as a `serverErrors` input (validation errors already bypass the shared display); success navigates to `/tasks` and opens a `MatSnackBar` confirmation.
- **Form:** reactive form with `Validators.required`, `maxLength(200)` plus a whitespace-only check for title, `maxLength(2000)` for description, status `mat-select` defaulting to `Todo`, and `mat-datepicker` with `[min]="localToday()"`. In edit mode the stored due date is accepted even if earlier than `min` (the `min` validator on the control is only applied when the value changes from the loaded one), mirroring the backend rule.
- **Dates:** `provideNativeDateAdapter()` in `app.config.ts`. Dates are converted to and from `YYYY-MM-DD` with local year/month/day, never `toISOString()`, which would shift the day for users east or west of UTC.
- **Responsive:** `BreakpointObserver` → `isCompact` signal (≤600px, same breakpoint as the toolbar). Wide: `mat-table` with title, status chip, due date and row actions (edit, delete). Compact: `@for` of `mat-card`s with the same data and actions; the filter toggle wraps and the paginator uses its compact layout. The form is a single column at full width on compact screens and a centered, width-constrained card on wide ones, like the auth views.

## Risks / Trade-offs

- [Last write wins on concurrent updates] → Accepted for a single-owner list; documented as out of scope. A `row_version` column and `If-Match` can be added later without changing the URL design.
- [One-day leeway lets an API client in UTC create a task due "yesterday"] → Accepted: the UI never offers that date, and the rule exists to prevent mistakes, not as a security boundary.
- [Native date adapter and off-by-one date bugs across time zones] → All conversions go through `task-date.ts`, unit-tested with a non-UTC process time zone (`TZ` set in the test command).
- [EF enum-to-string conversion and Dapper reading different text] → An integration test writes via `TaskRepository` and reads via `TaskReader`, and the check constraint rejects any value outside the three names.
- [Offset paging shifts items when tasks are added or deleted between page loads] → Acceptable for a personal list; the list reloads after the user's own deletions.
- [`httpResource` API surface still evolving in Angular] → The resource is wrapped in the list component only; falling back to `resource` with `TasksApi.list` is a local change.

## Migration Plan

1. Apply `AddTasks` with `dotnet ef database update` (documented in the README); it only adds a table, so existing data is untouched and the old API keeps working until the new one is deployed.
2. Deploy backend, then frontend. The frontend depends on the new endpoints; the backend does not depend on the frontend.
3. Rollback: redeploy the previous frontend and backend, then `dotnet ef database update AddUsers` to drop `tasks` (this deletes all tasks).
