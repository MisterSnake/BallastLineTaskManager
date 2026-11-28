# service-health Specification

## Purpose

Lets developers, operators and the frontend check whether the API is running and whether it can reach its database.

## Requirements

### Requirement: Health endpoint reports overall status
The API SHALL expose `GET /health`, which needs no authentication and returns a JSON body with an overall `status` (`Healthy` or `Unhealthy`) and one entry per checked dependency, each with its own `status`.

#### Scenario: All dependencies available
- **WHEN** a client sends `GET /health` and the database is reachable
- **THEN** the response status is 200
- **AND** the body's `status` is `Healthy`
- **AND** the body contains a `database` entry whose `status` is `Healthy`

#### Scenario: No authentication required
- **WHEN** a client sends `GET /health` without any credentials
- **THEN** the request is not rejected with 401 or 403

### Requirement: Health endpoint reports database failure
When the database cannot be reached, the health endpoint SHALL report `Unhealthy` with HTTP 503 and SHALL NOT expose connection strings, credentials, hostnames or stack traces.

#### Scenario: Database unavailable
- **WHEN** a client sends `GET /health` and the database cannot be reached
- **THEN** the response status is 503
- **AND** the body's `status` is `Unhealthy`
- **AND** the `database` entry's `status` is `Unhealthy`

#### Scenario: No sensitive details leaked
- **WHEN** the health endpoint reports the database as `Unhealthy`
- **THEN** the body contains no connection string, password, host name or exception stack trace
