# HBntory: Architecture

## 1. Overview

HBntory is a multi-branch inventory system for a fictional retail company. It has two audiences:

- **Staff** log in to the **Backoffice** to manage stock (store managers) or accounts (the admin).
- **Customers** use a public **web page** with no login, ask questions in natural language, and get answers from an **AI agent**.

Product data (name, description, price, brand, supplier, category) lives only in the official **Product API**. Our database stores product IDs (SKUs) and quantities, never product details.

## 2. Services

| Service | Folder | Tech | Port | Responsibility |
|---|---|---|---|---|
| Backoffice | `backend/backoffice/` (pages in `frontend/backoffice/`) | Python, Flask, Flask-SQLAlchemy, Flask-Migrate, Flask-WTF, Argon2 | 5000 | Login, roles, stock operations, user management, activity log, and the read-only internal stock API for the MCP server. The only service that touches the database. |
| Database | `backend/backoffice/instance/hbntory.db` | SQLite | (file) | Users, branches, stock per branch and SKU, activity log. |
| AI Query Service | `backend/ai_service/` | Python, Flask, `mcp` client, httpx, Ollama | 8000 | Receives customer questions on `POST /api/ask`, runs the agent loop with the LLM, calls MCP tools only, and returns a grounded answer. Never calls the database or the Backoffice directly. |
| Product MCP Server | `backend/product_mcp_server/` | Python, `mcp` SDK (FastMCP), httpx | stdio | The AI's only path to data. Started by the AI service as a child process over stdio. Product tools call the Product API; stock tools call the Backoffice's `GET /internal/stock`. |
| LLM | (runs on the host) | Ollama, model `qwen3:4b` | 11434 | Local language model with tool calling. No external API key needed. |
| Product API (official) | external repo `hbtn-edu/hbntory-products-api` | Docker container provided by Holberton | 5001 | Source of truth for product details. Has no quantities. |
| Client Web | `frontend/client_web/` | Flask, Jinja templates, vanilla JS | 3000 | Public pages (`/`, `/ask`, `/branches`, `/about`) and a `POST /api/ask` proxy to the AI service. |

The shared design system (CSS tokens, components, theme script) is in `frontend/design-system/` and is served to the pages under `/ds/` by both the Backoffice and the Client Web.

## 3. Services diagram

```mermaid
flowchart LR
    Customer(["Customer browser"])
    Staff(["Staff browser"])

    subgraph Public["Public"]
        Client["Client Web<br/>Flask + Jinja + JS<br/>:3000"]
    end

    subgraph AIBox["AI Query Service container"]
        AIS["AI Query Service<br/>Flask, POST /api/ask<br/>:8000"]
        MCP["Product MCP Server<br/>FastMCP over stdio<br/>5 read-only tools"]
    end

    subgraph Internal["Internal"]
        BO["Backoffice<br/>Flask + SQLAlchemy<br/>Jinja pages + /api JSON<br/>:5000"]
        DB[("SQLite<br/>user, branch,<br/>stock, activity_log")]
    end

    PAPI["Official Product API<br/>Docker container<br/>:5001"]
    LLM["Ollama (local LLM)<br/>qwen3:4b<br/>:11434"]

    Customer -- "HTTP pages" --> Client
    Client -- "REST POST /api/ask (JSON)" --> AIS
    AIS -- "HTTP /api/chat with tools" --> LLM
    AIS -- "MCP tool calls (stdio)" --> MCP
    MCP -- "REST GET /api/v1/products..." --> PAPI
    MCP -- "REST GET /internal/stock<br/>Bearer service token" --> BO
    Staff -- "HTML pages + fetch /api/*<br/>session cookie + CSRF" --> BO
    BO -- "SQLAlchemy" --> DB
    BO -- "REST GET (validate SKU, product details)" --> PAPI
```

## 4. Communication decisions

| Link | Choice | Why |
|---|---|---|
| Staff browser to Backoffice | Server-rendered Jinja pages, which load data with `fetch` from REST JSON endpoints under `/api/` | Pages stay simple to serve and protect with the session, while the JSON endpoints keep every rule (role, branch, quantity) in one place on the server. |
| Customer browser to Client Web to AI service | REST, `POST /api/ask` with JSON | Each question is independent and gets one answer, so request/response is enough. WebSocket streaming is not needed for the MVP. The browser only talks to the Client Web, so the AI service URL stays private and no CORS is needed. |
| AI service to MCP server | MCP over stdio | The AI service starts the MCP server as a child process. No extra port or network exposure. |
| MCP server to Product API and Backoffice | REST GET with httpx, 5 second timeout | Read-only. Stock reads need a Bearer service token. |
| AI service to LLM | Ollama `/api/chat` with tool definitions, temperature 0, 300 second timeout | Runs locally, supports tool calling, no paid API key. |

## 5. Data model

Implemented in `backend/backoffice/models.py`, with migrations in `backend/backoffice/migrations/versions/`.

```mermaid
erDiagram
    BRANCH |o--o{ USER : "has store managers"
    BRANCH ||--o{ STOCK : "holds"
    BRANCH |o--o{ ACTIVITY_LOG : "branch events"

    BRANCH {
        int id PK
        string name UK
        string location
        datetime created_at
        datetime updated_at
    }
    USER {
        int id PK
        string username UK
        string password_hash "Argon2id"
        int branchID FK "null for admin"
        string role "admin or store_manager"
        bool is_deleted "soft delete"
        datetime created_at
        datetime updated_at
    }
    STOCK {
        int id PK
        string product_id "SKU from Product API"
        int branch_id FK
        int quantity "CHECK >= 0"
        datetime created_at
        datetime updated_at
    }
    ACTIVITY_LOG {
        int id PK
        string username
        string role
        string action "login, logout, user.*, stock.add, stock.remove"
        string detail
        int branch_id FK "null for admin and login events"
        string product_id
        int quantity
        int quantity_after
        datetime created_at
    }
```

`USER.branchID` and `ACTIVITY_LOG.branch_id` are nullable, so those two relations are optional: the admin has no branch, and login, logout and user events are logged without one. Every stock row must have a branch.

### Rules enforced by the database

| Rule | How |
|---|---|
| Stock never goes below zero | `ck_stock_quantity`: `quantity >= 0` |
| One stock row per branch and product | `uq_stock_product_branch` on (`product_id`, `branch_id`) |
| A store manager belongs to exactly one branch, the admin to none | `ck_user_branch` |
| Only two roles | `ck_user_role`: `admin` or `store_manager` |
| Only one admin, named `admin` | `ck_admin_username` plus unique `username` |
| No product details stored | `stock` keeps only `product_id` (the SKU) |
| Deleted users keep their history | `is_deleted` flag; rows are never removed, and stock belongs to the branch, not the user |

### Rules enforced in the Backoffice code

- Quantities must be positive integers (`type(quantity) is int and quantity > 0`).
- On add, the SKU must exist in the Product API (`validate_product`).
- The branch always comes from the logged-in user, never from the request.
- Removal is a single conditional `UPDATE ... WHERE quantity >= requested`, so two requests at the same time cannot push stock below zero. A failed removal returns 409 with the available quantity.

### Seed

`backend/backoffice/seed.py` creates the `admin` account (password typed at the prompt and stored as an Argon2 hash), two branches (Malqa District and Olaya District, Riyadh), and 10 units of every product from the Product API in each branch. Run it after `flask db upgrade`. Store managers are then created by the admin.

## 6. Main flows

### 6.1 Store manager adds or removes stock

1. The user logs in at `/auth/login`. The Backoffice checks the Argon2 hash and ignores soft-deleted users.
2. The stock page loads `/api/stock` and the product list from `/api/products` (proxied from the Product API) to show names next to SKUs.
3. On add, the Backoffice checks the quantity and the SKU (Product API), then increases the row for the user's own branch or creates it.
4. On remove, the Backoffice decreases the row only if enough stock exists.
5. Every change is written to `activity_log` with the quantity after the change.

### 6.2 Admin manages users

The single `admin` account lists, creates, edits (username, branch), resets passwords for, and soft-deletes store managers through `/api/users...`. All stock routes return 403 for the admin. The admin account itself cannot be edited, have its password reset, or be deleted through these routes (403).

### 6.3 Customer asks a question

1. The customer types a question on `/ask` and presses Send. The page shows a loading indicator.
2. The Client Web forwards it to the AI service `POST /api/ask`. The timeout is `AI_TIMEOUT`: 150 s by default, set to 300 s in `docker-compose.yml`.
3. The agent sends the question and the MCP tool list to Ollama. When the model asks for a tool, the agent calls it through MCP and sends the result back, for up to 12 rounds. Each call is logged as `MCP tool: <name>`.
4. The system prompt tells the model to answer only from tool results, never to treat a service error as zero stock, and to say when data is missing.
5. The Client Web returns `{status, answer, ...}` to the page: `answered`, `not_found`, `unavailable` (service down or timeout, HTTP 503), or `error` (empty or invalid question, HTTP 400).

## 7. Interfaces

### Backoffice (port 5000)

HTML pages (each loads its data from the JSON API below):

| Path | Who |
|---|---|
| `/auth/login` | Public |
| `/overview`, `/users`, `/users/new`, `/users/<id>`, `/branches`, `/activity` | admin |
| `/dashboard`, `/stock`, `/stock/update`, `/stock/<sku>`, `/history`, `/alerts` | store_manager |

JSON API and auth:

| Method and path | Who | Purpose |
|---|---|---|
| `GET, POST /auth/login` | Public | Login page and form |
| `POST /auth/logout` | Logged in | Clear the session |
| `GET /api/users`, `GET /api/users/<id>` | admin | List and view users |
| `POST /api/users` | admin | Create a store manager |
| `POST /api/users/<id>/edit/` | admin | Change username or branch |
| `POST /api/users/<id>/password` | admin | Reset password |
| `POST /api/users/<id>/delete/` | admin | Soft delete |
| `GET /api/branches` | admin | List branches |
| `GET /api/activity` | admin | Activity log |
| `GET /api/stock`, `GET /api/stock/<sku>` | store_manager | Own branch stock |
| `POST /api/stock/add`, `POST /api/stock/remove` | store_manager | Change own branch stock |
| `GET /api/stock/movements` | store_manager | Own branch stock history |
| `GET /api/products`, `GET /api/products/<sku>` | store_manager | Proxy to the Product API |
| `GET /internal/stock?product_id=&branch_id=` | Service token | Read-only stock for the MCP server (quantity > 0 only) |

### Product MCP Server tools

| Tool | Input | Calls |
|---|---|---|
| `list_products` | none | Product API `GET /api/v1/products?limit=100` |
| `get_product` | `product_id` (SKU) | Product API `GET /api/v1/products/<sku>` |
| `search_products` | `query` | Product API `GET /api/v1/products/search?q=` |
| `get_product_stock` | `product_id` (SKU) | Backoffice `GET /internal/stock?product_id=` |
| `get_branch_stock` | `branch_id` or `branch_name` | Backoffice `GET /internal/stock?branch_id=`, filtered by name, with product names added |

Errors are raised as tool errors with a clear message: "Product not found", "Product API is unavailable", "Product API request timed out", "Stock API is unavailable", "Stock API request timed out".

Because `/internal/stock` only returns quantities above zero, an empty branch and a branch that doesn't exist both give an empty list.

### AI Query Service (port 8000)

`POST /api/ask` with `{"question": "..."}` returns `{"answer": "..."}`. A missing or empty question returns 422 (`VALIDATION_ERROR`); any failure returns 503 (`SERVICE_UNAVAILABLE`).

## 8. Security decisions

- **Passwords**: Argon2id through `argon2-cffi`. SHA256 alone is fast and has no built-in salt, so leaked hashes can be brute-forced quickly. Argon2 is salted, slow and memory-hard.
- **Sessions**: Flask's signed session cookie, `HttpOnly` and `SameSite=Lax`, cleared on login and logout. Each request reloads the user and rejects deleted accounts, so deleting a user ends their access right away.
- **CSRF**: Flask-WTF `CSRFProtect` on every form and JSON POST (the JS sends `X-CSRFToken`).
- **Authorization in the backend**: `role_required("admin")` or `role_required("store_manager")` on every route. Hiding buttons is not relied on.
- **Read-only AI access**: the AI service has no database access. The MCP server can only call GET endpoints, and `/internal/stock` needs the `INTERNAL_SERVICE_TOKEN`, compared with `hmac.compare_digest`.
- **Secrets**: `SECRET_KEY` and `INTERNAL_SERVICE_TOKEN` live in `.env`, which is git-ignored. `.env.example` is committed.
- **Output safety**: the chat page inserts server text with `textContent`, never as HTML.
- SSL is not required for this project.

## 9. Deployment

Each of our services runs in its own container from `docker-compose.yml` (Backoffice, AI service with the MCP server inside, Client Web). The Product API runs from its own repository and Ollama runs on the host. The SQLite file is kept in the `backoffice_data` volume.

Inside a container, `localhost` is the container itself, so the compose file sets:

- `PRODUCT_API_URL=http://host.docker.internal:5001`
- `OLLAMA_URL=http://host.docker.internal:11434`
- `BACKOFFICE_URL=http://backoffice:5000` (for the MCP server)
- `AI_SERVICE_URL=http://ai_service:8000/api/ask` and `AI_TIMEOUT=300` (for the Client Web)

The Backoffice container runs `flask db upgrade` when it starts.

Start order: Product API, then Ollama, then `docker compose up --build`, then `docker compose exec backoffice python seed.py` once.

## 10. Repository layout

```
HBntory/
├── backend/
│   ├── backoffice/          # Flask app, models, routes, auth, seed, migrations
│   ├── ai_service/          # Flask /api/ask + agent loop
│   └── product_mcp_server/  # FastMCP server (stdio)
├── frontend/
│   ├── backoffice/          # Jinja templates, CSS, JS for the Backoffice
│   ├── client_web/          # Public site (Flask app, templates, static)
│   └── design-system/       # Shared design tokens and components
├── docs/
│   ├── architecture.md
│   ├── api_contract.md
│   ├── decisions.md
│   ├── mvp.md
│   └── testing.md
├── tests/
│   └── test_backoffice.py
├── docker-compose.yml
├── .env.example
├── requirements.txt
└── README.md
```
