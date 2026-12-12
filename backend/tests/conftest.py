import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SESSION_SECRET", "test-only-session-secret-not-for-deployment")

from app.api.health import get_db
from app.db.session import Base
from app.core.login_throttle import reset_login_throttle
from app.main import app
from app import models as registered_models  # noqa: F401 - ensures all models are registered


@pytest.fixture
def client(tmp_path):
    reset_login_throttle()
    database_path = (tmp_path / "test.db").as_posix()
    engine = create_engine(f"sqlite:///{database_path}", connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            test_client.app.state.test_session_factory = TestingSessionLocal
            yield test_client
    finally:
        reset_login_throttle()
        app.dependency_overrides.clear()
        engine.dispose()


@pytest.fixture
def logged_in_client(client):
    response = client.post("/api/auth/login", json={"username": "demo", "password": "demo"})
    assert response.status_code == 200
    return client
