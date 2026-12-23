"""Password hashing helpers; plaintext values are never persisted."""

from pwdlib import PasswordHash
from pwdlib.exceptions import HashVerificationError, UnknownHashError

password_hasher = PasswordHash.recommended()
# A valid Argon2 hash ensures unknown accounts take the same expensive
# verification path as existing accounts.
DUMMY_PASSWORD_HASH = password_hasher.hash("pin-cakes-nonexistent-account-dummy")


def hash_password(password: str) -> str:
    """Hash a plaintext password using pwdlib's recommended Argon2id settings."""
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a password against its stored hash."""
    try:
        return password_hasher.verify(password, password_hash)
    except (HashVerificationError, UnknownHashError, ValueError, TypeError):
        return False