from fastapi import Request
from pymongo.asynchronous.database import AsyncDatabase


def get_database(request: Request) -> AsyncDatabase:
    """Return the app-owned database; tests can override this dependency."""
    return request.app.state.database
