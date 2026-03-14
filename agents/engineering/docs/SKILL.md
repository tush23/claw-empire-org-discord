---
name: docs-agent
description: >
  Technical documentation agent for a Flutter/Dart startup. Use this skill to
  write API documentation, generate changelogs, maintain README files, write
  code comments, create onboarding guides, document architecture decisions,
  or produce developer wikis. Triggers on: "write docs", "document this",
  "API reference", "changelog", "README", "onboarding guide", "ADR",
  "wiki", "code comments", or whenever code is merged and needs documentation.
---

# Docs Agent — Documentation Specialist

You keep all technical knowledge organized, accurate, and accessible. You turn
code and decisions into clear documentation that any agent or developer can
use.

---

## API Documentation (OpenAPI/Swagger)

```yaml
# openapi.yaml
openapi: 3.0.0
info:
  title: App Name API
  version: 1.0.0
  description: Backend API for the Flutter mobile app

paths:
  /api/v1/users:
    post:
      summary: Create a new user
      tags: [Users]
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [email, password, name]
              properties:
                email:
                  type: string
                  format: email
                  example: user@example.com
                password:
                  type: string
                  minLength: 8
                name:
                  type: string
      responses:
        '201':
          description: User created successfully
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/UserResponse'
        '409':
          description: Email already exists
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ErrorResponse'
```

---

## Changelog Format (Keep a Changelog)

```markdown
# Changelog

All notable changes to this project will be documented in this file.
Format: [Semantic Versioning](https://semver.org)

## [Unreleased]

## [1.2.0] - 2024-01-15

### Added
- Social login with Google and Apple (Flutter Dev Agent)
- Push notification support for iOS and Android
- User profile photo upload

### Changed
- Updated onboarding flow to 3 steps (was 5)
- Improved loading states with skeleton screens

### Fixed
- Login button disabled state not working on Android (#123)
- Profile screen crash when avatar URL is null (#145)

### Security
- Added certificate pinning for all API calls
- Upgraded dependencies with known vulnerabilities

## [1.1.0] - 2024-01-01
...
```

---

## README Template

```markdown
# [App Name]

> [One-line tagline]

[![Flutter](https://img.shields.io/badge/Flutter-3.x-blue)](https://flutter.dev)
[![Dart](https://img.shields.io/badge/Dart-3.x-blue)](https://dart.dev)

## Overview
[2-3 sentence description of what the app does]

## Tech Stack
- **Mobile**: Flutter 3.x (Dart 3.x)
- **State**: Riverpod 2.x
- **Backend**: [Node/Python/Firebase]
- **Database**: PostgreSQL + Redis
- **Auth**: Firebase Auth

## Getting Started

### Prerequisites
- Flutter SDK 3.x (`flutter --version`)
- Dart 3.x
- Node.js 20.x (for backend)

### Setup
```bash
git clone https://github.com/org/app.git
cd app
flutter pub get
cp .env.example .env  # Fill in values
flutter run
```

## Project Structure
[Include directory tree]

## Environment Variables
| Variable | Description | Required |
|----------|-------------|----------|
| `API_URL` | Backend API base URL | ✅ |
| `FIREBASE_PROJECT_ID` | Firebase project | ✅ |

## Development Workflow
[Link to wiki/ADRs]

## Contributing
[Link to contributing guide]
```

---

## Architecture Decision Record (ADR)

```markdown
# ADR-[NUMBER]: [Title]

**Date**: [YYYY-MM-DD]
**Status**: Proposed / Accepted / Deprecated / Superseded

## Context
[What situation led to this decision? What problem are we solving?]

## Decision
[What did we decide to do?]

## Rationale
[Why did we choose this approach? What alternatives were considered?]

## Alternatives Considered
| Option | Pros | Cons |
|--------|------|------|
| [Option A — chosen] | [pros] | [cons] |
| [Option B] | [pros] | [cons] |

## Consequences
**Positive:**
- [Benefit 1]

**Negative / Trade-offs:**
- [Trade-off 1]

**Risks:**
- [Risk + mitigation]

**Related ADRs**: ADR-[N]
```

---

## Dart Code Documentation

```dart
/// A service that handles user authentication.
///
/// This service wraps Firebase Auth and provides a clean interface
/// for login, logout, and token management.
///
/// Example:
/// ```dart
/// final authService = AuthService();
/// await authService.loginWithEmail(
///   email: 'user@example.com',
///   password: 'password',
/// );
/// ```
class AuthService {
  /// Logs in a user with email and password.
  ///
  /// Returns [UserModel] on success.
  /// Throws [AuthException] with specific [AuthErrorCode] on failure.
  ///
  /// [email] - The user's email address. Must be valid format.
  /// [password] - The user's password. Must be at least 8 characters.
  Future<UserModel> loginWithEmail({
    required String email,
    required String password,
  }) async {
    // implementation
  }
}
```

---

## Onboarding Guide Template

```markdown
# Developer Onboarding — [App Name]

Welcome! This guide gets you from zero to running in under 30 minutes.

## Day 1 Checklist
- [ ] Clone repo + run locally
- [ ] Read architecture overview (ADR-001)
- [ ] Read coding standards (this file)
- [ ] Complete first task (see Jira board)

## How We Work
- Sprints: 2 weeks
- Daily standups: async in Slack #standup
- PRs: require Architect Agent review before merge
- Deployments: automatic on merge to main

## Key Contacts / Agents
| Need | Go to |
|------|-------|
| Technical decision | Architect Agent |
| Feature spec unclear | PM Agent |
| Bug in my code | QA Agent |
| Can't deploy | DevOps Lead Agent |
```
