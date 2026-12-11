# AI Query Service (Flask + MCP client), port 8000
# The Product MCP Server runs inside this container over stdio (agent.py starts it).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ai_service backend/ai_service
COPY backend/product_mcp_server backend/product_mcp_server

WORKDIR /app/backend/ai_service
EXPOSE 8000

CMD ["flask", "--app", "app", "run", "--host", "0.0.0.0", "--port", "8000"]
