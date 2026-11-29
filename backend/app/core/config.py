import logging
import os
import re
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal, Self

from dotenv import dotenv_values
from pydantic import Field, ValidationError, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# "fake" streams a fixed answer without leaving the process: load tests only (D17).
LLM_PROVIDERS = ("openai", "gemini", "openrouter", "groq", "fake")
EMBEDDING_PROVIDER_CHOICES = ("auto", "openrouter", "openai", "gemini", "local", "none")
# memory_chunks.embedding is vector(1536) in the migrations.
VECTOR_DIMENSIONS = 1536
# Local (fastembed) models Sentiora knows, with their output size. A model
# can only be used when its size matches memory_chunks.embedding_local
# (LOCAL_VECTOR_DIMENSIONS); a different size needs a migration.
LOCAL_EMBEDDING_DIMENSIONS = {
    "nomic-ai/nomic-embed-text-v1.5-Q": 768,
    "nomic-ai/nomic-embed-text-v1.5": 768,
    "BAAI/bge-small-en-v1.5": 384,
}
# memory_chunks.embedding_local is vector(768) in the migrations.
LOCAL_VECTOR_DIMENSIONS = 768
BACKEND_DIR = Path(__file__).resolve().parents[2]
_OPENROUTER_MODEL_RE = re.compile(r"^[A-Za-z0-9._-]+/[A-Za-z0-9._:-]+$")

logger = logging.getLogger(__name__)

DEFAULT_JWT_SECRET_KEY = "DEV_SECRET_KEY_CHANGE_IN_PRODUCTION_SENTIORA_2026"
DEFAULT_DATABASE_URL = (
    "postgresql+psycopg://postgres:CHANGE_ME_LOCAL_DEV@127.0.0.1:5432/Sentiora"
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # Load shared values first, then local overrides; process env always wins.
        env_file=("../.env", ".env", "../.env.local", ".env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Sentiora Backend"
    app_environment: str = "development"
    app_version: str = "0.1.0"
    # "json" (one object per line) or "text". Unset: text in development,
    # json everywhere else.
    log_format: Literal["json", "text"] | None = None
    # Error tracking (Sentry) for the API and worker; off when unset.
    sentry_dsn: str | None = None
    # Share of requests traced for performance (0 = errors only).
    sentry_traces_sample_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    # Serve Prometheus metrics at /metrics (outside /api/, not proxied by nginx).
    metrics_enabled: bool = True
    # Accept the reserved example.com / example.dev sign-up domains. On only
    # in the test suite and the e2e stack; never in a real deployment.
    allow_test_email_domains: bool = False
    api_v1_prefix: str = "/api/v1"
    database_url: str = DEFAULT_DATABASE_URL
    # Connections each API or worker process keeps open, and how many more it may
    # open under load (SQLAlchemy's defaults). Tuned by the S9 load test (D17).
    db_pool_size: int = Field(default=5, ge=1, le=200)
    db_max_overflow: int = Field(default=10, ge=0, le=200)
    redis_url: str = "redis://127.0.0.1:6379/0"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    # Reverse proxies whose X-Forwarded-For header is trusted for client IPs
    # (rate limiting). Empty = ignore X-Forwarded-For entirely.
    trusted_proxy_ips: list[str] = Field(default_factory=list)
    # Reject request bodies larger than this (bytes) before parsing.
    max_request_body_bytes: int = 4 * 1024 * 1024
    # MUST be overridden via JWT_SECRET_KEY env var in staging/production.
    jwt_secret_key: str = DEFAULT_JWT_SECRET_KEY
    jwt_algorithm: str = "HS256"
    # Where links in emails point: the web app's public address.
    app_base_url: str = "http://localhost:5173"
    # Account emails (password reset) through Resend; none are sent unless both
    # are set. EMAIL_FROM is a sender Resend allows: "Sentiora <no-reply@...>".
    resend_api_key: str | None = None
    email_from: str | None = None
    # New accounts must enter an emailed code before they can sign in (D26).
    require_email_verification: bool = False
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    llm_provider: str = "openai"
    # Embedding provider for semantic search:
    # "auto" | "openrouter" | "openai" | "gemini" | "local" | "none".
    # "local" embeds on this machine's CPU (fastembed) and needs no key or
    # network once the model is downloaded; its vectors go in embedding_local.
    # "auto" uses OpenRouter when an OpenRouter key is set; otherwise it follows
    # LLM_PROVIDER (openai/gemini), then the first configured embedding key.
    embedding_provider: str = "auto"
    # Embedding model for the chosen provider. Empty = the provider default
    # (openrouter: openai/text-embedding-3-small). Changing it requires the
    # embedding backfill: queries only match chunks embedded with this model.
    embedding_model: str | None = None
    openrouter_embedding_model: str = "openai/text-embedding-3-small"
    # Model for EMBEDDING_PROVIDER=local (see LOCAL_EMBEDDING_DIMENSIONS);
    # chosen by the S3 eval (quantized nomic-embed-text-v1.5). Changing it
    # requires the embedding backfill with --force.
    local_embedding_model: str = "nomic-ai/nomic-embed-text-v1.5-Q"
    # Where local model files are stored; a relative path is under backend/.
    model_cache_dir: str = ".models"
    openai_api_key: str | None = None
    openai_embedding_model: str = "text-embedding-3-small"
    openai_chat_model: str = "gpt-4o-mini"
    gemini_api_key: str | None = None
    # Must support EMBEDDING_DIMENSIONS output (text-embedding-004 caps at 768).
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_chat_model: str = "gemini-2.5-flash"
    # Groq (OpenAI-compatible, chat only): a fast backup in development (D11).
    groq_api_key: str | None = None
    groq_chat_model: str = "openai/gpt-oss-120b"
    # OpenRouter keys: OPENROUTER_API_KEY and/or OPENROUTER_API_KEY_1..N (any
    # count, auto-detected from the environment and .env files). Ask and
    # embeddings rotate across all of them; use openrouter_keys() to read them.
    openrouter_api_key: str | None = None
    openrouter_chat_model: str = "anthropic/claude-haiku-4.5"
    # Comma-separated OpenRouter models tried in order when the chat model is
    # unavailable (sent as OpenRouter's `models` fallback list).
    openrouter_fallback_models: str = ""
    # Kept as a field for older .env files; any OPENROUTER_API_KEY_N works.
    openrouter_api_key_2: str | None = None
    # Numbered keys found at startup (OPENROUTER_API_KEY_<n>), by number.
    openrouter_numbered_keys: dict[int, str] = Field(default_factory=dict, exclude=True)
    # A key that fails with an out-of-credit, auth or rate-limit error is skipped
    # for this long, doubling on each further failure up to the maximum.
    llm_key_cooldown_seconds: int = Field(default=300, ge=1)
    llm_cooldown_max_seconds: int = Field(default=3600, ge=1)
    # At most this many backends (keys) are tried for one model call.
    llm_max_attempts: int = Field(default=4, ge=1, le=20)
    # Most an answer waits for its first token, across every key it tries.
    # One-piece responses (Gemini, POST /chat, the follow-up rewrite) must finish
    # within it; Gemini's SDK also sends it as the server-side deadline.
    llm_chat_timeout_seconds: float = Field(default=10, gt=0, le=120)
    # Per-key limit for the structured answer-metadata call.
    llm_meta_timeout_seconds: float = Field(default=8, gt=0, le=120)
    # Per-request limit for embedding calls (capture and question embeddings).
    embedding_timeout_seconds: float = Field(default=10, gt=0, le=120)
    # RAG retrieval tuning
    rag_top_k: int = 15
    # Chunks handed to the model per question (summary questions take up to 8).
    rag_final_k: int = 6
    # Candidates fetched from each retrieval leg (vector, full-text) before fusion.
    rag_candidates: int = 30
    # Cross-encoder that re-orders the fused candidates (fastembed, on CPU);
    # "none" turns reranking off. Downloaded into MODEL_CACHE_DIR once.
    # Chosen by the S4 eval (owner, 2026-11-21).
    reranker_model: str = "jinaai/jina-reranker-v1-tiny-en"
    # Enrichment (summary, key points, question bank) per user per day (UTC);
    # protects AI cost. Saves over the cap stay searchable, just not enriched.
    enrich_daily_limit: int = Field(default=50, ge=0)
    # Chat model for enrichment. Empty = each configured provider's chat model
    # (LLM_PROVIDER first); set a cheaper one of the primary provider here.
    enrich_model: str = ""
    # Ask v3 (S6). "instant": answer quoted from the user's saves, no AI call;
    # "ai": the written AI answer (v2 behaviour, for rollback). A request's
    # answer_mode overrides it.
    ask_default_mode: Literal["instant", "ai"] = "instant"
    # Version of the privacy notice users accept at sign-up (D10). Changing it
    # asks every signed-in user to accept the new text before AI features.
    privacy_notice_version: str = "2026-11-20"
    # Reranker score a sentence needs to be quoted in an instant answer. Below
    # it for every sentence, the question counts as not covered by the saves.
    rag_extract_min_score: float = 0.0
    # AI answers running at once across every API process (Redis semaphore);
    # past it a request gets AI_BUSY with a retry time.
    llm_max_concurrent: int = Field(default=10, ge=1, le=1000)
    # How long an answer is reused for the same question, scope and library.
    answer_cache_ttl_seconds: int = Field(default=86400, ge=0)
    # Fused candidates the reranker scores; the rest are dropped. Each costs
    # ~25 ms of CPU on every question (S4: 10 -> p95 ~0.32 s, 20 -> ~0.61 s).
    rag_rerank_candidates: int = Field(default=10, ge=1, le=100)
    # Cosine similarity a vector hit needs to count as relevant. When no hit
    # clears it and no full-text hit matches, the question is "not covered".
    rag_min_similarity: float = Field(default=0.25, ge=0.0, le=1.0)
    # Reranker veto (D16): a keyword-only candidate the cross-encoder scores
    # below this is dropped. Chosen by the S8 eval with the jina reranker;
    # unset (or a reranker that is off) turns the veto off.
    rag_rerank_min_score: float | None = -0.6
    # Cosine similarity a stored enrichment question needs for its chunk to join
    # the question-bank leg (D14). Question-to-question scores run lower than
    # question-to-passage ones with the local model; 0.55 let unrelated
    # questions through in the S6 eval.
    rag_question_min_similarity: float = Field(default=0.60, ge=0.0, le=1.0)
    # MMR trade-off between relevance (1.0) and diversity (0.0).
    rag_mmr_lambda: float = Field(default=0.7, ge=0.0, le=1.0)
    # At most this many chunks from one memory, unless the question is scoped
    # to that memory or asks for a summary.
    rag_max_chunks_per_memory: int = 2
    # When only one memory matches, up to this many of its chunks are used.
    rag_single_memory_chunks: int = 4
    # "Which sources mention X" answers: a meaning-only hit must be at least
    # this close (cosine distance) to be listed as mentioning X.
    rag_strong_distance: float = 0.4
    # Maximum total characters of retrieved chunk content sent to the LLM.
    # Keeps prompt size predictable and within token budget.
    rag_max_context_chars: int = 12000
    # Output budget for Ask answers. Sized for structured multi-point
    # explanations without encouraging rambling dumps.
    rag_max_output_tokens: int = 900
    embedding_dimensions: int = 1536
    rate_limit_login_per_minute: int = 10
    rate_limit_register_per_minute: int = 5
    rate_limit_chat_per_minute: int = 20
    rate_limit_chat_per_user_per_minute: int = 10
    rate_limit_refresh_per_minute: int = 30
    rate_limit_search_per_user_per_minute: int = 30
    failed_login_max_attempts: int = 5
    failed_login_base_backoff_seconds: int = 2
    failed_login_max_backoff_seconds: int = 60

    @field_validator("cors_origins", "trusted_proxy_ips", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> list[str]:
        if value is None:
            return []
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(origin).strip() for origin in value if str(origin).strip()]
        return []

    @model_validator(mode="after")
    def collect_numbered_openrouter_keys(self) -> Self:
        if not self.openrouter_numbered_keys:
            self.openrouter_numbered_keys = _numbered_env_keys(
                "OPENROUTER_API_KEY_", self.model_config.get("env_file")
            )
        return self

    @model_validator(mode="after")
    def validate_ai_settings(self) -> Self:
        problems: list[str] = []
        if self.llm_provider.strip().lower() not in LLM_PROVIDERS:
            problems.append(
                f"LLM_PROVIDER={self.llm_provider!r} must be one of {', '.join(LLM_PROVIDERS)}"
            )
        if self.embedding_provider.strip().lower() not in EMBEDDING_PROVIDER_CHOICES:
            problems.append(
                f"EMBEDDING_PROVIDER={self.embedding_provider!r} must be one of "
                f"{', '.join(EMBEDDING_PROVIDER_CHOICES)}"
            )
        local_dims = LOCAL_EMBEDDING_DIMENSIONS.get(self.local_embedding_model)
        if local_dims is None:
            problems.append(
                f"LOCAL_EMBEDDING_MODEL={self.local_embedding_model!r} must be one of "
                f"{', '.join(LOCAL_EMBEDDING_DIMENSIONS)}"
            )
        elif local_dims != LOCAL_VECTOR_DIMENSIONS:
            problems.append(
                f"LOCAL_EMBEDDING_MODEL={self.local_embedding_model!r} makes "
                f"{local_dims}-dimension vectors but memory_chunks.embedding_local "
                f"is vector({LOCAL_VECTOR_DIMENSIONS}); it needs a migration"
            )
        if self.embedding_dimensions != VECTOR_DIMENSIONS:
            problems.append(
                f"EMBEDDING_DIMENSIONS must be {VECTOR_DIMENSIONS}: memory_chunks.embedding "
                f"is vector({VECTOR_DIMENSIONS})"
            )
        for model in [self.openrouter_chat_model, *openrouter_fallback_list(self)]:
            if not _OPENROUTER_MODEL_RE.match(model):
                problems.append(
                    f"OpenRouter model {model!r} must look like 'vendor/model' "
                    "(OPENROUTER_CHAT_MODEL, OPENROUTER_FALLBACK_MODELS)"
                )
        if (
            self.llm_provider.strip().lower() == "fake"
            and self.app_environment.strip().lower() == "production"
        ):
            problems.append(
                "LLM_PROVIDER=fake is for load tests only and is refused when "
                "APP_ENVIRONMENT=production (D17)"
            )
        if self.llm_cooldown_max_seconds < self.llm_key_cooldown_seconds:
            problems.append(
                "LLM_COOLDOWN_MAX_SECONDS must be >= LLM_KEY_COOLDOWN_SECONDS"
            )
        if problems:
            raise ValueError("; ".join(problems))
        return self

    @property
    def email_enabled(self) -> bool:
        return bool((self.resend_api_key or "").strip() and (self.email_from or "").strip())

    @property
    def model_cache_path(self) -> Path:
        path = Path(self.model_cache_dir)
        return path if path.is_absolute() else BACKEND_DIR / path

    @property
    def effective_log_format(self) -> str:
        if self.log_format:
            return self.log_format
        return "text" if self.app_environment == "development" else "json"

    @model_validator(mode="after")
    def validate_non_development_secrets(self) -> Self:
        if self.app_environment != "development":
            if not self.jwt_secret_key or not self.jwt_secret_key.strip():
                raise ValueError(
                    "jwt_secret_key cannot be empty when app_environment is not 'development'"
                )
            if self.jwt_secret_key == DEFAULT_JWT_SECRET_KEY:
                raise ValueError(
                    "jwt_secret_key must be set via JWT_SECRET_KEY when "
                    "app_environment is not 'development'"
                )
            if len(self.jwt_secret_key) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be at least 32 characters when "
                    "app_environment is not 'development'"
                )
            if "*" in self.cors_origins:
                raise ValueError(
                    "CORS_ORIGINS must list explicit origins (no '*') when "
                    "app_environment is not 'development'"
                )
        if (
            self.app_environment.strip().lower() == "production"
            and self.require_email_verification
            and not self.email_enabled
        ):
            raise ValueError(
                "REQUIRE_EMAIL_VERIFICATION needs RESEND_API_KEY and EMAIL_FROM in production: "
                "nobody could receive a code"
            )
        if self.app_environment.strip().lower() == "production" and self.email_enabled:
            base = self.app_base_url.strip().lower()
            if not base.startswith("https://") or "localhost" in base:
                raise ValueError(
                    "APP_BASE_URL must be the public https:// address of the web app "
                    "when emails are on in production"
                )
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    try:
        return Settings()
    except ValidationError as exc:
        # One readable line per problem instead of a pydantic traceback.
        lines = []
        for error in exc.errors():
            field = ".".join(str(part) for part in error["loc"]).upper() or "SETTINGS"
            message = str(error["msg"]).removeprefix("Value error, ")
            lines.append(
                f"  - {field}: {message}" if error["loc"] else f"  - {message}"
            )
        print(
            "Invalid Sentiora backend configuration:\n" + "\n".join(lines),
            file=sys.stderr,
        )
        raise SystemExit(2) from None


def openrouter_keys(settings: Any) -> list[str]:
    """Every configured OpenRouter key, de-duplicated, in a stable order.

    OPENROUTER_API_KEY first, then OPENROUTER_API_KEY_1..N by number.
    ``OPENROUTER_API_KEY_2`` also arrives through its legacy field, which wins
    over the scanned value so tests and overrides of the field apply.
    """
    numbered = dict(getattr(settings, "openrouter_numbered_keys", None) or {})
    legacy_second = getattr(settings, "openrouter_api_key_2", None)
    if legacy_second is not None:
        numbered[2] = legacy_second
    ordered = [getattr(settings, "openrouter_api_key", None)] + [
        numbered[n] for n in sorted(numbered)
    ]
    return [key for key in dict.fromkeys(k.strip() for k in ordered if k and k.strip())]


def openrouter_fallback_list(settings: Any) -> list[str]:
    """``OPENROUTER_FALLBACK_MODELS`` as a list (comma-separated in the env)."""
    raw = getattr(settings, "openrouter_fallback_models", None) or ""
    if isinstance(raw, list):
        return [str(m).strip() for m in raw if str(m).strip()]
    return [m.strip() for m in str(raw).split(",") if m.strip()]


def _numbered_env_keys(prefix: str, env_files: object) -> dict[int, str]:
    """``PREFIX<n>`` values from .env files, overridden by the process environment."""
    pattern = re.compile(rf"^{re.escape(prefix)}(\d+)$")
    found: dict[int, str] = {}
    files = (
        env_files
        if isinstance(env_files, list | tuple)
        else [env_files]
        if env_files
        else []
    )
    for name in files:
        path = Path(str(name))
        if path.is_file():
            for key, value in dotenv_values(path).items():
                match = pattern.match(key)
                if match and value is not None:
                    found[int(match.group(1))] = value
    for key, value in os.environ.items():
        match = pattern.match(key)
        if match:
            found[int(match.group(1))] = value
    return {n: v.strip() for n, v in found.items() if v and v.strip()}
