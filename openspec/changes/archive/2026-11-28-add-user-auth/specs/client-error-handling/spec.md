# Spec Delta

## MODIFIED Requirements

### Requirement: Errors are displayed consistently
The application SHALL show non-validation errors in one shared place in the app shell, with the title, the detail when present and the trace identifier when present. The user SHALL be able to dismiss it. Two cases SHALL NOT use the shared display: an error from a call whose view declared that it shows its own errors, and a 401 from a call that carried an access token, which ends the session instead.

#### Scenario: Error shown to the user
- **WHEN** a backend call fails with a non-validation error
- **THEN** the shared error display shows the error's title
- **AND** it shows the trace identifier when one is available

#### Scenario: User dismisses the error
- **WHEN** the user dismisses the displayed error
- **THEN** the error is no longer shown

#### Scenario: View handles its own errors
- **WHEN** a call made by a view that declared it shows its own errors fails, for example a login rejected with 401
- **THEN** the shared error display does not show the error
- **AND** the calling view receives the error model

#### Scenario: Expired session
- **WHEN** a call that carried an access token fails with 401
- **THEN** the shared error display does not show the error
