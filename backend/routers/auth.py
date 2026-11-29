"""Authentication routes: registration, username/password login, and active session info."""

from datetime import datetime
import re
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_current_user
from models import User, UserDocument
from schemas import ChangePasswordRequest, LoginRequest, TokenResponse, UserResponse
from services.chit_service import enforce_account_active, find_user_by_phone, serialize_user
from utils.jwt import create_access_token
from utils.phone import clean_phone_number
from utils.security import IMAGE_MIME_TYPES, hash_password, read_and_validate_upload, verify_password
from utils.storage import get_upload_subdir

router = APIRouter()


@router.post("/register", response_model=TokenResponse)
async def register(
    name: str = Form(...),
    mobile: str = Form(...),
    username: str = Form(...),
    password: str = Form(...),
    address: str = Form(...),
    profile_pic: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Register a new user and store their profile photo in the Profile Document Vault."""
    clean_name = name.strip()
    clean_username = username.strip().lower()
    clean_address = address.strip()
    digits = re.sub(r"\D", "", mobile)

    if len(clean_name) < 2:
        raise HTTPException(status_code=400, detail="Full name is required")
    if not re.match(r"^[a-z0-9_.]{3,40}$", clean_username):
        raise HTTPException(
            status_code=400,
            detail="Username must be 3-40 characters (letters, numbers, underscore, or dot)",
        )
    if len(digits) < 10:
        raise HTTPException(status_code=400, detail="Enter a valid 10-digit mobile number")
    if len(clean_address) < 2:
        raise HTTPException(status_code=400, detail="Address / city is required")

    if db.query(User).filter(User.username == clean_username).first():
        raise HTTPException(status_code=400, detail="Username is already taken")
    if find_user_by_phone(db, mobile):
        raise HTTPException(status_code=400, detail="Mobile number is already registered")

    pic_bytes, _, ext = await read_and_validate_upload(profile_pic, IMAGE_MIME_TYPES)
    password_hash = hash_password(password)
    now = datetime.now()

    user = User(
        name=clean_name,
        username=clean_username,
        password_hash=password_hash,
        phone=clean_phone_number(mobile),
        address=clean_address,
        is_admin=False,
        is_verified=False,
        admin_verification_status="not_submitted",
        last_login_at=now,
        created_at=now,
    )
    db.add(user)
    db.flush()

    upload_dir = get_upload_subdir("profile_pics")
    unique_name = f"{user.id}_profile_pic_{uuid.uuid4().hex[:8]}.{ext}"
    file_path = str(upload_dir / unique_name)
    with open(file_path, "wb") as handle:
        handle.write(pic_bytes)

    user.profile_pic_path = file_path
    db.add(
        UserDocument(
            user_id=user.id,
            doc_type="profile_pic",
            file_path=file_path,
            file_name=profile_pic.filename or unique_name,
            status="pending",
            created_at=now,
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token({"user_id": user.id, "username": user.username})
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        name=user.name,
        username=user.username,
        is_admin=bool(user.is_admin),
        is_verified=bool(user.is_verified),
        admin_verification_status=user.admin_verification_status,
    )


@router.post("/login", response_model=TokenResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate an account with username and password."""
    clean_username = request.username.strip().lower()
    user = db.query(User).filter(User.username == clean_username).first()

    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    enforce_account_active(db, user)
    user.last_login_at = datetime.now()
    db.commit()

    token = create_access_token({"user_id": user.id, "username": user.username})
    return TokenResponse(
        access_token=token,
        user_id=user.id,
        name=user.name,
        username=user.username or "",
        is_admin=bool(user.is_admin),
        is_verified=bool(user.is_verified),
        admin_verification_status=user.admin_verification_status or "not_submitted",
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the authenticated user's profile."""
    return serialize_user(current_user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Allow an authenticated user to change their own password."""
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully"}
