# HBntory - Technical Decisions

## 1. Backend Framework

Decision: Flask.

Reason: A lightweight framework that provides a
consistent Python-based implementation across services.

## 2. Database

Decision: SQLite.

Reason: Simple local setup without requiring a
separate database server.

## 3. ORM and Migrations

Decision: SQLAlchemy and Flask-Migrate.

Reason: Simplify database operations and manage
schema changes without recreating the database.

## 4. Authentication

Decision: Session-based authentication.

Reason: Suitable for the Backoffice web interface
without requiring token-based authentication.

## 5. Password Security

Decision: Argon2id.

Reason: Store passwords securely using a
memory-hard password hashing algorithm.

## 6. Authorization

Decision: Role-based access control.

Reason: Separate administrative operations from
branch-specific stock management.

## 7. User Deletion

Decision: Soft deletion.

Reason: Disable user accounts while preserving
existing records.

## 8. Product Data

Decision: External Product API.

Reason: Avoid duplicating product information
and maintain a single source of product data.

## 9. Service Communication

Decision: REST APIs with JSON.

Reason: Provide simple and consistent communication
between application services.

## 10. AI Model

Decision: Ollama with Qwen3 4B.

Reason: Enable local AI inference without requiring
a paid external AI API.

## 11. MCP Integration

Decision: MCP over STDIO.

Reason: Provide the AI agent with structured tools
for retrieving product and stock information.

## 12. Internal Stock API

Decision: Token-protected internal REST API.

Reason: Provide controlled access to stock information
without allowing the AI agent to modify inventory.

## 13. Frontend

Decision: HTML, CSS, JavaScript and Jinja.

Reason: Keep the web interfaces simple and avoid
unnecessary frontend framework dependencies.

## 14. Activity Logging

Decision: A single ActivityLog database table.

Reason: Support stock history and administrative
activity tracking without duplicating records.

## 15. Product Name Resolution

Decision: Resolve product names in the MCP Server using external SKUs.

Reason: Improve branch stock responses by matching product names
programmatically instead of relying entirely on the AI model.
Product details remain stored only in the external Product API.

## Technical Trade-offs

- Flask over Django: Less setup and complexity for the project scope.
- SQLite over PostgreSQL: Easier local development, with limited concurrent writes.
- REST over WebSockets: Simple request-response communication is sufficient for independent queries.
- Sessions over JWT: Simpler authentication for the server-rendered Backoffice.
- Ollama over cloud AI APIs: Local inference without API costs, with hardware and performance limitations.
- Single AI agent over multiple agents: Reduced implementation complexity.

- MCP over STDIO instead of HTTP: Simpler local communication without a separate network endpoint, but requires managing a local MCP subprocess.

- Internal Stock API over direct database access: Preserves service separation and provides controlled, read-only stock access, but introduces an additional HTTP dependency.

## Password Hashing and Verification

Passwords are hashed using Argon2id with a randomly generated salt.
During login, PasswordHasher.verify() validates the submitted
password against the stored hash.

SHA256 alone is unsuitable for password storage because it is
designed to be fast, making brute-force attacks easier.

Argon2id uses configurable memory and computational costs
to make password guessing more expensive.
