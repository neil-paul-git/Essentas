# Container image for Cloud Run. Build context is backend/ (see docs/deployment.md).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /srv

# Installs the dependencies from pyproject.toml, plus the app with its FoodKeeper JSON.
COPY pyproject.toml ./
COPY app ./app
RUN pip install .

# Don't run as root inside the container.
RUN useradd --create-home appuser
USER appuser

# Cloud Run tells the container which port to listen on via $PORT (8080 by default).
# Shell form so ${PORT} is expanded; exec so uvicorn receives Cloud Run's stop signal.
CMD exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}
