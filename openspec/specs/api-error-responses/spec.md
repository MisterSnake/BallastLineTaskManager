# api-error-responses Specification

## Purpose

Defines one error contract for the whole API: every error response is an RFC 9457 ProblemDetails document, so clients can handle failures the same way everywhere.

## Requirements

### Requirement: Error responses use ProblemDetails
Every API response with a 4xx or 5xx status SHALL have content type `application/problem+json` and a body with at least `type`, `title` and `status`, where `status` matches the HTTP status code. The only exception is the 503 health report that `GET /health` returns when a dependency is unavailable: it is a status report whose format is defined by the `service-health` capability.

#### Scenario: Error response shape
- **WHEN** any API request results in a 4xx or 5xx response, other than the `GET /health` unhealthy report
- **THEN** the `Content-Type` header is `application/problem+json`
- **AND** the body contains `type`, `title` and `status`
- **AND** the body's `status` equals the HTTP status code

### Requirement: Error responses carry a trace identifier
Every ProblemDetails response SHALL include a `traceId` extension member so a client-reported error can be matched to server logs.

#### Scenario: Trace identifier present
- **WHEN** the API returns any ProblemDetails response
- **THEN** the body contains a non-empty `traceId`

### Requirement: Validation failures return 400 with field errors
When a request fails input validation, the API SHALL respond with 400 and a ProblemDetails body that has an `errors` member mapping each invalid field name to a list of messages.

#### Scenario: Single invalid field
- **WHEN** a request has one field that fails a validation rule
- **THEN** the response status is 400
- **AND** the body's `errors` contains that field name with at least one message

#### Scenario: Several invalid fields
- **WHEN** a request has several fields that fail validation
- **THEN** the response status is 400
- **AND** the body's `errors` contains an entry for every invalid field

#### Scenario: Request is not processed
- **WHEN** a request fails validation
- **THEN** the requested operation is not carried out and no data is changed

### Requirement: Malformed request bodies return 400
When a request body cannot be parsed, for example because the JSON is invalid, the API SHALL respond with 400 and a ProblemDetails body.

#### Scenario: Invalid JSON body
- **WHEN** a client sends a request whose body is not valid JSON to an endpoint that expects JSON
- **THEN** the response status is 400
- **AND** the body is a ProblemDetails document

### Requirement: Unknown routes return 404
A request to a route that does not exist SHALL get a 404 ProblemDetails response.

#### Scenario: Unknown route
- **WHEN** a client sends a request to a path that matches no endpoint
- **THEN** the response status is 404
- **AND** the body is a ProblemDetails document

### Requirement: Unhandled exceptions return 500 without internal details
Any exception that is not otherwise handled SHALL be caught globally and returned as a 500 ProblemDetails response. The response SHALL NOT include exception messages, stack traces or other internal details outside the Development environment.

#### Scenario: Unexpected server error
- **WHEN** processing a request throws an exception that no specific handler covers
- **THEN** the response status is 500
- **AND** the body is a ProblemDetails document with a generic `title`

#### Scenario: Internal details hidden outside Development
- **WHEN** an unhandled exception occurs and the API is not running in the Development environment
- **THEN** the body contains no exception message, exception type name or stack trace

#### Scenario: Error is logged
- **WHEN** an unhandled exception occurs
- **THEN** the exception is logged on the server with the same trace identifier returned to the client
