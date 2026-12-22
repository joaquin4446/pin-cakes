from datetime import UTC, datetime

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pwdlib import PasswordHash
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError

from app.api.dependencies import get_database
from app.core.config import Settings
from app.main import create_app

PASSWORD = "correct horse battery staple"


class FakeInsertResult:
    inserted_id = ObjectId()


class FakeUsers:
    def __init__(self):
        self.documents = []
        self.indexes = []

    async def create_index(self, keys, **kwargs):
        self.indexes.append((keys, kwargs))
        return kwargs["name"]

    async def insert_one(self, document):
        if any(item["email"] == document["email"] for item in self.documents):
            raise DuplicateKeyError("duplicate key")
        self.documents.append(document.copy())
        result = FakeInsertResult()
        result.inserted_id = ObjectId()
        return result


class FakeDatabase:
    def __init__(self):
        self.users = FakeUsers()

    def __getitem__(self, name):
        assert name == "users"
        return self.users


def make_client(database):
    app = create_app(Settings(environment="test", _env_file=None))
    app.dependency_overrides[get_database] = lambda: database
    return TestClient(app)


def payload(**overrides):
    return {
        "first_name": " Ada ",
        "last_name": "Lovelace",
        "email": " Ada.Lovelace@Example.COM ",
        "password": PASSWORD,
        "confirm_password": PASSWORD,
        **overrides,
    }


def test_register_persists_customer_with_argon2id_and_public_allowlist():
    database = FakeDatabase()
    with make_client(database) as client:
        response = client.post("/api/auth/register", json=payload())

    assert response.status_code == 201
    body = response.json()
    assert body["first_name"] == "Ada"
    assert body["email"] == "ada.lovelace@example.com"
    assert body["role"] == "CUSTOMER"
    assert body["email_verified"] is False
    assert body["is_active"] is True
    assert "password" not in body and "password_hash" not in body
    assert "confirm_password" not in body and "_id" not in body

    stored = database.users.documents[0]
    assert "confirm_password" not in stored
    assert "password" not in stored
    assert stored["email"] == "ada.lovelace@example.com"
    assert stored["password_hash"] != PASSWORD
    assert stored["password_hash"].startswith("$argon2id$")
    assert PasswordHash.recommended().verify(PASSWORD, stored["password_hash"])
    assert database.users.indexes[0][0] == [("email", 1)]
    assert database.users.indexes[0][1]["unique"] is True
    assert isinstance(stored["created_at"], datetime)
    assert stored["created_at"].tzinfo == UTC


@pytest.mark.parametrize(
    "overrides",
    [
        {"first_name": "  "},
        {"last_name": "x" * 81},
        {"email": "not-an-email"},
        {"password": "short"},
        {"password": PASSWORD, "confirm_password": "different password"},
        {"role": "ADMIN"},
        {"is_active": False},
    ],
)
def test_registration_rejects_invalid_fields_and_client_supplied_privileges(overrides):
    with make_client(FakeDatabase()) as client:
        response = client.post("/api/auth/register", json=payload(**overrides))
    assert response.status_code == 422
    assert PASSWORD not in response.text


def test_duplicate_email_is_409_even_with_case_and_whitespace_variants():
    database = FakeDatabase()
    with make_client(database) as client:
        first = client.post("/api/auth/register", json=payload())
        duplicate = client.post(
            "/api/auth/register",
            json=payload(email="ADA.LOVELACE@example.com"),
        )

    assert first.status_code == 201
    assert duplicate.status_code == 409
    assert len(database.users.documents) == 1
    assert "password_hash" not in duplicate.text


def test_database_failure_is_generic_503_and_health_remains_available():
    class FailingUsers(FakeUsers):
        async def create_index(self, *_args, **_kwargs):
            raise ServerSelectionTimeoutError("private mongo details")

    database = FakeDatabase()
    database.users = FailingUsers()
    with make_client(database) as client:
        response = client.post("/api/auth/register", json=payload())
        health = client.get("/api/health")

    assert response.status_code == 503
    assert response.json()["detail"] == "Registration service is temporarily unavailable"
    assert "private mongo details" not in response.text
    assert health.status_code == 200