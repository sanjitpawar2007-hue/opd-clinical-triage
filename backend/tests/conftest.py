import os
from pathlib import Path
import shutil
import tempfile

import pytest
from fastapi.testclient import TestClient

# Point tests to an isolated temporary PostgreSQL pgserver cluster before importing app modules
_TEST_PG_DIR = Path(tempfile.mkdtemp(prefix="hc01_pgtest_"))
os.environ["DATABASE_URL"] = "pgserver://local"
os.environ["PGDATA_DIR"] = str(_TEST_PG_DIR)
os.environ["JWT_SECRET_KEY"] = "pytest-hc01-test-secret-key-minimum-32-bytes"

from app.core.database import Base, get_engine, get_session_factory, shutdown_pg  # noqa: E402
from app.db.seed import seed_database  # noqa: E402
from app.main import app  # noqa: E402
from app.services.ml_model import load_models  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def setup_test_postgres():
    engine = get_engine()
    Base.metadata.create_all(bind=engine)
    load_models()
    sf = get_session_factory()
    with sf() as db:
        seed_database(db)
    yield
    shutdown_pg()
    shutil.rmtree(_TEST_PG_DIR, ignore_errors=True)


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture()
def db_session():
    sf = get_session_factory()
    db = sf()
    try:
        yield db
    finally:
        db.close()


def _login_headers(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def admin_headers() -> dict[str, str]:
    with TestClient(app) as c:
        return _login_headers(c, "admin", "Admin@OPD2026")


@pytest.fixture(scope="session")
def nurse_headers() -> dict[str, str]:
    with TestClient(app) as c:
        return _login_headers(c, "nurse", "Nurse@OPD2026")
