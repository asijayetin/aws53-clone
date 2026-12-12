from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy import event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def _database_url() -> str:
    url = make_url(get_settings().database_url)
    if url.get_backend_name() == "sqlite" and url.database not in (None, ":memory:"):
        database_path = Path(url.database)
        if not database_path.is_absolute():
            database_path = Path(__file__).resolve().parents[2] / database_path
        database_path.parent.mkdir(parents=True, exist_ok=True)
        return url.set(database=str(database_path)).render_as_string(hide_password=False)
    return url.render_as_string(hide_password=False)


engine = create_engine(
    _database_url(),
    connect_args={"check_same_thread": False} if get_settings().database_url.startswith("sqlite") else {},
    pool_pre_ping=True,
)

if engine.dialect.name == "sqlite":
    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(connection, _record) -> None:
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

