# HBntory - API Contract

## 1. Overview

HBntory uses Flask for the Backoffice, AI Query Service,
and Client Web Interface.

The Backoffice uses server-side rendering, HTML forms,
and session-based authentication.

HTTP API communication uses REST and JSON.
The AI agent uses Ollama and communicates with the MCP Server
using the MCP protocol over STDIO.
The MCP Server accesses the external Product API and
the Internal Stock API.

## 2. Service Configuration

| Service | Port |
|---|---|
| Client Web | 3000 |
| Backoffice | 5000 |
| External Product API | 5001 |
| AI Query Service | 8000 |

The database uses SQLite and SQLAlchemy.

## 3. Backoffice Endpoints

### Authentication

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /auth/login | Public | Display login page |
| POST | /auth/login | Public | Authenticate a user |
| POST | /auth/logout | Authenticated | End user session |

#### POST /auth/login

Form fields:

| Field | Type | Required |
|---|---|---|
| username | String | Yes |
| password | String | Yes |

Successful authentication creates a session cookie
and redirects the user to the appropriate interface.

Invalid credentials or deleted accounts return 401.

#### POST /auth/logout

Clears the authenticated session and redirects
the user to the login page.

Public registration is not supported.

### User Management

All endpoints require admin authorization.

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/users | List active users |
| GET | /api/users/{id} | Retrieve an active user |
| POST | /api/users | Create a common user |
| POST | /api/users/{id}/edit/ | Update user information or branch |
| POST | /api/users/{id}/password | Change user password |
| POST | /api/users/{id}/delete/ | Soft-delete a user |

#### POST /api/users

JSON fields:

| Field | Type | Required |
|---|---|---|
| username | String | Yes |
| password | String | Yes |
| branchID | Integer | Yes |

#### POST /api/users/{id}/edit/

JSON fields:

| Field | Type | Required |
|---|---|---|
| username | String | No |
| branchID | Integer | No |

Supports partial updates.

#### POST /api/users/{id}/password

JSON fields:

| Field | Type | Required |
|---|---|---|
| password | String | Yes |

#### POST /api/users/{id}/delete/

Sets is_deleted to true without removing the database record.

#### Rules

- Only one administrator named admin is allowed.
- New accounts are assigned the store_manager role automatically.
- Common users must belong to exactly one existing branch.
- Usernames must be unique and non-empty.
- Passwords must be hashed using Argon2id before storage.
- Password hashes must never be displayed.
- Deleted users cannot authenticate or access protected routes.
- The admin account cannot be deleted or renamed.
- Additional admin accounts cannot be created.
- Existing stock records remain unchanged after user deletion.
- Successful user operations return JSON responses.
- Invalid branch ID values return 400.
- Nonexistent branches return 404.
- Duplicate usernames return 409.
- Invalid request fields return 400.
- Passwords must be non-empty.
- The admin account cannot be assigned to a branch
  or converted into a common user.

### Branches

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /api/branches | Admin | List existing branches |

Branch information is retrieved from the database
when rendering user creation and modification forms.

Branches are initialized through seed data.

The admin selects an existing branch when creating
or modifying a common user.

Branch creation, modification, and deletion are not supported.

### Stock Management

All endpoints require common user authorization.

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/stock | Display stock in the assigned branch |
| GET | /api/stock/{product_id} | Display available product quantity |
| POST | /api/stock/add | Add stock |
| POST | /api/stock/remove | Remove stock |

#### POST /api/stock/add

JSON fields:

| Field | Type | Required |
|---|---|---|
| product_id | String (SKU) | Yes |
| quantity | Integer | Yes |

#### POST /api/stock/remove

JSON fields:

| Field | Type | Required |
|---|---|---|
| product_id | String (SKU) | Yes |
| quantity | Integer | Yes |

#### Rules

- The interface displays the user's assigned branch.
- Requested quantities must be positive integers.
- Product IDs are validated against the external Product API when adding stock.
- Stock removal uses existing stock records in the assigned branch.
- The branch is determined from the authenticated user.
- Users cannot specify or manage another branch.
- Each branch and product pair has at most one stock record.
- Stock quantities cannot become negative.
- Stock updates must be atomic.
- Stock lists include existing records, including zero quantities.
- A missing stock record returns 404.
- Removing more than the available quantity returns 409.
- Unknown products return 404.
- Invalid quantities return 400.
- Admin users cannot access stock management endpoints.
- Successful stock updates return JSON responses.

### Product Integration

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /api/products | Store manager | List or search products |
| GET | /api/products/{product_id} | Store manager | Retrieve product details |

The Backoffice retrieves product information from
the external Product API using HTTP GET requests.

Product information is displayed in stock pages
and product selection forms.

Product details must not be stored in the local database.

Unknown products return 404.

External Product API connection failures return 503.

## 4. Internal Stock API

### GET /internal/stock

Access: Authorized internal services only.

Authentication:

Authorization: Bearer <service_token>

Optional query parameters:

| Parameter | Type | Description |
|---|---|---|
| product_id | String (SKU) | Filter stock by product |
| branch_id | Integer | Filter stock by branch |

Response (200):

```json
[
  {
    "branch_id": 1,
    "branch_name": "Branch A",
    "product_id": "HB-LAP-1001",
    "quantity": 10
  },
  {
    "branch_id": 2,
    "branch_name": "Branch B",
    "product_id": "HB-LAP-1001",
    "quantity": 4
  }
]
```

#### Rules

- The endpoint provides read-only stock access.
- A valid service token is required.
- Without filters, available stock across all branches is returned.
- When both filters are provided, both must match.
- Only positive stock quantities are returned.
- No matching stock returns an empty array.
- User information is not exposed.
- Stock modification is not allowed.

## 5. MCP Server

The MCP Server connects the AI agent to the external
Product API and the Internal Stock API.

| Tool | Input | Output |
|---|---|---|
| list_products | None | Product list |
| get_product | product_id (String/SKU) | Product details |
| search_products | query (String) | Matching products |
| get_product_stock | product_id (String/SKU) | Stock across branches |
| get_branch_stock | branch_id (Optional Integer), branch_name (Optional String) | Available branch stock |

#### Rules

- Product information comes from the external Product API.
- Product information is not stored locally.
- Stock information is retrieved from GET /internal/stock.
- Internal Stock API requests require a Bearer service token.
- All MCP tools provide read-only access.
- The MCP Server cannot modify stock or access user data.
- Stock API connection failures must return clear error information.
- Unknown products and connection failures must return
  clear error information.

Product details follow the external Product API.

The list_products tool requests up to 100 products and returns
selected fields: sku, name, category, brand, unit_price, and currency.

When a specific branch is requested, get_branch_stock enriches
available stock records with product_name by matching external
product SKUs. Product names are not stored in the local database.

A product name may be unavailable if its SKU is not included
in the retrieved product list.

## 6. AI Query Service

### POST /api/ask

Access: Public.

Content-Type: application/json

Request:

```json
{
  "question": "Which branch has product X?"
}
```

Response (200):

```json
{
  "answer": "Product X is available in Branch A."
}
```

### Supported Questions

- Product details.
- Product availability across branches.
- Available products in a specific branch.
- Branch recommendations for a shopping list
  with requested quantities.

### Rules

- Authentication is not required.
- The question must be a non-empty string.
- Each question is processed independently.
- Conversation history is not stored.
- Product information is retrieved through MCP tools.
- Stock information is retrieved through MCP tools.
- The AI agent does not access the database or Backoffice directly.
- Answers must be based on actual data.
- Unknown products and unsupported questions receive
  clear responses.
- Unavailable information must be reported.
- Invalid input returns 422.
- Service failures return 503 when an answer
  cannot be generated.

## 7. Authentication and Authorization

Backoffice authentication uses session cookies.

Internal service authentication uses a separate service token.

| Operation | Admin | Common User | Public |
|---|---|---|---|
| Login | Yes | Yes | Yes |
| Logout | Yes | Yes | No |
| Manage users | Yes | No | No |
| Manage stock | No | Own branch only | No |
| Ask AI questions | Yes | Yes | Yes |

The Internal Stock API is accessible only
to authorized internal services.

### Authorization Rules

- Authorization must be enforced by the backend.
- Protected routes verify the current user's identity,
  role, branch, and deletion status.
- Anonymous Backoffice requests redirect to the login page.
- Unauthorized operations return 403.
- Deleted users cannot access protected routes.
- Passwords must never be stored as plain text.
- State-changing HTML forms must use CSRF protection.
- Backoffice JSON requests that modify data send the CSRF token
  through the X-CSRFToken header.
- Session cookies must use HttpOnly and SameSite protection.
- The session must be cleared on logout.

## 8. Status Codes and Error Responses

| Status Code | Description |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 302 | Redirect to another page |
| 303 | Redirect after form submission |
| 400 | Malformed request |
| 401 | Invalid or missing authentication |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 409 | Duplicate username or insufficient stock |
| 422 | Invalid input |
| 500 | Internal server error |
| 502 | Invalid upstream service response |
| 503 | External service unavailable |

Backoffice page errors are displayed through HTML responses
with the appropriate HTTP status code.

Backoffice APIs use the following JSON structure:

```json
{
  "success": true,
  "message": "Operation completed",
  "data": null
}
```

Backoffice API errors use success: false with an appropriate HTTP status.

AI Query Service errors use the following JSON structure:

```json
{
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "The requested service is unavailable."
  }
}
```

| Error Code | HTTP Status |
|---|---|
| VALIDATION_ERROR | 422 |
| SERVICE_UNAVAILABLE | 503 |

Error responses must not expose passwords, tokens,
or sensitive internal information.

## 9. Client Web Interface API

### POST /api/ask

Service port: 3000.

Access: Public.

Content-Type: application/json

Request:

```json
{
  "question": "Which branch has product X?"
}
```

Response (200):

```json
{
  "status": "answered",
  "answer": "Product X is available in Branch A.",
  "products": [],
  "suggestions": [],
  "sources": []
}
```

#### Rules

- The Client Web forwards questions to the AI Query Service.
- Questions are trimmed and limited to the first 300 characters.
- The browser communicates with the Client Web endpoint rather
  than calling the AI Query Service directly.
- The response contains status, answer, products, suggestions,
  and sources.
- Product and source arrays are currently empty.

| Status | HTTP Status | Description |
|---|---|---|
| answered | 200 | Answer received |
| not_found | 200 | Answer matches a not-found phrase |
| error | 400 | Empty question or upstream validation error |
| unavailable | 503 | AI service failure or empty response |

## 10. Stock History and Activity Log

### GET /api/stock/movements

- Role: store_manager
- Returns stock movements for the user's branch.
- Fields: id, product_id, change, quantity, quantity_after, username, created_at.

### GET /api/activity

- Role: admin
- Returns system activity logs.
- Fields: id, username, role, action, detail, created_at.

Both endpoints are read-only and return records from newest to oldest.
