class NotFoundError(Exception):
    """A resource doesn't exist, or belongs to another user. The API maps this to 404."""

    def __init__(self, resource: str) -> None:
        super().__init__(f"{resource} not found")
        self.resource = resource


class InvalidInputError(Exception):
    """The request is well-formed but can't be acted on. The API maps this to 422."""


class ConflictError(Exception):
    """Valid input that the current state doesn't allow, e.g. a full kitchen. Maps to 409."""


class LimitReachedError(Exception):
    """The caller (or everyone together) used up a limit. The API maps this to 429."""

    def __init__(self, detail: str, retry_after_seconds: float) -> None:
        super().__init__(detail)
        self.retry_after_seconds = retry_after_seconds


class ServiceUnavailableError(Exception):
    """An upstream service we depend on can't answer right now. The API maps this to 503."""
