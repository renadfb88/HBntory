# Backoffice (Flask + SQLAlchemy), port 5000
# Build context is the repo root (see docker-compose.yml)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# app.py loads templates from ../../frontend/backoffice, so keep the repo layout
COPY backend/backoffice backend/backoffice
COPY frontend/backoffice frontend/backoffice
COPY frontend/design-system frontend/design-system

WORKDIR /app/backend/backoffice
EXPOSE 5000

# Apply migrations, then start the server on all interfaces
CMD ["sh", "-c", "flask --app app db upgrade && flask --app app run --host 0.0.0.0 --port 5000"]
