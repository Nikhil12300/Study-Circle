import uuid
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    decode_access_token,
    generate_refresh_token,
    hash_token,
)
from app.schemas.user import UserCreate
from app.schemas.auth import LoginRequest, TokenResponse


def test_password_hashing():
    raw_password = "SecurePassword123!"
    hashed = get_password_hash(raw_password)
    assert hashed != raw_password
    assert verify_password(raw_password, hashed) is True
    assert verify_password("WrongPassword", hashed) is False


def test_jwt_token_generation_and_decoding():
    user_id = str(uuid.uuid4())
    token = create_access_token(subject=user_id, extra_claims={"roles": ["super_admin"]})
    assert isinstance(token, str)

    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == user_id
    assert "super_admin" in payload["roles"]


def test_refresh_token_hashing():
    raw_token = generate_refresh_token()
    assert len(raw_token) > 30

    hashed = hash_token(raw_token)
    assert len(hashed) == 64
    assert hash_token(raw_token) == hashed


def test_user_create_validation():
    user_payload = UserCreate(
        full_name="Alice Smith",
        email="alice@example.com",
        phone="+919876543210",
        password="Password@123",
    )
    assert user_payload.full_name == "Alice Smith"
    assert user_payload.email == "alice@example.com"
