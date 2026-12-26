from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from bson import ObjectId
from fastapi import Depends
from fastapi.testclient import TestClient

from app.api.dependencies import get_database, require_roles
from app.core.config import Settings
from app.core.passwords import DUMMY_PASSWORD_HASH, hash_password
from app.main import create_app
from app.repositories.sessions import csrf_token_for_session, login_rate_key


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
        if "user_id" in query:
            record = next(
                (item for item in self.documents if item.get("user_id") == query["user_id"]),
                None,
            )
            now = update["$set"]["updated_at"]
            if record is None:
                record = {"_id": ObjectId(), "user_id": query["user_id"]}
                self.documents.append(record)
                record.update(update.get("$setOnInsert", {}))
            record.update(update["$set"])
            return record.copy()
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
        return self.collections.setdefault(name, FakeCollection())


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
AdminUserDep = Annotated[dict[str, Any], Depends(require_roles("ADMIN"))]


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
        assert stored["csrf_hash"] == hashlib.sha256(login.json()["csrf_token"].encode()).hexdigest()
        assert stored["user_id"] == user["_id"]
        assert stored["expires_at"] > datetime.now(UTC)

        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["id"] == str(user["_id"])
        csrf = me.json()["csrf_token"]
        assert csrf == login.json()["csrf_token"]
        assert client.get("/api/auth/me").json()["csrf_token"] == csrf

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


def test_test_session_uses_separate_cookie_and_is_selected_only_by_test_marker() -> None:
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
    settings = Settings(
        environment="test",
        test_order_api_enabled=True,
        mongodb_database="pin_cakes_orders_test",
        test_order_allowed_origins=["http://127.0.0.1:3001"],
        cors_origins=["http://localhost:3000"],
        _env_file=None,
    )
    app = create_app(settings)
    app.dependency_overrides[get_database] = lambda: database
    from fastapi.testclient import TestClient

    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        test_headers = {"Origin": "http://127.0.0.1:3001", "X-PinCakes-Test-Session": "true"}
        test_login = client.post(
            "/api/auth/login",
            headers=test_headers,
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert test_login.status_code == 200
        assert "pin_cakes_test_session=" in test_login.headers["set-cookie"]
        assert "pin_cakes_session=" not in test_login.headers["set-cookie"]
        test_token = client.cookies.get("pin_cakes_test_session")
        assert test_token
        assert client.get("/api/auth/me", headers=test_headers).status_code == 200
        rejected_test_origin = client.post(
            "/api/auth/login",
            headers={"Origin": "http://localhost:3000", "X-PinCakes-Test-Session": "true"},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert rejected_test_origin.status_code == 403

        regular_me = client.get("/api/auth/me", headers={"Origin": "http://127.0.0.1:3001"})
        assert regular_me.status_code == 404
        regular_login = client.post(
            "/api/auth/login",
            headers={"Origin": "http://127.0.0.1:3001"},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert regular_login.status_code == 404
        regular_register = client.post(
            "/api/auth/register",
            headers={"Origin": "http://127.0.0.1:3001"},
            json={
                "first_name": "Grace",
                "last_name": "Hopper",
                "email": "grace@example.com",
                "password": "correct horse battery staple",
                "confirm_password": "correct horse battery staple",
            },
        )
        assert regular_register.status_code == 404
        assert not any(item.get("email") == "grace@example.com" for item in database["users"].documents)

        logout = client.post(
            "/api/auth/logout",
            headers={**test_headers, "X-CSRF-Token": test_login.json()["csrf_token"]},
        )
        assert logout.status_code == 204
        assert "pin_cakes_test_session" in logout.headers.get("set-cookie", "")
        assert "Max-Age=0" in logout.headers["set-cookie"]
        assert client.get("/api/auth/me", headers=test_headers).status_code == 401
        assert client.get("/api/auth/me", headers={"Origin": "http://127.0.0.1:3001"}).status_code == 404


def test_customer_profile_is_private_persistent_and_csrf_protected() -> None:
    client, database, user = setup_client()
    with client:
        login = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert login.status_code == 200
        csrf = login.json()["csrf_token"]

        empty = client.get("/api/customers/me/profile")
        assert empty.status_code == 200
        assert empty.json() == {"phone": None, "created_at": None, "updated_at": None}
        assert database["customer_profiles"].documents == []

        unauthorized = client.patch(
            "/api/customers/me/profile", json={"phone": "+1 415 555 0132"},
            headers={"Origin": ORIGIN},
        )
        assert unauthorized.status_code == 403
        bad_origin = client.patch(
            "/api/customers/me/profile", json={"phone": "+1 415 555 0132"},
            headers={"Origin": "https://evil.example", "X-CSRF-Token": csrf},
        )
        assert bad_origin.status_code == 403
        saved = client.patch(
            "/api/customers/me/profile", json={"phone": "  +1 (415) 555-0132  "},
            headers={"Origin": ORIGIN, "X-CSRF-Token": csrf},
        )
        assert saved.status_code == 200
        assert saved.json()["phone"] == "+1 (415) 555-0132"
        created_at = saved.json()["created_at"]
        profile = database["customer_profiles"].documents[0]
        assert profile["user_id"] == user["_id"]
        assert profile["created_at"].isoformat() == created_at.replace("Z", "+00:00")
        assert "password_hash" not in saved.text
        assert "user_id" not in saved.json()

        invalid = client.patch(
            "/api/customers/me/profile", json={"phone": "123abc456"},
            headers={"Origin": ORIGIN, "X-CSRF-Token": csrf},
        )
        forbidden = client.patch(
            "/api/customers/me/profile", json={"phone": "+14155550132", "user_id": str(ObjectId())},
            headers={"Origin": ORIGIN, "X-CSRF-Token": csrf},
        )
        assert invalid.status_code == 422
        assert forbidden.status_code == 422

        cleared = client.patch(
            "/api/customers/me/profile", json={"phone": "   "},
            headers={"Origin": ORIGIN, "X-CSRF-Token": csrf},
        )
        assert cleared.status_code == 200
        assert cleared.json()["phone"] is None
        assert cleared.json()["created_at"] == created_at
        assert len(database["customer_profiles"].documents) == 1


def test_customer_profile_requires_customer_role_and_session() -> None:
    client, database, user = setup_client()
    with client:
        assert client.get("/api/customers/me/profile").status_code == 401
        user["role"] = "EMPLOYEE"
        login = client.post(
            "/api/auth/login", headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert login.status_code == 200
        assert client.get("/api/customers/me/profile").status_code == 403
        assert database["customer_profiles"].documents == []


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


def test_successful_login_clears_account_budget_but_keeps_ip_budget() -> None:
    client, database, _user = setup_client()
    account_key = login_rate_key("account", "ada@example.com")
    ip_key = login_rate_key("ip", "testclient")
    with client:
        for _ in range(2):
            assert client.post(
                "/api/auth/login",
                headers={"Origin": ORIGIN},
                json={"email": "ada@example.com", "password": "bad password value"},
            ).status_code == 401
        response = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
    assert response.status_code == 200
    records = {record["_id"]: record for record in database["auth_rate_limits"].documents}
    assert account_key not in records
    assert records[ip_key]["count"] == 2


def test_failed_attempt_account_counter_is_shared_across_ip_dimensions() -> None:
    client, database, _user = setup_client()
    with client:
        # A number of bad attempts to one account consumes its account budget.
        for _ in range(5):
            assert client.post(
                "/api/auth/login",
                headers={"Origin": ORIGIN},
                json={"email": "ada@example.com", "password": "bad password value"},
            ).status_code == 401
        # The next request is rejected before credential verification.
        response = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
    assert response.status_code == 429
    account_key = login_rate_key("account", "ada@example.com")
    assert any(record["_id"] == account_key for record in database["auth_rate_limits"].documents)


def test_unknown_account_uses_valid_dummy_argon2_hash(monkeypatch) -> None:
    client, _database, _user = setup_client()
    verified_hashes: list[str] = []

    def verify(password: str, password_hash: str) -> bool:
        verified_hashes.append(password_hash)
        return False

    monkeypatch.setattr("app.api.routes.auth.verify_password", verify)
    with client:
        response = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "missing@example.com", "password": "a long enough password"},
        )
    assert response.status_code == 401
    assert verified_hashes == [DUMMY_PASSWORD_HASH]
    assert DUMMY_PASSWORD_HASH.startswith("$argon2")


def test_csrf_token_is_bound_to_session_secret() -> None:
    first = csrf_token_for_session("session-secret-one")
    assert first == csrf_token_for_session("session-secret-one")
    assert first != csrf_token_for_session("session-secret-two")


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


def test_current_identity_reflects_role_changes_from_database() -> None:
    client, database, user = setup_client()
    @client.app.get("/api/test/admin-only")
    async def admin_only(current_user: AdminUserDep) -> dict:
        return {"id": str(current_user["_id"]), "role": current_user["role"]}

    with client:
        login = client.post(
            "/api/auth/login",
            headers={"Origin": ORIGIN},
            json={"email": "ada@example.com", "password": "correct horse battery staple"},
        )
        assert login.status_code == 200
        assert client.get("/api/test/admin-only").status_code == 403
        user["role"] = "EMPLOYEE"
        database["users"].documents[0]["role"] = "EMPLOYEE"
        assert client.get("/api/test/admin-only").status_code == 403
        user["role"] = "ADMIN"
        database["users"].documents[0]["role"] = "ADMIN"
        authorized = client.get("/api/test/admin-only")
        current = client.get("/api/auth/me")
    assert authorized.status_code == 200
    assert authorized.json()["role"] == "ADMIN"
    assert current.status_code == 200
    assert current.json()["role"] == "ADMIN"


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
