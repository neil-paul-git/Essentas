import logging
import math

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from app.api.v1 import api_router
from app.core.config import get_settings
from app.services.errors import (
    ConflictError,
    InvalidInputError,
    LimitReachedError,
    NotFoundError,
    ServiceUnavailableError,
)

# FastAPI parses a JSON body before it checks the login, and parsed JSON can take 20 times
# its size in memory. Without a cap, one large anonymous request could use up the whole
# instance. Our biggest real body is about 1 KB; a photo upload route can set its own
# max_body_size.
MAX_BODY_BYTES = 64 * 1024


async def _not_found_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(exc)})


async def _invalid_input_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, content={"detail": str(exc)}
    )


async def _conflict_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_409_CONFLICT, content={"detail": str(exc)})


async def _limit_handler(request: Request, exc: LimitReachedError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": str(exc)},
        headers={"Retry-After": str(math.ceil(exc.retry_after_seconds))},
    )


async def _unavailable_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": str(exc)},
        headers={"Retry-After": "60"},
    )


def _configure_logging() -> None:
    """Send our own INFO logs to stderr, which Cloud Run collects.

    Uvicorn only sets up its own loggers. Without this, `app.*` loggers fall back to
    Python's default of WARNING and up, so every logger.info call was silently dropped.
    """
    app_logger = logging.getLogger("app")
    app_logger.setLevel(logging.INFO)
    if not app_logger.handlers:  # create_app can run more than once (tests)
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
        app_logger.addHandler(handler)


def create_app() -> FastAPI:
    _configure_logging()
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name, version=settings.app_version, max_body_size=MAX_BODY_BYTES
    )
    app.include_router(api_router, prefix="/api/v1")
    # Services raise these domain errors; the handlers turn them into HTTP responses,
    # so routes stay thin and services don't know about HTTP.
    app.add_exception_handler(NotFoundError, _not_found_handler)
    app.add_exception_handler(InvalidInputError, _invalid_input_handler)
    app.add_exception_handler(ConflictError, _conflict_handler)
    app.add_exception_handler(LimitReachedError, _limit_handler)
    app.add_exception_handler(ServiceUnavailableError, _unavailable_handler)
    return app


app = create_app()
