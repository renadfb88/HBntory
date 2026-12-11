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
