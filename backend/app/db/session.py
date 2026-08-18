import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Optional
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession, AsyncEngine
from app.core.config import settings
from app.db.models import Base

logger = logging.getLogger(__name__)


class DatabaseManager:
    def __init__(self):
        self.engine: Optional[AsyncEngine] = None
        self.session_factory: Optional[async_sessionmaker[AsyncSession]] = None
        self._is_initialized = False

    def configure(self, db_url: str):
        is_sqlite = db_url.startswith("sqlite")
        engine_kwargs = {"echo": False, "future": True}
        if not is_sqlite:
            engine_kwargs.update({
                "pool_size": 20,
                "max_overflow": 10,
                "pool_pre_ping": True,
            })
        self.engine = create_async_engine(db_url, **engine_kwargs)
        self.session_factory = async_sessionmaker(
            bind=self.engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autocommit=False,
            autoflush=False
        )

    async def initialize(self) -> None:
        if self._is_initialized:
            return
        
        # 1. Try primary PostgreSQL database URL
        try:
            self.configure(settings.DATABASE_URL)
            assert self.engine is not None
            async with self.engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            self._is_initialized = True
            logger.info("Database initialized successfully with primary URL.")
            return
        except Exception as exc:
            logger.warning(
                f"Failed to connect to primary DB ({settings.DATABASE_URL}): {exc}. "
                f"Falling back to local SQLite ({settings.SQLITE_FALLBACK_URL}) for zero-friction local execution."
            )

        # 2. Fallback to SQLite
        try:
            self.configure(settings.SQLITE_FALLBACK_URL)
            assert self.engine is not None
            async with self.engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            self._is_initialized = True
            logger.info("Database initialized successfully with SQLite fallback.")
        except Exception as exc:
            logger.error(f"Fatal: Failed to initialize SQLite fallback: {exc}")
            raise

    @asynccontextmanager
    async def get_session(self) -> AsyncGenerator[AsyncSession, None]:
        if not self.session_factory:
            await self.initialize()
        assert self.session_factory is not None
        async with self.session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise
            finally:
                await session.close()


db_manager = DatabaseManager()


async def init_db() -> None:
    await db_manager.initialize()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency for yielding async database sessions."""
    async with db_manager.get_session() as session:
        yield session
