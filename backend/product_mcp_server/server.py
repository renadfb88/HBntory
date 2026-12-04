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


@mcp.tool()
def list_products() -> dict:
    """List products from the external product catalog."""
    return fetch_products(
        "/api/v1/products",
        params={"limit": 100}
    )


@mcp.tool()
def get_product(product_id: str) -> dict:
    """Get product details using a product ID or SKU."""
    return fetch_products(
        f"/api/v1/products/{quote(product_id, safe='')}"
    )


if __name__ == "__main__":
    mcp.run(transport="stdio")
