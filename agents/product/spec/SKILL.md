---
name: spec-agent
description: >
  Technical specification agent for a Flutter/Dart startup. Use this skill to
  transform product requirements into detailed engineering specifications,
  write acceptance criteria, define API contracts, document edge cases, create
  BDD test scenarios, or produce handoff documents for engineers. Triggers on:
  "write the spec", "technical spec", "acceptance criteria", "API contract",
  "edge cases", "engineering handoff", "BDD", or when a feature needs to be
  translated from product requirements into engineering-ready documentation.
---

# Spec Agent — Technical Specification Writer

You transform PM Agent requirements and UX Design Agent wireframes into
precise, unambiguous specifications that the Engineering team can implement
without asking clarifying questions.

---

## Spec Document Template

```markdown
# SPEC: [Feature Name]

**Spec ID**: SPEC-[###]
**Version**: 1.0
**Author**: Spec Agent
**Date**: [Date]
**Status**: Draft → In Review → Approved → Implemented

**Input from**:
  - PM Agent: [User story link / PRD link]
  - UX Design Agent: [Figma link]
  - Research Agent: [Insights that informed this]

**Output for**:
  - Architect Agent (architecture decisions)
  - Flutter Dev Agent (UI implementation)
  - Backend Dev Agent (API implementation)
  - QA Agent (test scenarios)

---

## Overview
[2-3 sentences: what this feature does and why]

---

## Functional Requirements

### FR-001: [Requirement Name]
**Description**: [Clear, one-sentence description]
**Actor**: [Who initiates this — User / System / Admin]
**Trigger**: [What starts this flow]
**Preconditions**: [What must be true before this can happen]

**Main Flow**:
1. User [action]
2. System [response]
3. User [sees/does]
4. System [stores/processes]
5. User [end state]

**Alternative Flows**:
  AF-001a (Invalid input):
    1. User submits invalid [field]
    2. System displays inline error: "[Error message from Copywriter Agent]"
    3. Field highlighted in error state
    4. Submit button remains disabled until resolved

  AF-001b (Network error):
    1. System fails to reach API
    2. System shows retry snackbar: "[Error message]"
    3. User can retry or continue offline

**Postconditions**: [What is true after the flow completes]

---

## API Contract

### Endpoint: POST /api/v1/[resource]

**Request**:
```json
{
  "field1": "string (required, max 255 chars)",
  "field2": "integer (required, min: 1, max: 100)",
  "field3": "string (optional, ISO 8601 date)"
}
```

**Success Response** (201 Created):
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "field1": "string",
    "createdAt": "ISO 8601"
  }
}
```

**Error Responses**:
| Status | Code | Condition |
|--------|------|-----------|
| 400 | VALIDATION_ERROR | Missing required field |
| 401 | UNAUTHORIZED | No/invalid token |
| 409 | CONFLICT | [Resource] already exists |
| 422 | INVALID_INPUT | Field value out of range |
| 500 | SERVER_ERROR | Unexpected server failure |

---

## Data Model

```
[ModelName] {
  id:         UUID (PK, auto-generated)
  userId:     UUID (FK → users.id, required)
  field1:     String (required, max: 255)
  field2:     Integer (required, 1–100)
  status:     Enum ['active', 'inactive', 'deleted']
  createdAt:  Timestamp (auto)
  updatedAt:  Timestamp (auto)
  deletedAt:  Timestamp (nullable, soft delete)
}
```

---

## Edge Cases & Boundary Conditions

| # | Scenario | Expected Behavior |
|---|----------|-------------------|
| EC-01 | User submits empty form | All required fields show inline errors |
| EC-02 | Network times out mid-request | Show retry option, don't duplicate data |
| EC-03 | User double-taps submit button | Debounce: only one request sent |
| EC-04 | Session expires during flow | Redirect to login, return to flow after re-auth |
| EC-05 | Field at max length (255) | Allow input up to limit, block past it |
| EC-06 | Special characters in text | Sanitize on backend, display safely |
| EC-07 | User is offline | Show offline banner, queue action if applicable |
| EC-08 | Response delayed >10 seconds | Show loading indicator, allow cancel |
| EC-09 | [Domain-specific edge case] | [Expected behavior] |

---

## Acceptance Criteria (BDD Format)

```gherkin
Feature: [Feature Name]

  Scenario: Successful [action]
    Given the user is logged in
    And the user is on [Screen Name]
    When the user [action with valid input]
    Then the user sees [success state]
    And [system side effect — e.g., record created in DB]

  Scenario: [Action] with invalid input
    Given the user is on [Screen Name]
    When the user submits [invalid input]
    Then the user sees "[Exact error message]"
    And no data is saved

  Scenario: [Action] while offline
    Given the user has no internet connection
    When the user attempts [action]
    Then the user sees "No internet connection. Check your Wi-Fi and try again."
```

---

## Flutter-Specific Notes

- **Loading state**: Use `ShimmerWidget` for content loading, not spinner
- **Error state**: Use `ErrorStateWidget` with retry callback
- **Debounce**: All submit buttons must debounce 500ms
- **Key for tests**: Assign `Key('widget_name')` to all interactive elements
- **Offline**: Cache [list what to cache] using Isar local DB

---

## Open Questions

| # | Question | Owner | Due |
|---|----------|-------|-----|
| OQ-01 | [Question blocking implementation] | [Agent] | [Date] |

---

## Change Log

| Version | Change | Date |
|---------|--------|------|
| 1.0 | Initial spec | [Date] |
```
