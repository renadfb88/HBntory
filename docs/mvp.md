# HBntory - MVP

## Objective

Build an inventory management system that allows staff
to manage branch stock and customers to query product
information and availability using an AI assistant.

## Core Features

### Backoffice
- Session-based authentication.
- Role-based access control.
- Admin user management and branch assignment.
- Password management and soft deletion.
- Branch-specific stock management.
- Stock addition, removal and quantity validation.

### Database
- Users, branches and stock records.
- Branch-level stock isolation.
- Product references using external SKUs.
- Prevention of negative stock quantities.

### Product API and MCP Server
- Retrieve product lists and details.
- Search products.
- Retrieve stock availability across branches.
- Handle unavailable products and service errors.

### AI Query Service
- Answer product-related questions.
- Check product availability across branches.
- List products available in a specific branch.
- Process shopping lists with requested quantities.
- Recommend one or multiple branches.
- Reject out-of-scope questions.

### Client Web Interface
- Submit natural language questions.
- Display AI-generated responses.
- Provide loading and error states.

## Additional Features
- Stock movement history.
- Administrative activity log.

## Out of Scope
- Payments and order processing.
- Supplier management.
- Public user registration.
- Product catalog management.
- Production deployment.

## Acceptance Criteria
- Users can only perform authorized operations.
- Stock quantities remain accurate.
- Product information comes from the external API.
- AI responses use actual product and stock data.
- All system components communicate successfully.

## Implementation Priorities

1. Database schema and initial data.
2. Authentication and authorization.
3. Backoffice user and stock management.
4. External Product API and MCP integration.
5. AI Query Service.
6. Client Web Interface.
7. Integration testing and documentation.

## Stretch Goals

Stock movement history and activity logging are optional
features and do not replace any core MVP requirements.
