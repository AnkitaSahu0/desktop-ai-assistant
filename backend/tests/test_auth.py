import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.security import verify_password, get_password_hash, create_access_token, decode_token
from app.db.session import init_db


def test_security_utilities():
    raw_pwd = "SuperSecretPassword123!"
    hashed = get_password_hash(raw_pwd)
    assert verify_password(raw_pwd, hashed) is True
    assert verify_password("WrongPassword", hashed) is False

    token = create_access_token("test-user-123")
    payload = decode_token(token)
    assert payload is not None
    assert payload["sub"] == "test-user-123"
    assert payload["type"] == "access"


@pytest.mark.asyncio
async def test_auth_registration_and_login():
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Health check
        health_resp = await client.get("/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["status"] == "healthy"

        # 2. Register user
        register_payload = {
            "email": "developer@test.com",
            "username": "dev_test",
            "password": "Password123!"
        }
        reg_resp = await client.post("/api/auth/register", json=register_payload)
        assert reg_resp.status_code in [201, 400]  # 400 if already exists in sqlite
        if reg_resp.status_code == 201:
            data = reg_resp.json()
            assert "access_token" in data
            assert "refresh_token" in data
            assert data["user"]["email"] == "developer@test.com"

        # 3. Login
        login_resp = await client.post("/api/auth/login", json={
            "username_or_email": "dev_test",
            "password": "Password123!"
        })
        assert login_resp.status_code == 200
        login_data = login_resp.json()
        token = login_data["access_token"]
        refresh_token = login_data["refresh_token"]

        # 4. Fetch /me
        me_resp = await client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"}
        )
        assert me_resp.status_code == 200
        assert me_resp.json()["username"] == "dev_test"

        # 5. Token Refresh
        ref_resp = await client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
        assert ref_resp.status_code == 200
        assert "access_token" in ref_resp.json()
