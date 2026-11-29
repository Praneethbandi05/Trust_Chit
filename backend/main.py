"""FastAPI application entrypoint for ChitFund Digital."""

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from config import ALLOWED_ORIGINS
from database import Base, engine, get_db
from routers import admin_extras, auctions, auth, contributions, documents, extras, groups, leader, users
from utils.migrations import ensure_schema_and_backfill
from utils.storage import get_upload_subdir

app = FastAPI(title="ChitFund Digital API", version="2.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=("*" not in ALLOWED_ORIGINS),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure local protected upload folders exist
for category in ("documents", "profile_pics", "screenshots", "payouts"):
    get_upload_subdir(category)

# Initialize tables and apply idempotent schema updates
Base.metadata.create_all(bind=engine)
ensure_schema_and_backfill(engine)

# Mount routers
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(users.router, prefix="/api/users", tags=["Users"])
app.include_router(documents.router, prefix="/api/documents", tags=["Documents"])
app.include_router(groups.router, prefix="/api/groups", tags=["Groups"])
app.include_router(leader.router, prefix="/api/groups", tags=["Leader Controls"])
app.include_router(contributions.router, prefix="/api/contributions", tags=["Contributions"])
app.include_router(auctions.router, prefix="/api/auctions", tags=["Auctions"])
app.include_router(admin_extras.router, prefix="/api/admin", tags=["Admin Management"])
app.include_router(extras.router, prefix="/api", tags=["Platform Extras"])


@app.get("/")
def root():
    """Return service banner."""
    return {"message": "ChitFund Digital API is running"}


@app.get("/health")
def health(db: Session = Depends(get_db)):
    """Verify database connectivity."""
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}")
