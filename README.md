<div align="center">

<img src="frontend/client_web/static/img/logo.png" alt="HBntory logo" width="110">

# HBntory

Inventory system for a store with several branches, with an AI assistant that answers customer questions.

<br>

![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.1-000000?style=for-the-badge&logo=flask&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.1-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)

![Ollama](https://img.shields.io/badge/Ollama-Qwen3_4B-000000?style=for-the-badge&logo=ollama&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-Model_Context_Protocol-6E56CF?style=for-the-badge)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Jinja](https://img.shields.io/badge/Jinja-B41717?style=for-the-badge&logo=jinja&logoColor=white)

![Argon2id](https://img.shields.io/badge/Passwords-Argon2id-2E7D32?style=flat-square)
![Holberton](https://img.shields.io/badge/Holberton_School-Project_4038-E1003C?style=flat-square)

</div>

---

## Contents

- [About](#about)
- [Features](#features)
- [Optional features](#optional-features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Running with Docker](#running-with-docker)
- [Running without Docker](#running-without-docker)
- [Environment variables](#environment-variables)
- [How to use it](#how-to-use-it)
- [API](#api)
- [Database](#database)
- [Testing](#testing)
- [Technical decisions](#technical-decisions)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [Future work](#future-work)
- [Team](#team)

## About

We built HBntory for the Holberton School project 4038. The idea is a retail company with more than one branch. There are two sides to it:

- **Backoffice** for staff. Each store manager works on the stock of their own branch. There is one `admin` account that manages the users.
- **Customer website**. No login. The customer types a question, for example "which branch has a laptop and a monitor?", and an AI agent answers it.

Product data (name, description, price, brand, supplier, category) comes from the official [HBntory Products API](https://github.com/hbtn-edu/hbntory-products-api). We don't copy it into our database. We only keep the product SKU and the quantity in each branch.

## Features

**Backoffice**

- Login with sessions. Passwords are hashed with Argon2id, forms have CSRF protection.
- Two roles, `admin` and `store_manager`. The server checks the role on every route.
- A store manager can add stock, remove stock and look up a product, only in their branch.
- Quantities must be positive, the SKU has to exist in the Product API, and stock can't go below zero.
- Low stock alert when a product has 5 units or less.
- Stock movement history per branch.
- The admin can create and edit users, move them to another branch, reset passwords and soft delete them.
- Activity log for admin and stock actions.

**AI assistant**

- Runs locally with Ollama and the Qwen3 4B model.
- Gets products and stock through our MCP server.
- Can answer about a product, where it's available, what a branch has, and which branch can cover a shopping list with quantities.
- It's told to answer only from the data the tools return, and to say so when a product or branch doesn't exist or a service is down. It's a small local model, so an answer can still be incomplete or wrong sometimes.
- Questions outside the store are refused.

**Customer website**

- Pages: home, Ask, Branches, About.
- Loading state, error messages and suggested questions.
- Light and dark mode, using our shared design system.

## Optional features

These go beyond what the project asks for:

- Stock movement history for each branch
- Activity log of admin and stock actions
- Low stock alerts (5 units or less)
- Shopping lists with quantities, where the assistant can split the order across more than one branch
- Branches page on the customer website
- Light and dark mode with a shared design system
- Docker Compose setup for our three services

## Architecture

```mermaid
flowchart LR
    Customer([Customer browser])
    Staff([Staff browser])

    subgraph HBntory [Docker Compose]
        Client["Client Web<br/>Flask + Jinja :3000"]
        AI["AI Service<br/>Flask + agent :8000"]
        MCP["Product MCP Server<br/>stdio, runs in the AI container"]
        BO["Backoffice<br/>Flask + SQLAlchemy :5000"]
        DB[("SQLite<br/>users, branches, stock, activity")]
    end

    PAPI["Official Product API<br/>Docker :5001"]
    LLM["Ollama qwen3:4b<br/>host :11434"]

    Customer --> Client
    Client -- "POST /api/ask" --> AI
    AI -- "chat" --> LLM
    AI -- "MCP tool calls" --> MCP
    MCP -- "GET /api/v1/products" --> PAPI
    MCP -- "GET /internal/stock<br/>Bearer token, read only" --> BO
    Staff -- "HTML forms + session cookie" --> BO
    BO -- "SQLAlchemy" --> DB
    BO -- "check SKUs" --> PAPI
```

| Service | Folder | Port | What it does |
|---|---|---|---|
| Backoffice | `backend/backoffice/` | 5000 | Login, roles, stock, users, activity log, and a read only stock API for the AI. It's the only service that talks to the database. |
| AI Service | `backend/ai_service/` | 8000 | Takes the question, runs the agent with Ollama, calls the MCP tools and sends back the answer. |
| Product MCP Server | `backend/product_mcp_server/` | stdio | Started by the AI Service. Tools: `list_products`, `get_product`, `search_products`, `get_product_stock`, `get_branch_stock`. |
| Client Web | `frontend/client_web/` | 3000 | The customer website. Sends the questions to the AI Service. |
| Product API (official) | [separate repo](https://github.com/hbtn-edu/hbntory-products-api) | 5001 | Where all product details come from. |
| Ollama | on your machine | 11434 | Runs the model. |

## Tech stack

| Part | What we used |
|---|---|
| Backend | Python 3.12, Flask 3.1 |
| Database | SQLite, SQLAlchemy 2.1, Flask-Migrate (Alembic) |
| Security | Argon2id (`argon2-cffi`), Flask-WTF CSRF, HttpOnly and SameSite cookies |
| AI | Ollama with Qwen3 4B, MCP Python SDK (FastMCP) over stdio |
| HTTP | httpx, requests |
| Frontend | Jinja, HTML, CSS, JavaScript (no framework) |
| Deployment | Docker, Docker Compose |

## Running with Docker

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), [Ollama](https://ollama.com/download) and Git.

**1. Run the official Product API**

```bash
git clone https://github.com/hbtn-edu/hbntory-products-api.git
cd hbntory-products-api
docker compose up --build -d
curl http://localhost:5001/health
```

**2. Get the model**

```bash
ollama pull qwen3:4b
ollama serve        # not needed if Ollama is already running
```

**3. Clone the project and make the `.env` file**

```bash
git clone https://github.com/renadfb88/HBntory.git
cd HBntory
cp .env.example .env
```

Put a long random string in `SECRET_KEY` and in `INTERNAL_SERVICE_TOKEN`. You can make one with:

```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

**4. Start everything**

```bash
docker compose up --build
```

The Backoffice runs the database migrations when it starts.

**5. Add the seed data**

```bash
docker compose exec backoffice python seed.py
```

It asks you for the admin password, then adds:

- the `admin` user
- two branches in Riyadh, Malqa District and Olaya District
- 10 units of every product in both branches

After that, log in as `admin` and add a store manager for each branch.

**6. Open it**

| | URL |
|---|---|
| Customer website | http://localhost:3000 |
| Backoffice | http://localhost:5000 |
| AI Service | http://localhost:8000/api/ask |

## Running without Docker

Set it up once from the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then fill it in
```

The apps don't read `.env` on their own, so you have to load it into the terminal. Keep the Product API and Ollama running, then open a **new terminal for each service** and run these two lines first in every one of them, from the project root:

```bash
source .venv/bin/activate
set -a; source .env; set +a
```

Then start the service:

```bash
# Terminal 1: Backoffice (5000)
cd backend/backoffice
flask --app app db upgrade
python seed.py
flask --app app run --port 5000

# Terminal 2: AI Service (8000)
cd backend/ai_service
flask --app app run --port 8000

# Terminal 3: Client Web (3000)
cd frontend/client_web
python app.py
```

## Environment variables

| Variable | Used in | Default | Notes |
|---|---|---|---|
| `SECRET_KEY` | Backoffice | none | Session key. Required. |
| `INTERNAL_SERVICE_TOKEN` | Backoffice, MCP server | none | Token for the internal stock API. Required. |
| `OLLAMA_URL` | AI Service | `http://127.0.0.1:11434` | |
| `OLLAMA_MODEL` | AI Service | `qwen3:4b` | |
| `PRODUCT_API_URL` | Backoffice, MCP server | `http://127.0.0.1:5001` | |
| `BACKOFFICE_URL` | MCP server, Client Web | `http://127.0.0.1:5000` | |
| `AI_SERVICE_URL` | Client Web | `http://127.0.0.1:8000/api/ask` | |
| `AI_TIMEOUT` | Client Web | `150` | Seconds to wait for the AI |

When you use Docker, `docker-compose.yml` already sets the URLs (`host.docker.internal` for the Product API and Ollama, and service names between our containers). Don't commit `.env`, only `.env.example`.

## How to use it

### Backoffice

Go to http://localhost:5000 and log in. The `admin` password is the one you typed when you ran the seed script. Store managers log in with the username and password the admin gave them.

| admin | store manager |
|---|---|
| See, create and edit users | See the stock of their branch with product details |
| Put a user in a branch | Add stock |
| Reset a password | Remove stock (can't go under zero) |
| Soft delete a user, who then can't log in | See low stock alerts |
| See branches and the activity log | See the branch stock history |
| Can't touch stock | Can't see other branches |

### Customer website

Go to http://localhost:3000, open **Ask**, write your question and press **Send**.

Some questions you can try. Each question is handled on its own, so name the product or its SKU every time:

| Type | Example |
|---|---|
| Product details | Give me details about product HB-LAP-1001. |
| Where it's available | Which branches have HB-LAP-1001 in stock? |
| What a branch has | What products are available in Malqa District? |
| Shopping list | I need 15 units of HB-LAP-1001. Which branches should I visit? |
| Product we don't have | Give me details about product XYZ-999. |
| Branch that doesn't exist | What's in the Jeddah branch? |

## API

The full contract is in [docs/api_contract.md](docs/api_contract.md).

<details>
<summary><b>Backoffice pages (HTML)</b></summary>

| Path | Who |
|---|---|
| `/auth/login`, `/auth/logout` | Anyone / logged in |
| `/users`, `/users/new`, `/users/<id>` | Admin |
| `/branches`, `/activity`, `/overview` | Admin |
| `/dashboard`, `/stock`, `/stock/update`, `/stock/<product_id>` | Store manager |
| `/history`, `/alerts` | Store manager |

</details>

<details>
<summary><b>Backoffice JSON API</b></summary>

| Method | Endpoint | Who |
|---|---|---|
| GET | `/api/users` | Admin |
| POST | `/api/users` | Admin |
| GET | `/api/users/<id>` | Admin |
| POST | `/api/users/<id>/edit/` | Admin |
| POST | `/api/users/<id>/password` | Admin |
| POST | `/api/users/<id>/delete/` | Admin |
| GET | `/api/branches` | Admin |
| GET | `/api/activity` | Admin |
| GET | `/api/stock` | Store manager |
| GET | `/api/stock/<product_id>` | Store manager |
| POST | `/api/stock/add` | Store manager |
| POST | `/api/stock/remove` | Store manager |
| GET | `/api/stock/movements` | Store manager |
| GET | `/api/products`, `/api/products/<product_id>` | Store manager |

</details>

<details>
<summary><b>Internal stock API (read only)</b></summary>

```http
GET /internal/stock?product_id=HB-LAP-1001
GET /internal/stock?branch_id=1
Authorization: Bearer <INTERNAL_SERVICE_TOKEN>
```

</details>

<details>
<summary><b>AI Service</b></summary>

```http
POST /api/ask
Content-Type: application/json

{ "question": "Which branch has HB-LAP-1001?" }
```

```json
{ "answer": "..." }
```

</details>

<details>
<summary><b>MCP tools</b></summary>

| Tool | What it returns |
|---|---|
| `list_products` | Products in the catalog |
| `get_product` | One product by SKU |
| `search_products` | Products that match a search |
| `get_product_stock` | How many units of a product each branch has |
| `get_branch_stock` | Products in stock in one branch (by name or ID), with the product name and quantity |

If a product isn't found, or the API times out or is down, the tool returns an error message so the agent can tell the customer.

</details>

## Database

Models are in `backend/backoffice/models.py` and the migrations are in `backend/backoffice/migrations/`.

```mermaid
erDiagram
    BRANCH |o--o{ USER : "has"
    BRANCH ||--o{ STOCK : "holds"
    BRANCH |o--o{ ACTIVITY_LOG : "records"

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
        string password_hash
        int branchID FK
        string role
        bool is_deleted
        datetime created_at
        datetime updated_at
    }
    STOCK {
        int id PK
        string product_id
        int branch_id FK
        int quantity
        datetime created_at
        datetime updated_at
    }
    ACTIVITY_LOG {
        int id PK
        string username
        string role
        string action
        string detail
        int branch_id FK
        string product_id
        int quantity
        int quantity_after
        datetime created_at
    }
```

A user's branch is optional in the table because the admin has no branch, but every store manager must have one. An activity log row can also have no branch, for admin actions like creating a user.

We also put these rules in the database as constraints:

- `role` can only be `admin` or `store_manager`
- the admin has no branch, a store manager must have one
- only the user called `admin` can have the admin role
- one stock row for each product in each branch, and `quantity >= 0`

## Testing

We test the 13 critical scenarios from the project. 8 are automated with `unittest` (stock and permission rules) and 5 are manual tests of the AI through Docker Compose. All 13 passed. The results and the questions we used are in [docs/testing.md](docs/testing.md).

Run the automated tests from the project root:

```bash
source .venv/bin/activate
pip install -r requirements.txt
python tests/test_backoffice.py
```

They use an in-memory SQLite database, so they don't touch your real data.

The MCP tools were also tested by hand over stdio (product list, product details, unknown product, Product API down). Those results are in [docs/testing.md](docs/testing.md) too.

## Technical decisions

| Decision | Reason |
|---|---|
| Flask | Small and simple, and we used it for all the services |
| SQLite with Flask-Migrate | No database server to set up, and we can change the schema without deleting the data |
| Sessions for the Backoffice | The pages are rendered on the server, so sessions were easier than JWT |
| Argon2id for passwords | It's slow and salted on purpose. SHA256 alone is too fast, so it's easy to brute force |
| Checks in the backend | Every route checks the role, the branch and if the user is deleted. The branch is taken from the session, not from the form |
| Product data only from the Product API | So product info lives in one place |
| REST and JSON | Each question is separate, so a normal request and response is enough. We didn't need WebSockets |
| Ollama with Qwen3 4B | Runs locally, no paid API |
| MCP over stdio | Gives the agent clear tools for products and stock |
| Internal stock API with a token | The AI can read the stock but can't change it |
| Jinja and plain JavaScript | Enough for our pages without a framework |
| One ActivityLog table | Used for both stock history and the admin log |

More details in [docs/decisions.md](docs/decisions.md) and [docs/mvp.md](docs/mvp.md).

## Project structure

```
HBntory/
├── backend/
│   ├── backoffice/            # auth, routes, models, seed
│   │   ├── migrations/
│   │   ├── app.py
│   │   ├── auth.py
│   │   ├── models.py
│   │   ├── pages.py
│   │   ├── routes.py
│   │   ├── seed.py
│   │   └── Dockerfile
│   ├── ai_service/            # Flask app and the Ollama agent
│   │   ├── agent.py
│   │   ├── app.py
│   │   └── Dockerfile
│   └── product_mcp_server/    # MCP tools
│       └── server.py
├── frontend/
│   ├── backoffice/            # Backoffice templates and static files
│   ├── client_web/            # customer website
│   └── design-system/         # shared CSS and theme
├── docs/
│   ├── api_contract.md
│   ├── decisions.md
│   ├── mvp.md
│   └── testing.md
├── tests/
│   └── test_backoffice.py
├── docker-compose.yml
├── requirements.txt
├── .env.example
└── README.md
```

## Known limitations

- SQLite doesn't handle many writes at the same time. It's fine for this project but not for production.
- The model runs on your own machine, so answers can be slow on a weak laptop.
- The answer shows up all at once, it isn't streamed.
- The assistant doesn't remember earlier questions.
- The stock tools only return products with quantity above zero. So for a branch with no stock and a branch that doesn't exist, the tool returns the same empty list, and the assistant can't always tell the two apart.
- No SSL (the project doesn't require it).
- Branches come from the seed script. There's no page to add or edit them.

## Future work

- Stream the AI answer so it shows up while it's being written
- Let the assistant remember earlier questions in the same chat
- Move from SQLite to PostgreSQL for more users at the same time

## Team

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/ShathaAlghamdi"><img src="https://github.com/ShathaAlghamdi.png" width="90" alt=""><br><b>Shatha Alghamdi</b></a>
    </td>
    <td align="center">
      <a href="https://github.com/renadfb88"><img src="https://github.com/renadfb88.png" width="90" alt=""><br><b>Renad</b></a>
    </td>
    <td align="center">
      <a href="https://github.com/aljoud02"><img src="https://github.com/aljoud02.png" width="90" alt=""><br><b>Aljoud</b></a>
    </td>
    <td align="center">
      <a href="https://github.com/lujainabdulmohsen"><img src="https://github.com/lujainabdulmohsen.png" width="90" alt=""><br><b>Lujain Alsultan</b></a>
    </td>
  </tr>
</table>
<div align="center">

<img src="frontend/client_web/static/img/logo.png" alt="HBntory logo" width="110">

# HBntory

Inventory system for a store with several branches, with an AI assistant that answers customer questions.

<br>

![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.1-000000?style=for-the-badge&logo=flask&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.1-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)

![Ollama](https://img.shields.io/badge/Ollama-Qwen3_4B-000000?style=for-the-badge&logo=ollama&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-Model_Context_Protocol-6E56CF?style=for-the-badge)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Jinja](https://img.shields.io/badge/Jinja-B41717?style=for-the-badge&logo=jinja&logoColor=white)

![Argon2id](https://img.shields.io/badge/Passwords-Argon2id-2E7D32?style=flat-square)
![Holberton](https://img.shields.io/badge/Holberton_School-Project_4038-E1003C?style=flat-square)

</div>

---

## Contents

- [About](#about)
- [Features](#features)
- [Optional features](#optional-features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Running with Docker](#running-with-docker)
- [Running without Docker](#running-without-docker)
- [Environment variables](#environment-variables)
- [How to use it](#how-to-use-it)
- [API](#api)
- [Database](#database)
- [Testing](#testing)
- [Technical decisions](#technical-decisions)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [Future work](#future-work)
- [Team](#team)

## About

We built HBntory for the Holberton School project 4038. The idea is a retail company with more than one branch. There are two sides to it:

- **Backoffice** for staff. Each store manager works on the stock of their own branch. There is one `admin` account that manages the users.
- **Customer website**. No login. The customer types a question, for example "which branch has a laptop and a monitor?", and an AI agent answers it.

Product data (name, description, price, brand, supplier, category) comes from the official [HBntory Products API](https://github.com/hbtn-edu/hbntory-products-api). We don't copy it into our database. We only keep the product SKU and the quantity in each branch.

## Features

**Backoffice**

- Login with sessions. Passwords are hashed with Argon2id, forms have CSRF protection.
- Two roles, `admin` and `store_manager`. The server checks the role on every route.
- A store manager can add stock, remove stock and look up a product, only in their branch.
- Quantities must be positive, the SKU has to exist in the Product API, and stock can't go below zero.
- Low stock alert when a product has 5 units or less.
- Stock movement history per branch.
- The admin can create and edit users, move them to another branch, reset passwords and soft delete them.
- Activity log for admin and stock actions.

**AI assistant**

- Runs locally with Ollama and the Qwen3 4B model.
- Gets products and stock through our MCP server.
- Can answer about a product, where it's available, what a branch has, and which branch can cover a shopping list with quantities.
- It's told to answer only from the data the tools return, and to say so when a product or branch doesn't exist or a service is down. It's a small local model, so an answer can still be incomplete or wrong sometimes.
- Questions outside the store are refused.

**Customer website**

- Pages: home, Ask, Branches, About.
- Loading state, error messages and suggested questions.
- Light and dark mode, using our shared design system.

## Optional features

These go beyond what the project asks for:

- Stock movement history for each branch
- Activity log of admin and stock actions
- Low stock alerts (5 units or less)
- Shopping lists with quantities, where the assistant can split the order across more than one branch
- Branches page on the customer website
- Light and dark mode with a shared design system
- Docker Compose setup for our three services

## Architecture

```mermaid
flowchart LR
    Customer([Customer browser])
    Staff([Staff browser])

    subgraph HBntory [Docker Compose]
        Client["Client Web<br/>Flask + Jinja :3000"]
        AI["AI Service<br/>Flask + agent :8000"]
        MCP["Product MCP Server<br/>stdio, runs in the AI container"]
        BO["Backoffice<br/>Flask + SQLAlchemy :5000"]
        DB[("SQLite<br/>users, branches, stock, activity")]
    end

    PAPI["Official Product API<br/>Docker :5001"]
    LLM["Ollama qwen3:4b<br/>host :11434"]

    Customer --> Client
    Client -- "POST /api/ask" --> AI
    AI -- "chat" --> LLM
    AI -- "MCP tool calls" --> MCP
    MCP -- "GET /api/v1/products" --> PAPI
    MCP -- "GET /internal/stock<br/>Bearer token, read only" --> BO
    Staff -- "HTML forms + session cookie" --> BO
    BO -- "SQLAlchemy" --> DB
    BO -- "check SKUs" --> PAPI
```

| Service | Folder | Port | What it does |
|---|---|---|---|
| Backoffice | `backend/backoffice/` | 5000 | Login, roles, stock, users, activity log, and a read only stock API for the AI. It's the only service that talks to the database. |
| AI Service | `backend/ai_service/` | 8000 | Takes the question, runs the agent with Ollama, calls the MCP tools and sends back the answer. |
| Product MCP Server | `backend/product_mcp_server/` | stdio | Started by the AI Service. Tools: `list_products`, `get_product`, `search_products`, `get_product_stock`, `get_branch_stock`. |
| Client Web | `frontend/client_web/` | 3000 | The customer website. Sends the questions to the AI Service. |
| Product API (official) | [separate repo](https://github.com/hbtn-edu/hbntory-products-api) | 5001 | Where all product details come from. |
| Ollama | on your machine | 11434 | Runs the model. |

## Tech stack

| Part | What we used |
|---|---|
| Backend | Python 3.12, Flask 3.1 |
| Database | SQLite, SQLAlchemy 2.1, Flask-Migrate (Alembic) |
| Security | Argon2id (`argon2-cffi`), Flask-WTF CSRF, HttpOnly and SameSite cookies |
| AI | Ollama with Qwen3 4B, MCP Python SDK (FastMCP) over stdio |
| HTTP | httpx, requests |
| Frontend | Jinja, HTML, CSS, JavaScript (no framework) |
| Deployment | Docker, Docker Compose |

## Running with Docker

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/), [Ollama](https://ollama.com/download) and Git.

**1. Run the official Product API**

```bash
git clone https://github.com/hbtn-edu/hbntory-products-api.git
cd hbntory-products-api
docker compose up --build -d
curl http://localhost:5001/health
```

**2. Get the model**

```bash
ollama pull qwen3:4b
ollama serve        # not needed if Ollama is already running
```

**3. Clone the project and make the `.env` file**

```bash
git clone https://github.com/renadfb88/HBntory.git
cd HBntory
cp .env.example .env
```

Put a long random string in `SECRET_KEY` and in `INTERNAL_SERVICE_TOKEN`. You can make one with:

```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

**4. Start everything**

```bash
docker compose up --build
```

The Backoffice runs the database migrations when it starts.

**5. Add the seed data**

```bash
docker compose exec backoffice python seed.py
```

It asks you for the admin password, then adds:

- the `admin` user
- two branches in Riyadh, Malqa District and Olaya District
- 10 units of every product in both branches

After that, log in as `admin` and add a store manager for each branch.

**6. Open it**

| | URL |
|---|---|
| Customer website | http://localhost:3000 |
| Backoffice | http://localhost:5000 |
| AI Service | http://localhost:8000/api/ask |

## Running without Docker

Set it up once from the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then fill it in
```

The apps don't read `.env` on their own, so you have to load it into the terminal. Keep the Product API and Ollama running, then open a **new terminal for each service** and run these two lines first in every one of them, from the project root:

```bash
source .venv/bin/activate
set -a; source .env; set +a
```

Then start the service:

```bash
# Terminal 1: Backoffice (5000)
cd backend/backoffice
flask --app app db upgrade
python seed.py
flask --app app run --port 5000

# Terminal 2: AI Service (8000)
cd backend/ai_service
flask --app app run --port 8000

# Terminal 3: Client Web (3000)
cd frontend/client_web
python app.py
```

## Environment variables

| Variable | Used in | Default | Notes |
|---|---|---|---|
| `SECRET_KEY` | Backoffice | none | Session key. Required. |
| `INTERNAL_SERVICE_TOKEN` | Backoffice, MCP server | none | Token for the internal stock API. Required. |
| `OLLAMA_URL` | AI Service | `http://127.0.0.1:11434` | |
| `OLLAMA_MODEL` | AI Service | `qwen3:4b` | |
| `PRODUCT_API_URL` | Backoffice, MCP server | `http://127.0.0.1:5001` | |
| `BACKOFFICE_URL` | MCP server, Client Web | `http://127.0.0.1:5000` | |
| `AI_SERVICE_URL` | Client Web | `http://127.0.0.1:8000/api/ask` | |
| `AI_TIMEOUT` | Client Web | `150` | Seconds to wait for the AI |

When you use Docker, `docker-compose.yml` already sets the URLs (`host.docker.internal` for the Product API and Ollama, and service names between our containers). Don't commit `.env`, only `.env.example`.

## How to use it

### Backoffice

Go to http://localhost:5000 and log in. The `admin` password is the one you typed when you ran the seed script. Store managers log in with the username and password the admin gave them.

| admin | store manager |
|---|---|
| See, create and edit users | See the stock of their branch with product details |
| Put a user in a branch | Add stock |
| Reset a password | Remove stock (can't go under zero) |
| Soft delete a user, who then can't log in | See low stock alerts |
| See branches and the activity log | See the branch stock history |
| Can't touch stock | Can't see other branches |

### Customer website

Go to http://localhost:3000, open **Ask**, write your question and press **Send**.

Some questions you can try. Each question is handled on its own, so name the product or its SKU every time:

| Type | Example |
|---|---|
| Product details | Give me details about product HB-LAP-1001. |
| Where it's available | Which branches have HB-LAP-1001 in stock? |
| What a branch has | What products are available in Malqa District? |
| Shopping list | I need 15 units of HB-LAP-1001. Which branches should I visit? |
| Product we don't have | Give me details about product XYZ-999. |
| Branch that doesn't exist | What's in the Jeddah branch? |

## API

The full contract is in [docs/api_contract.md](docs/api_contract.md).

<details>
<summary><b>Backoffice pages (HTML)</b></summary>

| Path | Who |
|---|---|
| `/auth/login`, `/auth/logout` | Anyone / logged in |
| `/users`, `/users/new`, `/users/<id>` | Admin |
| `/branches`, `/activity`, `/overview` | Admin |
| `/dashboard`, `/stock`, `/stock/update`, `/stock/<product_id>` | Store manager |
| `/history`, `/alerts` | Store manager |

</details>

<details>
<summary><b>Backoffice JSON API</b></summary>

| Method | Endpoint | Who |
|---|---|---|
| GET | `/api/users` | Admin |
| POST | `/api/users` | Admin |
| GET | `/api/users/<id>` | Admin |
| POST | `/api/users/<id>/edit/` | Admin |
| POST | `/api/users/<id>/password` | Admin |
| POST | `/api/users/<id>/delete/` | Admin |
| GET | `/api/branches` | Admin |
| GET | `/api/activity` | Admin |
| GET | `/api/stock` | Store manager |
| GET | `/api/stock/<product_id>` | Store manager |
| POST | `/api/stock/add` | Store manager |
| POST | `/api/stock/remove` | Store manager |
| GET | `/api/stock/movements` | Store manager |
| GET | `/api/products`, `/api/products/<product_id>` | Store manager |

</details>

<details>
<summary><b>Internal stock API (read only)</b></summary>

```http
GET /internal/stock?product_id=HB-LAP-1001
GET /internal/stock?branch_id=1
Authorization: Bearer <INTERNAL_SERVICE_TOKEN>
```

</details>

<details>
<summary><b>AI Service</b></summary>

```http
POST /api/ask
Content-Type: application/json

{ "question": "Which branch has HB-LAP-1001?" }
```

```json
{ "answer": "..." }
```

</details>

<details>
<summary><b>MCP tools</b></summary>

| Tool | What it returns |
|---|---|
| `list_products` | Products in the catalog |
| `get_product` | One product by SKU |
| `search_products` | Products that match a search |
| `get_product_stock` | How many units of a product each branch has |
| `get_branch_stock` | Products in stock in one branch (by name or ID), with the product name and quantity |

If a product isn't found, or the API times out or is down, the tool returns an error message so the agent can tell the customer.

</details>

## Database

Models are in `backend/backoffice/models.py` and the migrations are in `backend/backoffice/migrations/`.

```mermaid
erDiagram
    BRANCH |o--o{ USER : "has"
    BRANCH ||--o{ STOCK : "holds"
    BRANCH |o--o{ ACTIVITY_LOG : "records"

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
        string password_hash
        int branchID FK
        string role
        bool is_deleted
        datetime created_at
        datetime updated_at
    }
    STOCK {
        int id PK
        string product_id
        int branch_id FK
        int quantity
        datetime created_at
        datetime updated_at
    }
    ACTIVITY_LOG {
        int id PK
        string username
        string role
        string action
        string detail
        int branch_id FK
        string product_id
        int quantity
        int quantity_after
        datetime created_at
    }
```

A user's branch is optional in the table because the admin has no branch, but every store manager must have one. An activity log row can also have no branch, for admin actions like creating a user.

We also put these rules in the database as constraints:

- `role` can only be `admin` or `store_manager`
- the admin has no branch, a store manager must have one
- only the user called `admin` can have the admin role
- one stock row for each product in each branch, and `quantity >= 0`

## Testing

We test the 13 critical scenarios from the project. 8 are automated with `unittest` (stock and permission rules) and 5 are manual tests of the AI through Docker Compose. All 13 passed. The results and the questions we used are in [docs/testing.md](docs/testing.md).

Run the automated tests from the project root:

```bash
source .venv/bin/activate
pip install -r requirements.txt
python tests/test_backoffice.py
```

They use an in-memory SQLite database, so they don't touch your real data.

The MCP tools were also tested by hand over stdio (product list, product details, unknown product, Product API down). Those results are in [docs/testing.md](docs/testing.md) too.

## Technical decisions

| Decision | Reason |
|---|---|
| Flask | Small and simple, and we used it for all the services |
| SQLite with Flask-Migrate | No database server to set up, and we can change the schema without deleting the data |
| Sessions for the Backoffice | The pages are rendered on the server, so sessions were easier than JWT |
| Argon2id for passwords | It's slow and salted on purpose. SHA256 alone is too fast, so it's easy to brute force |
| Checks in the backend | Every route checks the role, the branch and if the user is deleted. The branch is taken from the session, not from the form |
| Product data only from the Product API | So product info lives in one place |
| REST and JSON | Each question is separate, so a normal request and response is enough. We didn't need WebSockets |
| Ollama with Qwen3 4B | Runs locally, no paid API |
| MCP over stdio | Gives the agent clear tools for products and stock |
| Internal stock API with a token | The AI can read the stock but can't change it |
| Jinja and plain JavaScript | Enough for our pages without a framework |
| One ActivityLog table | Used for both stock history and the admin log |

More details in [docs/decisions.md](docs/decisions.md) and [docs/mvp.md](docs/mvp.md).

## Project structure

```
HBntory/
├── backend/
│   ├── backoffice/            # auth, routes, models, seed
│   │   ├── migrations/
│   │   ├── app.py
│   │   ├── auth.py
│   │   ├── models.py
│   │   ├── pages.py
│   │   ├── routes.py
│   │   ├── seed.py
│   │   └── Dockerfile
│   ├── ai_service/            # Flask app and the Ollama agent
│   │   ├── agent.py
│   │   ├── app.py
│   │   └── Dockerfile
│   └── product_mcp_server/    # MCP tools
│       └── server.py
├── frontend/
│   ├── backoffice/            # Backoffice templates and static files
│   ├── client_web/            # customer website
│   └── design-system/         # shared CSS and theme
├── docs/
│   ├── api_contract.md
│   ├── decisions.md
│   ├── mvp.md
│   └── testing.md
├── tests/
│   └── test_backoffice.py
├── docker-compose.yml
├── requirements.txt
├── .env.example
└── README.md
```

## Known limitations

- SQLite doesn't handle many writes at the same time. It's fine for this project but not for production.
- The model runs on your own machine, so answers can be slow on a weak laptop.
- The answer shows up all at once, it isn't streamed.
- The assistant doesn't remember earlier questions.
- The stock tools only return products with quantity above zero. So for a branch with no stock and a branch that doesn't exist, the tool returns the same empty list, and the assistant can't always tell the two apart.
- No SSL (the project doesn't require it).
- Branches come from the seed script. There's no page to add or edit them.

## Future work

- Stream the AI answer so it shows up while it's being written
- Let the assistant remember earlier questions in the same chat
- Move from SQLite to PostgreSQL for more users at the same time

## Team

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/ShathaAlghamdi"><img src="https://github.com/ShathaAlghamdi.png" width="90" alt=""><br><b>Shatha Alghamdi</b></a>
    </td>
    <td align="center">
      <a href="https://github.com/renadfb88"><img src="https://github.com/renadfb88.png" width="90" alt=""><br><b>Renad</b></a>
    </td>
    <td align="center">
      <a href="https://github.com/aljoud02"><img src="https://github.com/aljoud02.png" width="90" alt=""><br><b>Aljoud</b></a>
    </td>
    <td align="center">
      <a href="https://github.com/lujainabdulmohsen"><img src="https://github.com/lujainabdulmohsen.png" width="90" alt=""><br><b>Lujain Alsultan</b></a>
    </td>
  </tr>
</table>
