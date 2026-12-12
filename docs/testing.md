# Testing

## Testing Strategy

- Automated tests: 8
- Manual tests: 5
- Total scenarios: 13

## How to Run the Tests

From the project root, activate the virtual environment
and install the required dependencies:

```bash
source .venv/bin/activate
pip install -r requirements.txt
python tests/test_backoffice.py
```

The automated tests use an isolated in-memory SQLite database
and do not modify the application's database.

## Automated Tests

Framework: Python unittest
Database: SQLite in-memory

| ID | Test Scenario | Actual Result | Status |
|---|---|---|---|
| TC-01 | Common user adds valid stock | Quantity increased from 10 to 15 | PASS |
| TC-02 | Common user removes valid stock | Quantity decreased from 10 to 7 | PASS |
| TC-03 | Common user cannot remove more stock than available | HTTP 409, quantity unchanged | PASS |
| TC-04 | Common user cannot operate on another branch | Other branch stock remained unchanged | PASS |
| TC-05 | Admin can create a common user | Store manager created successfully | PASS |
| TC-06 | Admin can soft-delete a user | User marked as deleted | PASS |
| TC-07 | Deleted user cannot log in | HTTP 401, no authenticated session | PASS |
| TC-08 | Admin cannot manage stock | HTTP 403 for add and remove operations | PASS |

### Execution Result

    Ran 8 tests in 0.290s
    OK

The automated tests use an isolated database, test sessions,
and mocked product validation. CSRF protection is not tested.

## Manual Tests

Environment: Docker Compose

| ID | Test Scenario | Actual Result | Status |
|---|---|---|---|
| TC-09 | Product details are obtained from the external API | Product details matched the external API response | PASS |
| TC-10 | AI can answer where a product is available | Malqa District and Olaya District identified correctly | PASS |
| TC-11 | AI can answer what products are available in a branch | All 20 products and quantities matched the database | PASS |
| TC-12 | AI gives a clear response for unknown products | Product XYZ-999 reported as unavailable in the catalog | PASS |
| TC-13 | AI gives a clear response when information is unavailable | Battery life correctly reported as unavailable | PASS |

## Manual Test Queries

TC-09: Give me details about product HB-LAP-1001.

TC-10: Which branches have HB-LAP-1001 in stock?

TC-11: What products are available in Malqa District?

TC-12: Give me details about product XYZ-999.

TC-13: What is the battery life of HB-LAP-1001?

## Task 4 - MCP Manual Tests

The MCP tools were tested directly through an MCP client
over STDIO.

| ID | Test Scenario | Actual Result | Status |
|---|---|---|---|
| MCP-01 | Product listing | Product list retrieved successfully | PASS |
| MCP-02 | Product detail lookup | HB-LAP-1001 details retrieved successfully | PASS |
| MCP-03 | Invalid product identifier | Product not found (HTTP 404) | PASS |
| MCP-04 | Product API failure | Product API is unavailable | PASS |

The API failure was simulated using an unreachable
Product API URL without stopping the actual service.

## Task 5 - Additional AI Tests

| ID | Test Scenario | Actual Result | Status |
|---|---|---|---|
| AI-01 | Shopping list across multiple branches | Recommended 10 units from Malqa and 5 from Olaya, matching available stock | PASS |
| AI-02 | Out-of-scope question | Rejected the question and clarified the supported scope | PASS |

### Test Queries

AI-01: I need 15 units of HB-LAP-1001. Which branches
should I visit and how many units should I buy from each branch?

AI-02: What is the capital of France?

These six additional tests are separate from the
13 critical scenarios required by Task 7.

## Summary

- Passed: 13
- Failed: 0
- Success rate: 100%

All 13 critical scenarios passed under the tested conditions.

## Overall Test Results

- Task 7 critical scenarios: 13/13 passed.
- Task 4 MCP manual tests: 4/4 passed.
- Task 5 additional AI tests: 2/2 passed.
- Total: 19/19 passed.
- Failed: 0.
- Success rate: 100% under the tested conditions.
