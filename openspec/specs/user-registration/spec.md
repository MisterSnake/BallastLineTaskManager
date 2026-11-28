# user-registration Specification

## Purpose

Lets anyone create an account with an email, a display name and a password, storing credentials safely and without revealing which email addresses are already registered.

## Requirements

### Requirement: Public registration endpoint
The API SHALL expose `POST /api/auth/register`, which needs no authentication and accepts a JSON body with `email`, `displayName` and `password`. It does not return a list, so no pagination applies.

#### Scenario: Valid registration for a new email
- **WHEN** an anonymous client sends `POST /api/auth/register` with a valid email that is not registered, a valid display name and a valid password
- **THEN** the response status is 202
- **AND** an account is created for that email
- **AND** the new account can log in with that email and password

#### Scenario: No authentication required
- **WHEN** a client sends `POST /api/auth/register` without any credentials
- **THEN** the request is not rejected with 401 or 403

### Requirement: Registration does not reveal existing accounts
For a request that passes validation, the response status, headers and body SHALL be identical whether or not the email is already registered. The server SHALL perform equivalent password-hashing work in both cases, so response time does not reveal the difference.

#### Scenario: Email already registered
- **WHEN** a client registers with a valid request whose email is already registered
- **THEN** the response status is 202
- **AND** the response body is identical to the one returned for a new email
- **AND** the existing account is not changed
- **AND** no second account is created

#### Scenario: Email registered with different letter case or surrounding spaces
- **WHEN** an account exists for `ana@example.com` and a client registers with ` Ana@Example.COM `
- **THEN** the response status is 202
- **AND** no second account is created

#### Scenario: Concurrent registrations for the same email
- **WHEN** two valid registration requests for the same new email are processed at the same time
- **THEN** both responses have status 202
- **AND** exactly one account exists for that email

### Requirement: Email is validated and normalized
The email SHALL be required, at most 254 characters after trimming, and a valid email address. It SHALL be trimmed and lowercased before the uniqueness check and before it is stored as the account's normalized email.

#### Scenario: Missing email
- **WHEN** a client registers without an email, or with an email that is empty or only whitespace
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `email`

#### Scenario: Invalid email format
- **WHEN** a client registers with `not-an-email`
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `email`

#### Scenario: Email too long
- **WHEN** a client registers with an email longer than 254 characters
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `email`

#### Scenario: Email is normalized
- **WHEN** a client registers with ` Ana@Example.COM ` and later logs in with `ana@example.com`
- **THEN** the login succeeds

### Requirement: Display name is validated
The display name SHALL be required and SHALL be between 1 and 100 characters after trimming. It is stored trimmed. Display names do not need to be unique.

#### Scenario: Missing display name
- **WHEN** a client registers with a display name that is missing, empty or only whitespace
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `displayName`

#### Scenario: Display name too long
- **WHEN** a client registers with a display name longer than 100 characters
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `displayName`

#### Scenario: Duplicate display name allowed
- **WHEN** an account exists with display name `Ana` and a client registers a different email with display name `Ana`
- **THEN** the response status is 202
- **AND** a new account is created

### Requirement: Password policy
The password SHALL be required and between 8 and 128 characters. No character-composition rules SHALL be imposed. The password SHALL NOT be trimmed or otherwise altered.

#### Scenario: Password too short
- **WHEN** a client registers with a 7-character password
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `password`

#### Scenario: Minimum length accepted
- **WHEN** a client registers with an 8-character password made only of lowercase letters
- **THEN** the password is accepted

#### Scenario: Password too long
- **WHEN** a client registers with a password longer than 128 characters
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains an entry for `password`
- **AND** the password is not hashed

#### Scenario: Several invalid fields
- **WHEN** a client registers with an invalid email, an empty display name and a short password
- **THEN** the response status is 400
- **AND** the ProblemDetails `errors` member contains entries for `email`, `displayName` and `password`
- **AND** no account is created

### Requirement: Oversized request bodies are rejected
The registration endpoint SHALL reject request bodies larger than a fixed limit of a few kilobytes before processing them.

#### Scenario: Oversized body
- **WHEN** a client sends a registration body larger than the configured limit
- **THEN** the request is rejected with a 4xx ProblemDetails response
- **AND** no password is hashed and no account is created

### Requirement: Passwords are stored only as salted, peppered Argon2id hashes
The system SHALL store passwords only as Argon2id hashes, each computed with a cryptographically random salt unique to that password and a server-side secret pepper that is not stored in the database. Plaintext or reversibly encrypted passwords SHALL never be stored or logged.

#### Scenario: No plaintext stored
- **WHEN** an account is created with a password
- **THEN** the stored credential does not contain the password, and identifies the Argon2id algorithm and its parameters

#### Scenario: Unique salt per password
- **WHEN** two accounts are created with the same password
- **THEN** their stored password hashes are different

#### Scenario: Pepper required
- **WHEN** the API starts outside the Development environment without a pepper configured
- **THEN** startup fails with a clear configuration error

#### Scenario: Password never logged
- **WHEN** any registration or login request is processed
- **THEN** the password does not appear in application logs
