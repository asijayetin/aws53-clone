from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./data/route53.db"
    frontend_origin: str = "http://localhost:3000"
    session_secret: str = Field(min_length=32)
    demo_username: str = "demo"
    demo_password: str = "demo"
    session_https_only: bool = False
    session_max_age_seconds: int = 43_200

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()

