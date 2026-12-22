from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Any

from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies import get_database
from app.core.config import Settings
from app.core.passwords import hash_password
from app.main import create_app


class FakeCollection:
    def __init__(self) -> None:
        self.documents: list[dict[str, Any]] = []
        self.indexes: list[tuple[Any, dict[str, Any]]] = []

    async def create_index(self, keys: Any, **kwargs: Any) -> str:
        self.indexes.append((keys, kwargs))
        return kwargs.get("name", "index")

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        for document in self.documents:
            matched = True
            for key, value in query.items():
                actual = document.get(key)
                if isinstance(value, dict) and "$gt" in value:
                    matched = actual is not None and actual > value["$gt"]
                else:
                    matched = actual == value
                if not matched:
                    break
            if matched:
                return document.copy()
        return None

    async def insert_one(self, document: dict[str, Any]) -> Any:
        stored = {"_id": ObjectId(), **document}
        self.documents.append(stored)
        return type("InsertResult", (), {"inserted_id": stored["_id"]})()

    async def delete_one(self, query: dict[str, Any]) -> Any:
        before = len(self.documents)
        self.documents = [item for item in self.documents if item.get("token_hash") != query.get("token_hash")]
        return type("DeleteResult", (), {"deleted_count": before - len(self.documents)})()

    async def delete_many(self, query: dict[str, Any]) -> Any:
        keys = query.get("_id", {}).get("$in", [])
        before = len(self.documents)
        self.documents = [item for item in self.documents if item.get("_id") not in keys]
        return type("DeleteResult", (), {"deleted_count": before - len(self.documents)})()

    async def update_one(self, query: dict[str, Any], update: dict[str, Any]) -> Any:
        for item in self.documents:
            if item.get("_id") == query.get("_id"):
                item.update(update.get("$set", {}))
                break
        return type("UpdateResult", (), {"modified_count": 1})()

    async def find_one_and_update(self, query: dict[str, Any], update: Any, **kwargs: Any) -> dict[str, Any]:
        key = query["_id"]
        record = next((item for item in self.documents if item.get("_id") == key), None)
        now = datetime.now(UTC)
        if record is None:
            record = {"_id": key, "count": 1, "window_started_at": now}
            self.documents.append(record)
        elif record["window_started_at"] + timedelta(minutes=15) <= now:
            record.update(count=1, window_started_at=now)
        else:
            record["count"] += 1
        record["expires_at"] = now + timedelta(minutes=15)
        return record.copy()


class FailingCollection(FakeCollection):
    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        raise TimeoutError("simulated database outage")


class FakeDatabase:
    def __init__(self) -> None:
        self.collections = {name: FakeCollection() for name in ("users", "sessions", "auth_rate_limits")}

    def __getitem__(self, name: str) -> FakeCollection:
        return self.collections[name]


def setup_client() -> tuple[TestClient, FakeDatabase, dict[str, Any]]:
    database = FakeDatabase()
    user_id = ObjectId()
    user = {
        "_id": user_id,
        "first_name": "Ada",
        "last_name": "Lovelace",
        "email": "ada@example.com",
        "password_hash": hash_password("correct horse battery staple"),
        "role": "CUSTOMER",
        "email_verified": False,
        "is_active": True,
    }
    database["users"].documents.append(user)

    async def find_user(query: dict[str, Any]) -> dict[str, Any] | None:
        for document in database["users"].documents:
            if all(document.get(key) == value for key, value in query.items()):
                return document.copy()
        return None

    database["users"].find_one = find_user  # type: ignore[method-assign]
    app = create_app(Settings(environment="test", _env_file=None))
    app.dependency_overrides[get_database] = lambda: database
    return TestClient(app), database, user


ORIGIN = "http://localhost:3000"


def test_login_me_and_logout_revoke_session_and_rotate_csrf() -> None:
    client, database, user = setup_client()
    with client:
        login = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": " ADA@example.com ", "password": "correct horse battery staple"},
        )
        assert login.status_code == 200
        assert login.json()["role"] == "CUSTOMER"
        assert login.json()["email_verified"] is False
        assert "password_hash" not in login.text
        assert client.cookies.get("pin_cakes_session")
        assert "httponly" in login.headers["set-cookie"].lower()
        assert "samesite=lax" in login.headers["set-cookie"].lower()
        assert "secure" not in login.headers["set-cookie"].lower()

        token = client.cookies.get("pin_cakes_session")
        stored = database["sessions"].documents[0]
        assert stored["token_hash"] == hashlib.sha256(token.encode()).hexdigest()
        assert token not in str(stored)
        assert login.json()["csrf_token"] not in str(stored)
        assert stored["user_id"] == user["_id"]
        assert stored["expires_at"] > datetime.now(UTC)

        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["id"] == str(user["_id"])
        csrf = me.json()["csrf_token"]
        assert csrf != login.json()["csrf_token"]

        no_csrf = client.post("/api/auth/logout", headers={"Origin": ORIGIN})
        assert no_csrf.status_code == 403
        bad_csrf = client.post(
            "/api/auth/logout",
            headers={"Origin": ORIGIN, "X-CSRF-Token": "incorrect-token"},
        )
        assert bad_csrf.status_code == 403
        bad_origin = client.post(
            "/api/auth/logout",
            headers={"Origin": "https://evil.example", "X-CSRF-Token": csrf},
        )
        assert bad_origin.status_code == 403
        logout = client.post(
            "/api/auth/logout", headers={"Origin": ORIGIN, "X-CSRF-Token": csrf}
        )
        assert logout.status_code == 204
        assert database["sessions"].documents == []
        assert client.get("/api/auth/me").status_code == 401


def test_login_rejects_bad_origin_and_invalid_credentials_generically() -> None:
    client, _database, _user = setup_client()
    with client:
        bad_origin = client.post(
            "/api/auth/login",
            headers={"Origin": "https://evil.example"},
            json={"email": "ada@example.com", "password": "bad password"},
        )
        invalid = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "missing@example.com", "password": "bad password"},
        )
    assert bad_origin.status_code == 403
    assert invalid.status_code == 401
    assert invalid.json()["detail"] == "Invalid email or password"


def test_login_rate_limit_is_shared_and_returns_retry_after() -> None:
    client, database, _user = setup_client()
    with client:
        for _ in range(5):
            response = client.post(
                "/api/auth/login",
                headers={"Origin": ORIGIN},
                json={"email": "ada@example.com", "password": "wrong password value"},
            )
            assert response.status_code == 401
        limited = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) > 0
    assert database["auth_rate_limits"].documents


def test_login_requires_origin_even_when_cors_is_not_involved() -> None:
    client, _database, _user = setup_client()
    with client:
        response = client.post(
            "/api/auth/login",
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
    assert response.status_code == 403


def test_current_identity_rejects_expired_session_and_inactive_user() -> None:
    client, database, user = setup_client()
    with client:
        login = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert login.status_code == 200
        session = database["sessions"].documents[0]
        session["expires_at"] = datetime.now(UTC) - timedelta(seconds=1)
        assert client.get("/api/auth/me").status_code == 401

        session["expires_at"] = datetime.now(UTC) + timedelta(minutes=1)
        user["is_active"] = False
        database["users"].documents[0]["is_active"] = False
        assert client.get("/api/auth/me").status_code == 401


def test_current_identity_returns_503_when_mongo_is_unavailable() -> None:
    client, database, _user = setup_client()
    with client:
        login = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert login.status_code == 200
        database.collections["sessions"] = FailingCollection()
        response = client.get("/api/auth/me")
    assert response.status_code == 503
    assert response.headers["retry-after"] == "5"


def test_fixed_rate_limit_window_resets_after_expiry() -> None:
    client, database, _user = setup_client()
    with client:
        for _ in range(5):
            assert client.post(
                "/api/auth/login",
                headers={"Origin": ORIGIN},
                json={"email": "ada@example.com", "password": "wrong password value"},
            ).status_code == 401
        # Move the fake records beyond the window; the next request starts a fresh window.
        for record in database["auth_rate_limits"].documents:
            record["window_started_at"] -= timedelta(minutes=16)
        response = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
    assert response.status_code == 200


def test_unknown_role_cannot_authenticate() -> None:
    client, _database, user = setup_client()
    user["role"] = "GODMODE"
    with client:
        response = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"
