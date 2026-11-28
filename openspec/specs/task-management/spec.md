# task-management Specification

## Purpose

Lets an authenticated user keep a personal list of tasks through the API: creating, reading, listing, updating and deleting tasks that only they can see.

## Requirements

### Requirement: Task endpoints require authentication
Every endpoint under `/api/tasks` SHALL require a valid access token. A request without one, or with an expired or invalid one, SHALL get a 401 ProblemDetails response and SHALL NOT read or change any task.

#### Scenario: No token
- **WHEN** a client calls any `/api/tasks` endpoint without an `Authorization` header
- **THEN** the API responds with 401 and a ProblemDetails body

#### Scenario: Expired token
- **WHEN** a client calls `GET /api/tasks` with an expired access token
- **THEN** the API responds with 401 and a ProblemDetails body

#### Scenario: Token for an account that no longer exists
- **WHEN** a client calls `POST /api/tasks` with a valid token whose user account no longer exists
- **THEN** the API responds with 401 and a ProblemDetails body
- **AND** no task is created

### Requirement: Tasks are private to their owner
Each task SHALL belong to exactly one user: the user identified by the access token that created it. The owner SHALL NOT be settable or changeable through any request. A task owned by another user SHALL be indistinguishable from a task that does not exist: every operation on it SHALL respond with 404 ProblemDetails and SHALL NOT change it.

#### Scenario: Owner comes from the token
- **WHEN** a user creates a task with a request body that includes an owner or user id field
- **THEN** the task is owned by the user identified by the token
- **AND** the extra field is ignored

#### Scenario: Reading another user's task
- **WHEN** user A requests `GET /api/tasks/{id}` for a task owned by user B
- **THEN** the API responds with 404 and a ProblemDetails body
- **AND** the body is identical, apart from `traceId`, to the response for an id that does not exist

#### Scenario: Updating another user's task
- **WHEN** user A sends `PUT /api/tasks/{id}` for a task owned by user B
- **THEN** the API responds with 404 and a ProblemDetails body
- **AND** user B's task is unchanged

#### Scenario: Deleting another user's task
- **WHEN** user A sends `DELETE /api/tasks/{id}` for a task owned by user B
- **THEN** the API responds with 404 and a ProblemDetails body
- **AND** user B's task still exists

#### Scenario: Listing shows only own tasks
- **WHEN** user A requests `GET /api/tasks` and both users have tasks
- **THEN** only user A's tasks are returned and counted

### Requirement: Task representation
The API SHALL represent a task as JSON with `id`, `title`, `description`, `status`, `dueDate`, `createdAt` and `updatedAt`. `status` SHALL be one of the strings `Todo`, `InProgress` or `Done`. `dueDate` SHALL be a calendar date in `YYYY-MM-DD` format. `description` SHALL be `null` when the task has none. `createdAt` and `updatedAt` SHALL be set by the server and SHALL NOT be settable by clients.

#### Scenario: Task returned by the API
- **WHEN** a client reads a task that has no description
- **THEN** the body contains `id`, `title`, `status`, `dueDate` as `YYYY-MM-DD`, `createdAt` and `updatedAt`
- **AND** `description` is `null`

### Requirement: Task input validation
Create and update requests SHALL be validated: `title` is required and SHALL be 1 to 200 characters after trimming; `description` is optional and SHALL be at most 2000 characters, with a blank value stored as no description; `status` SHALL be `Todo`, `InProgress` or `Done`; `dueDate` is required and SHALL be a valid date. Invalid input SHALL get 400 ProblemDetails with an `errors` entry per invalid field, and SHALL change nothing.

#### Scenario: Missing title and due date
- **WHEN** a client creates a task with an empty title and no due date
- **THEN** the API responds with 400 and a ProblemDetails body
- **AND** `errors` contains entries for `title` and `dueDate`
- **AND** no task is created

#### Scenario: Whitespace-only title
- **WHEN** a client creates a task whose title is only spaces
- **THEN** the API responds with 400 and `errors` contains an entry for `title`

#### Scenario: Title and description too long
- **WHEN** a client creates a task with a 201-character title and a 2001-character description
- **THEN** the API responds with 400 and `errors` contains entries for `title` and `description`

#### Scenario: Unknown status
- **WHEN** a client creates or updates a task with status `Archived`
- **THEN** the API responds with 400 and a ProblemDetails body
- **AND** nothing is changed

#### Scenario: Malformed due date
- **WHEN** a client sends a due date that is not a valid `YYYY-MM-DD` date, such as `2026-02-30`
- **THEN** the API responds with 400 and a ProblemDetails body

#### Scenario: Values are trimmed
- **WHEN** a client creates a task with title `"  Buy milk  "` and description `"   "`
- **THEN** the task is stored with title `Buy milk` and no description

### Requirement: Due date cannot be in the past
A due date SHALL be accepted when it is today or later. Today SHALL be the current UTC date, with a tolerance of one day earlier so users west of UTC can choose their local today. An earlier date SHALL get 400 ProblemDetails with an `errors` entry for `dueDate`. The rule SHALL apply on create, and on update only when the due date differs from the stored one.

#### Scenario: Due date today
- **WHEN** a client creates a task due on the current UTC date
- **THEN** the task is created

#### Scenario: Due date in the past on create
- **WHEN** a client creates a task due two days before the current UTC date
- **THEN** the API responds with 400 and `errors` contains an entry for `dueDate`
- **AND** no task is created

#### Scenario: Local today west of UTC
- **WHEN** a client creates a task due one day before the current UTC date
- **THEN** the task is created

#### Scenario: Editing an overdue task without changing its date
- **WHEN** a client updates a task whose stored due date has passed, sending the same due date with a new status `Done`
- **THEN** the update succeeds and the status is `Done`

#### Scenario: Moving a due date into the past
- **WHEN** a client updates a task, changing its due date to two days before the current UTC date
- **THEN** the API responds with 400 and `errors` contains an entry for `dueDate`
- **AND** the task is unchanged

### Requirement: Create a task
`POST /api/tasks` SHALL create a task owned by the caller and respond with 201, the created task in the body, and a `Location` header pointing to `/api/tasks/{id}`. When `status` is omitted the task SHALL start as `Todo`. `createdAt` and `updatedAt` SHALL be set to the creation time.

#### Scenario: Task created
- **WHEN** a signed-in user posts a valid title, description and due date without a status
- **THEN** the API responds with 201 and a `Location` header for the new task
- **AND** the body contains the task with status `Todo` and equal `createdAt` and `updatedAt`
- **AND** a subsequent `GET` of the `Location` returns the same task

#### Scenario: Created with explicit status
- **WHEN** a signed-in user creates a task with status `InProgress`
- **THEN** the created task has status `InProgress`

### Requirement: Read a task
`GET /api/tasks/{id}` SHALL return the caller's task with 200. An id that does not exist, belongs to another user, or is not a valid identifier SHALL get 404 ProblemDetails.

#### Scenario: Own task
- **WHEN** a user requests one of their tasks by id
- **THEN** the API responds with 200 and the task

#### Scenario: Unknown id
- **WHEN** a user requests a task id that does not exist
- **THEN** the API responds with 404 and a ProblemDetails body

#### Scenario: Malformed id
- **WHEN** a user requests `GET /api/tasks/not-an-id`
- **THEN** the API responds with 404 and a ProblemDetails body

### Requirement: List tasks with pagination
`GET /api/tasks` SHALL return the caller's tasks one page at a time as `{ items, page, pageSize, totalCount }`, where `totalCount` counts all matching tasks. `page` SHALL default to 1 and `pageSize` to 20; `page` SHALL be at least 1 and `pageSize` between 1 and 100. Pagination SHALL be applied by the database. Items SHALL be ordered by due date ascending, then creation time ascending.

#### Scenario: First page with defaults
- **WHEN** a user with 25 tasks requests `GET /api/tasks`
- **THEN** the API responds with 200, 20 items, `page` 1, `pageSize` 20 and `totalCount` 25

#### Scenario: Last partial page
- **WHEN** a user with 25 tasks requests `GET /api/tasks?page=2&pageSize=20`
- **THEN** the response contains the remaining 5 items and `totalCount` 25

#### Scenario: Page beyond the end
- **WHEN** a user with 25 tasks requests `GET /api/tasks?page=5&pageSize=20`
- **THEN** the API responds with 200, an empty `items` list and `totalCount` 25

#### Scenario: No tasks
- **WHEN** a user with no tasks requests `GET /api/tasks`
- **THEN** the API responds with 200, an empty `items` list and `totalCount` 0

#### Scenario: Ordering
- **WHEN** a user has tasks due on different dates, and two tasks due on the same date
- **THEN** items are ordered by due date ascending
- **AND** tasks with the same due date are ordered by creation time ascending

#### Scenario: Invalid pagination parameters
- **WHEN** a user requests `GET /api/tasks?page=0&pageSize=101`
- **THEN** the API responds with 400 and `errors` contains entries for `page` and `pageSize`

### Requirement: Filter tasks by status
`GET /api/tasks` SHALL accept an optional `status` query parameter. When present, only the caller's tasks with that status SHALL be returned, and `totalCount` SHALL count only those tasks. An unknown status value SHALL get 400 ProblemDetails with an `errors` entry for `status`.

#### Scenario: Filter by status
- **WHEN** a user with 3 `Todo` and 2 `Done` tasks requests `GET /api/tasks?status=Done`
- **THEN** the response contains the 2 `Done` tasks and `totalCount` 2

#### Scenario: Unknown status filter
- **WHEN** a user requests `GET /api/tasks?status=Archived`
- **THEN** the API responds with 400 and `errors` contains an entry for `status`

### Requirement: Update a task
`PUT /api/tasks/{id}` SHALL replace the caller's task's title, description, status and due date with the values in the request, all subject to input validation, and respond with 200 and the updated task. `updatedAt` SHALL be set to the update time; `id`, owner and `createdAt` SHALL NOT change. Concurrent updates SHALL be resolved by last write wins.

#### Scenario: Task updated
- **WHEN** a user sends a valid `PUT` for one of their tasks with a new title and status `InProgress`
- **THEN** the API responds with 200 and the task with the new values
- **AND** `updatedAt` is later than `createdAt` and `createdAt` is unchanged

#### Scenario: Omitted description clears it
- **WHEN** a user sends a `PUT` without a description for a task that had one
- **THEN** the updated task has no description

#### Scenario: Unknown task
- **WHEN** a user sends a valid `PUT` for a task id that does not exist
- **THEN** the API responds with 404 and a ProblemDetails body

#### Scenario: Invalid update
- **WHEN** a user sends a `PUT` with an empty title
- **THEN** the API responds with 400 and `errors` contains an entry for `title`
- **AND** the task is unchanged

### Requirement: Delete a task
`DELETE /api/tasks/{id}` SHALL permanently delete the caller's task and respond with 204 and no body. Afterwards the task SHALL no longer be readable or listed. Deleting a task that does not exist or belongs to another user SHALL get 404 ProblemDetails.

#### Scenario: Task deleted
- **WHEN** a user deletes one of their tasks
- **THEN** the API responds with 204
- **AND** `GET /api/tasks/{id}` for that task responds with 404
- **AND** the task no longer appears in `GET /api/tasks`

#### Scenario: Deleting twice
- **WHEN** a user deletes a task that was already deleted
- **THEN** the API responds with 404 and a ProblemDetails body

### Requirement: Deleting a user deletes their tasks
When a user account is removed from the database, all tasks owned by that user SHALL be removed with it.

#### Scenario: Account removed
- **WHEN** a user account with tasks is deleted from the database
- **THEN** none of that user's tasks remain
