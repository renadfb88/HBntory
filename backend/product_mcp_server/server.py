import os
from urllib.parse import quote

import httpx
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("HBntory Product MCP")

PRODUCT_API_URL = os.getenv(
    "PRODUCT_API_URL", "http://localhost:5001"
).rstrip("/")


def fetch_products(path, params=None):
    try:
        response = httpx.get(
            f"{PRODUCT_API_URL}{path}",
            params=params,
            timeout=5.0
        )

        if response.status_code == 404:
            raise ValueError("Product not found")

        response.raise_for_status()
        return response.json()

    except httpx.TimeoutException:
        raise RuntimeError("Product API request timed out")

    except httpx.HTTPError:
        raise RuntimeError("Product API is unavailable")
    


KEEP = ("sku", "name", "category", "brand", "unit_price", "currency")

def slim(data):
    items = data.get("results", []) if isinstance(data, dict) else data
    return {"results": [{k: p.get(k) for k in KEEP} for p in items]}

@mcp.tool()
def list_products() -> dict:

    """List products from the external product catalog."""
    return slim(fetch_products(
        "/api/v1/products",
        params={"limit": 100})
        )

      
    

@mcp.tool()
def get_product(product_id: str) -> dict:
    """Get product details using a product ID or SKU."""
    return fetch_products(
        f"/api/v1/products/{quote(product_id, safe='')}"
    )



BACKOFFICE_URL = os.getenv(
    "BACKOFFICE_URL", "http://localhost:5000"
).rstrip("/")


def fetch_stock(params=None):
    token = os.getenv("INTERNAL_SERVICE_TOKEN")

    if not token:
        raise RuntimeError("Service token is not configured")

    try:
        response = httpx.get(
            f"{BACKOFFICE_URL}/internal/stock",
            params=params,
            headers={"Authorization": f"Bearer {token}"},
            timeout=5.0
        )
        response.raise_for_status()
        return response.json()

    except httpx.TimeoutException:
        raise RuntimeError("Stock API request timed out")
    except httpx.HTTPError:
        raise RuntimeError("Stock API is unavailable")


@mcp.tool()
def get_product_stock(product_id: str) -> list:
    """Get available stock across branches using a product SKU."""
    return fetch_stock({"product_id": product_id})


@mcp.tool()
def get_branch_stock(
    branch_id: int | None = None,
    branch_name: str | None = None
) -> list:
    """Get available stock by branch name or branch ID."""

    params = {}

    if branch_id is not None:
        params["branch_id"] = branch_id

    stocks = fetch_stock(params)

    if branch_name is not None:
        name = branch_name.strip().casefold()

        stocks = [
            stock for stock in stocks
            if stock["branch_name"].casefold() == name
        ]

    if stocks and (branch_name is not None or branch_id is not None):
        products = list_products()["results"]
        names = {p["sku"]: p["name"] for p in products}

        for stock in stocks:
            stock["product_name"] = names.get(stock["product_id"])

    return stocks


@mcp.tool()
def search_products(query: str) -> dict:
    """Search products by name or singular keyword, such as laptop instead of laptops."""
    return fetch_products(
        "/api/v1/products/search",
        params={"q": query}
    )


if __name__ == "__main__":
    mcp.run(transport="stdio")
