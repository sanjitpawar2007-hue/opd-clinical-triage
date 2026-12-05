import atexit
import threading
from typing import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base SQLAlchemy declarative class."""


_pg_lock = threading.Lock()
_pg_server = None
_resolved_db_url: str | None = None
_engine: Engine | None = None
_SessionLocal: sessionmaker[Session] | None = None


def _normalize_postgres_url(url: str) -> str:
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg2://", 1)
    return url


def resolve_database_url() -> str:
    """Resolve external DATABASE_URL or start persistent local PostgreSQL via pgserver."""
    global _pg_server, _resolved_db_url
    if _resolved_db_url is not None:
        return _resolved_db_url

    with _pg_lock:
        if _resolved_db_url is not None:
            return _resolved_db_url

        settings = get_settings()
        raw_url = (settings.database_url or "").strip()

        if not raw_url or raw_url.startswith("pgserver://"):
            import time
            import pgserver
            from pgserver._commands import pg_ctl
            from pgserver.utils import PostmasterInfo, find_suitable_port

            settings.pgdata_dir.mkdir(parents=True, exist_ok=True)
            # On Windows, pgserver places its log file inside pgdata, which triggers a sharing
            # violation during PostgreSQL crash-recovery fsync if a previous process exited abruptly.
            # Pre-starting an already-initialized cluster with an external log avoids this lock completely.
            if (settings.pgdata_dir / "PG_VERSION").exists():
                pinfo = PostmasterInfo.read_from_pgdata(settings.pgdata_dir)
                if pinfo is None or not pinfo.is_running():
                    stale_log = settings.pgdata_dir / "log"
                    if stale_log.exists():
                        try:
                            stale_log.unlink()
                        except OSError:
                            pass
                    port = find_suitable_port("127.0.0.1")
                    ext_log = settings.pgdata_dir.parent / "pgserver_runtime.log"
                    pg_ctl(
                        [
                            "-w",
                            "-o",
                            '-h "127.0.0.1"',
                            "-o",
                            f"-p {port}",
                            "-l",
                            str(ext_log),
                            "start",
                        ],
                        pgdata=settings.pgdata_dir,
                        timeout=30,
                    )
                    for _ in range(30):
                        cur = PostmasterInfo.read_from_pgdata(settings.pgdata_dir)
                        if cur is not None and cur.is_running() and cur.status == "ready":
                            break
                        time.sleep(0.25)

            _pg_server = pgserver.get_server(str(settings.pgdata_dir))
            uri = _pg_server.get_uri()
            _resolved_db_url = _normalize_postgres_url(uri)
        else:
            _resolved_db_url = _normalize_postgres_url(raw_url)

        return _resolved_db_url


def get_engine() -> Engine:
    global _engine, _SessionLocal
    if _engine is None:
        url = resolve_database_url()
        connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
        pool_kwargs = {} if url.startswith("sqlite") else {"pool_pre_ping": True, "pool_size": 10, "max_overflow": 20}
        _engine = create_engine(url, connect_args=connect_args, **pool_kwargs)
        _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    if _SessionLocal is None:
        get_engine()
    assert _SessionLocal is not None
    return _SessionLocal


def get_db() -> Generator[Session, None, None]:
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def check_db_health() -> dict[str, str | bool]:
    try:
        engine = get_engine()
        with engine.connect() as conn:
            row = conn.execute(text("SELECT version()")).fetchone()
            version_str = str(row[0]) if row else "Connected"
        return {
            "connected": True,
            "dialect": engine.dialect.name,
            "server_version": version_str,
            "managed_pgserver": _pg_server is not None,
        }
    except Exception as exc:  # pragma: no cover - health diagnostic
        return {
            "connected": False,
            "dialect": "unknown",
            "server_version": str(exc),
            "managed_pgserver": _pg_server is not None,
        }


def shutdown_pg() -> None:
    global _pg_server, _engine, _SessionLocal, _resolved_db_url
    if _engine is not None:
        _engine.dispose()
        _engine = None
        _SessionLocal = None
    if _pg_server is not None:
        try:
            _pg_server.cleanup()
        except Exception:
            pass
        _pg_server = None
    _resolved_db_url = None


atexit.register(shutdown_pg)
