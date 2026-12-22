"""Password hashing helpers; plaintext values are never persisted."""

from pwdlib import PasswordHash

password_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Hash a plaintext password using pwdlib's recommended Argon2id settings."""
    return password_hasher.hash(password)