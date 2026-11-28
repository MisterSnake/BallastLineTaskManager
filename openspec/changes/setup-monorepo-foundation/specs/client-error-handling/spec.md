# Spec Delta

## Purpose

Makes the frontend turn every failed backend call into one consistent error model and show it the same way, whether or not the server answered with ProblemDetails.

## ADDED Requirements

### Requirement: ProblemDetails responses are parsed into a common error model
When a backend call fails with a ProblemDetails body, the frontend SHALL convert it into a common error model with the status, title, optional detail, optional trace identifier and optional field errors.

#### Scenario: Server error with ProblemDetails
- **WHEN** a backend call returns 500 with a ProblemDetails body
- **THEN** the resulting error model has status 500 and the body's `title`
- **AND** it includes the body's `traceId` when present

#### Scenario: Validation error with field errors
- **WHEN** a backend call returns 400 with a ProblemDetails body containing `errors`
- **THEN** the resulting error model contains the field errors, keyed by field name, with all their messages

### Requirement: Non-ProblemDetails failures are normalized
When a backend call fails without a ProblemDetails body (network failure, timeout, or a non-JSON or unrecognized body), the frontend SHALL still produce the common error model, with a generic, user-friendly title.

#### Scenario: Network failure
- **WHEN** a backend call fails because the server cannot be reached
- **THEN** the resulting error model has a status indicating no response, and a title saying the server is unreachable

#### Scenario: Unrecognized error body
- **WHEN** a backend call returns an error status with a body that is not ProblemDetails
- **THEN** the resulting error model has the HTTP status and a generic title

### Requirement: Errors are displayed consistently
The application SHALL show non-validation errors in one shared place in the app shell, with the title, the detail when present and the trace identifier when present. The user SHALL be able to dismiss it.

#### Scenario: Error shown to the user
- **WHEN** a backend call fails with a non-validation error
- **THEN** the shared error display shows the error's title
- **AND** it shows the trace identifier when one is available

#### Scenario: User dismisses the error
- **WHEN** the user dismisses the displayed error
- **THEN** the error is no longer shown

### Requirement: Validation errors are available to the calling view
Field errors from a 400 validation response SHALL be passed back to the code that made the call, so a form can show messages next to the matching fields. They SHALL NOT be shown only as a generic global message.

#### Scenario: Validation errors reach the caller
- **WHEN** a backend call returns 400 with field errors
- **THEN** the caller receives the error model with the field errors

### Requirement: Home view shows backend health
The home view SHALL call the backend health endpoint on load and show whether the backend and database are healthy. It SHALL show a loading state while waiting and work on both mobile and desktop screen widths.

#### Scenario: Backend healthy
- **WHEN** the home view loads and the health endpoint reports `Healthy`
- **THEN** the view shows that the backend and database are available

#### Scenario: Backend unhealthy
- **WHEN** the home view loads and the health endpoint responds with 503
- **THEN** the view shows that the database is unavailable

#### Scenario: Backend unreachable
- **WHEN** the home view loads and the backend cannot be reached
- **THEN** the view shows that the backend is unreachable

#### Scenario: Loading state
- **WHEN** the home view is waiting for the health response
- **THEN** a loading indicator is shown
