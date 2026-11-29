"""Protected Profile Document Vault & Platform Admin KYC verification routes."""

from datetime import datetime
import os
import uuid
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_current_user, require_admin
from models import ChitGroup, Membership, User, UserDocument
from schemas import AdminVerifyUserRequest, DocumentResponse
from services.activity_service import push_notification, record_audit_log
from services.chit_service import KYC_DOC_TYPES, get_user_kyc_documents, require_complete_vault
from utils.security import DOCUMENT_MIME_TYPES, IMAGE_MIME_TYPES, read_and_validate_upload
from utils.storage import get_upload_subdir

router = APIRouter()

DOC_TYPES = set(KYC_DOC_TYPES)


def _can_access_user_documents(db: Session, requester: User, target_user_id: int) -> bool:
    """Only owner, Platform Admin, or a Leader whose applicant shared documents may read files."""
    if requester.id == target_user_id or requester.is_admin:
        return True

    shared_membership = (
        db.query(Membership)
        .join(ChitGroup, Membership.group_id == ChitGroup.id)
        .filter(
            Membership.user_id == target_user_id,
            Membership.docs_shared == True,
            Membership.status.in_(["pending", "approved"]),
            ChitGroup.organizer_id == requester.id,
        )
        .first()
    )
    return shared_membership is not None


def _can_access_profile_pic(db: Session, requester: User, target_user_id: int) -> bool:
    """Allow document viewers or fellow approved group members to render user avatars."""
    if _can_access_user_documents(db, requester, target_user_id):
        return True

    my_group_ids = [
        m.group_id
        for m in db.query(Membership)
        .filter(Membership.user_id == requester.id, Membership.status == "approved")
        .all()
    ]
    if not my_group_ids:
        return False

    return (
        db.query(Membership)
        .filter(
            Membership.user_id == target_user_id,
            Membership.group_id.in_(my_group_ids),
            Membership.status == "approved",
        )
        .first()
        is not None
    )


def _protected_file_response(file_path: str) -> FileResponse:
    return FileResponse(
        file_path,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/upload", response_model=DocumentResponse)
async def upload_document(
    doc_type: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload a KYC document to the Profile Vault; locked once submitted unless rejected."""
    if doc_type not in DOC_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"doc_type must be one of: {', '.join(sorted(DOC_TYPES))}",
        )

    old = (
        db.query(UserDocument)
        .filter(UserDocument.user_id == current_user.id, UserDocument.doc_type == doc_type)
        .first()
    )
    if old and old.status != "rejected":
        raise HTTPException(
            status_code=403,
            detail=f"{doc_type.replace('_', ' ').title()} is already uploaded and locked. You cannot replace it again.",
        )

    allowed_mimes = IMAGE_MIME_TYPES if doc_type == "profile_pic" else DOCUMENT_MIME_TYPES
    raw_bytes, _, ext = await read_and_validate_upload(file, allowed_mimes)

    if old:
        if old.file_path and os.path.exists(old.file_path):
            try:
                os.remove(old.file_path)
            except OSError:
                pass
        db.delete(old)

    subdir = "profile_pics" if doc_type == "profile_pic" else "documents"
    upload_dir = get_upload_subdir(subdir)
    unique_name = f"{current_user.id}_{doc_type}_{uuid.uuid4().hex[:8]}.{ext}"
    file_path = str(upload_dir / unique_name)
    with open(file_path, "wb") as handle:
        handle.write(raw_bytes)

    doc = UserDocument(
        user_id=current_user.id,
        doc_type=doc_type,
        file_path=file_path,
        file_name=file.filename or unique_name,
        status="pending",
        created_at=datetime.now(),
    )
    db.add(doc)

    if doc_type == "profile_pic":
        current_user.profile_pic_path = file_path
    if current_user.admin_verification_status in ("verified", "rejected"):
        current_user.is_verified = False
        current_user.admin_verification_status = "not_submitted"
        current_user.admin_remarks = None

    db.commit()
    db.refresh(doc)
    return doc


@router.get("/my", response_model=List[DocumentResponse])
def get_my_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List documents stored in the current user's Profile Vault."""
    return get_user_kyc_documents(db, current_user.id)


@router.get("/status")
def get_verification_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return Profile Document Vault completeness and Admin KYC review status."""
    docs = get_user_kyc_documents(db, current_user.id)
    doc_map = {
        doc.doc_type: {
            "id": doc.id,
            "file_name": doc.file_name,
            "status": doc.status,
            "remarks": doc.review_remarks,
            "created_at": doc.created_at.isoformat() if doc.created_at else None,
        }
        for doc in docs
    }

    if "profile_pic" not in doc_map and current_user.profile_pic_path and os.path.exists(current_user.profile_pic_path):
        doc_map["profile_pic"] = {
            "id": None,
            "file_name": os.path.basename(current_user.profile_pic_path),
            "status": "pending",
            "remarks": None,
            "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
        }

    uploaded_types = [doc_type for doc_type in KYC_DOC_TYPES if doc_type in doc_map]
    verified_types = [doc_type for doc_type in KYC_DOC_TYPES if doc_map.get(doc_type, {}).get("status") == "verified"]

    return {
        "is_fully_verified": bool(current_user.is_verified and current_user.admin_verification_status == "verified"),
        "admin_verification_status": current_user.admin_verification_status or "not_submitted",
        "admin_remarks": current_user.admin_remarks,
        "required_documents": list(KYC_DOC_TYPES),
        "uploaded": doc_map,
        "uploaded_count": len(uploaded_types),
        "verified_count": len(verified_types),
        "total_required": len(KYC_DOC_TYPES),
        "all_uploaded": len(uploaded_types) == len(KYC_DOC_TYPES),
    }


@router.post("/request-admin-verification")
def request_admin_verification(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit all 3 Profile Vault documents for Platform Admin review."""
    docs = require_complete_vault(db, current_user.id)

    if current_user.admin_verification_status == "verified" and current_user.is_verified:
        return {"message": "Your documents are already verified", "status": "verified"}

    for doc in docs:
        doc.status = "pending"
        doc.review_remarks = None

    current_user.admin_verification_status = "pending"
    current_user.is_verified = False
    current_user.admin_remarks = None

    admins = db.query(User).filter(User.is_admin == True).all()
    for admin_user in admins:
        push_notification(
            db,
            admin_user.id,
            "KYC Verification Request",
            f"{current_user.name} (@{current_user.username}) submitted KYC documents.",
            category="kyc",
            link="/admin",
        )

    db.commit()

    return {"message": "Documents submitted for Admin verification", "status": "pending"}


@router.get("/file/{doc_id}")
def get_secure_document_file(
    doc_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(get_current_user),
):
    """Serve a KYC file strictly to its owner, Platform Admin, or authorized Group Leader."""
    doc = db.query(UserDocument).filter(UserDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    if not _can_access_user_documents(db, requester, doc.user_id):
        raise HTTPException(status_code=403, detail="Unauthorized access to protected document")

    if not doc.file_path or not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="Document file not found on storage")

    return _protected_file_response(doc.file_path)


@router.get("/user/{target_user_id}/profile-pic")
def get_secure_profile_pic(
    target_user_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(get_current_user),
):
    """Serve a user's profile picture strictly to authorized viewers."""
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    if not _can_access_profile_pic(db, requester, target_user_id):
        raise HTTPException(status_code=403, detail="Unauthorized")

    pic_path = target.profile_pic_path
    if not pic_path or not os.path.exists(pic_path):
        doc = (
            db.query(UserDocument)
            .filter(UserDocument.user_id == target_user_id, UserDocument.doc_type == "profile_pic")
            .first()
        )
        pic_path = doc.file_path if doc else None

    if not pic_path or not os.path.exists(pic_path):
        raise HTTPException(status_code=404, detail="Profile picture not found")

    return _protected_file_response(pic_path)


# ── Platform Admin Review Endpoints ───────────────────────────────────────────


@router.get("/admin/pending-users")
def admin_list_verifications(
    status_filter: str = "pending",
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """ADMIN ONLY — List non-admin accounts filtered by KYC review state."""
    query = db.query(User).filter(User.is_admin == False)
    if status_filter in ("pending", "verified", "rejected"):
        query = query.filter(User.admin_verification_status == status_filter)
    elif status_filter != "all":
        query = query.filter(User.admin_verification_status != "not_submitted")

    users = query.order_by(User.id.desc()).all()
    requests = []
    for user in users:
        docs = get_user_kyc_documents(db, user.id)
        reviewer = db.query(User).filter(User.id == user.admin_reviewed_by).first() if user.admin_reviewed_by else None
        reviewed_at = user.admin_reviewed_at
        if not reviewed_at and docs:
            verified_dates = [doc.verified_at for doc in docs if doc.verified_at]
            if verified_dates:
                reviewed_at = max(verified_dates)

        requests.append(
            {
                "user_id": user.id,
                "name": user.name,
                "username": user.username,
                "phone": user.phone,
                "address": user.address,
                "upi_id": user.upi_id,
                "admin_verification_status": user.admin_verification_status,
                "admin_remarks": user.admin_remarks,
                "admin_reviewed_at": reviewed_at.isoformat() if reviewed_at else None,
                "admin_reviewed_by_name": reviewer.name if reviewer else "Platform Admin",
                "is_verified": user.is_verified,
                "account_status": user.account_status or "active",
                "hold_until": user.hold_until.isoformat() if user.hold_until else None,
                "hold_reason": user.hold_reason,
                "created_at": user.created_at.isoformat() if user.created_at else None,
                "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
                "documents": [
                    {"id": doc.id, "doc_type": doc.doc_type, "file_name": doc.file_name, "status": doc.status}
                    for doc in docs
                ],
            }
        )

    return {"requests": requests}


@router.post("/admin/verify-user/{target_user_id}")
def admin_verify_user(
    target_user_id: int,
    payload: AdminVerifyUserRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Approve or reject a user's KYC documents."""
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    docs = get_user_kyc_documents(db, target_user_id)
    now = datetime.now()
    target.admin_reviewed_at = now
    target.admin_reviewed_by = admin.id

    if payload.approved:
        present = {doc.doc_type for doc in docs}
        missing = [doc_type for doc_type in KYC_DOC_TYPES if doc_type not in present]
        if missing:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot approve: user missing documents ({', '.join(missing)})",
            )
        clean_remarks = (payload.remarks or "").strip() or None
        target.is_verified = True
        target.admin_verification_status = "verified"
        target.admin_remarks = clean_remarks
        for doc in docs:
            doc.status = "verified"
            doc.reviewed_by = admin.id
            doc.review_remarks = clean_remarks
            doc.verified_at = now
    else:
        clean_remarks = (payload.remarks or "").strip() or "Rejected. Please re-upload clear documents."
        target.is_verified = False
        target.admin_verification_status = "rejected"
        target.admin_remarks = clean_remarks
        for doc in docs:
            doc.status = "rejected"
            doc.reviewed_by = admin.id
            doc.review_remarks = clean_remarks
            doc.verified_at = None

    record_audit_log(
        db,
        admin,
        "USER_KYC_APPROVED" if payload.approved else "USER_KYC_REJECTED",
        "user",
        target.id,
        f"{target.name} (@{target.username})",
        clean_remarks or ("Verified" if payload.approved else "Rejected"),
    )
    push_notification(
        db,
        target.id,
        "KYC Approved" if payload.approved else "KYC Rejected",
        (
            "Your documents are verified. Group creation is enabled."
            if payload.approved
            else (clean_remarks or "Please re-upload clear documents.")
        ),
        category="kyc",
        link="/profile",
    )

    db.commit()
    return {
        "message": f"User {target.name} {'approved' if payload.approved else 'rejected'}",
        "admin_verification_status": target.admin_verification_status,
        "admin_reviewed_at": now.isoformat(),
        "is_verified": target.is_verified,
    }
