# Client Web (public pages), port 3000
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY frontend/client_web frontend/client_web
COPY frontend/design-system frontend/design-system

WORKDIR /app/frontend/client_web
EXPOSE 3000

CMD ["flask", "--app", "app", "run", "--host", "0.0.0.0", "--port", "3000"]
