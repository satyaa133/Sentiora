from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session as DBSession

from app.api.deps import get_current_user, get_db
from app.core.rate_limit import (
    limit_forgot_password,
    limit_login,
    limit_password_check,
    limit_refresh,
    limit_register,
    limit_resend_code,
    limit_reset_password,
    limit_verify_code,
)
from app.core.config import get_settings
from app.models.user import User
from app.services.privacy_service import consent_fields
from app.schemas.auth import (
    AuthTokenData,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    RegisterResponseData,
    ResendVerificationRequest,
    ResetPasswordRequest,
    VerifyEmailRequest,
)
from app.schemas.envelope import APIResponse, response_meta
from app.services.account_email_service import queue_account_email
from app.services.auth_service import AuthService
from app.services.email_verification_service import (
    EMAIL_UNAVAILABLE,
    EmailVerificationService,
)
from app.services.password_reset_service import PasswordResetService

router = APIRouter(prefix="/auth", tags=["Authentication"])



@router.post(
    "/register",
    response_model=APIResponse[RegisterResponseData],
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
)
def register(
    req: RegisterRequest,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
) -> APIResponse[RegisterResponseData]:
    service = AuthService(db)
    limit_register(request)
    data = service.register(req)
    if data.verification_required:
        queue_account_email("verify_email", data.user_id, background)
    return APIResponse(data=data, meta=response_meta(request))


@router.post(
    "/login",
    response_model=APIResponse[AuthTokenData],
    status_code=status.HTTP_200_OK,
    summary="Login with email and password",
)
def login(
    req: LoginRequest,
    request: Request,
    db: Annotated[DBSession, Depends(get_db)],
) -> APIResponse[AuthTokenData]:
    service = AuthService(db)
    limit_login(request)
    user_agent = request.headers.get("user-agent")
    ip_address = request.client.host if request.client else None
    # TestClient shim: FastAPI's TestClient reports client host as 'testclient'
    if ip_address == "testclient":
        ip_address = "127.0.0.1"
    data = service.login(req, ip_address=ip_address, user_agent=user_agent)
    return APIResponse(data=data, meta=response_meta(request))


@router.post(
    "/refresh-token",
    response_model=APIResponse[AuthTokenData],
    status_code=status.HTTP_200_OK,
    summary="Refresh access token using a valid refresh token",
)
def refresh_token(
    req: RefreshTokenRequest,
    request: Request,
    db: Annotated[DBSession, Depends(get_db)],
) -> APIResponse[AuthTokenData]:
    limit_refresh(request)
    service = AuthService(db)
    data = service.refresh_tokens(req.refresh_token)
    return APIResponse(data=data, meta=response_meta(request))


@router.post(
    "/logout",
    status_code=status.HTTP_200_OK,
    summary="Logout and revoke refresh tokens for the current user",
)
def logout(
    request: Request,
    db: Annotated[DBSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    service = AuthService(db)
    service.logout(current_user.id)
    return {
        "success": True,
        "data": {"message": "Logged out successfully."},
        "meta": response_meta(request).model_dump(),
    }


@router.get(
    "/me",
    status_code=status.HTTP_200_OK,
    summary="Get the currently authenticated user's identity",
)
def get_current_user_me(
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    return {
        "success": True,
        "data": {
            "id": str(current_user.id),
            "email": current_user.email,
            "is_email_verified": current_user.is_email_verified,
            "is_active": current_user.is_active,
            **consent_fields(current_user),
        },
        "meta": response_meta(request).model_dump(),
    }


@router.post(
    "/verify-email",
    status_code=status.HTTP_200_OK,
    summary="Confirm the email with the code that was sent to it",
    responses={
        400: {"description": "AUTH_CODE_INVALID: wrong, expired, used up or unknown"},
        429: {"description": "RATE_LIMITED"},
        503: {"description": "EMAIL_UNAVAILABLE"},
    },
)
def verify_email(
    req: VerifyEmailRequest,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
) -> dict:
    limit_verify_code(request, req.email)
    user_id = EmailVerificationService(db).verify(req.email, req.code)
    queue_account_email("welcome", user_id, background)
    return {
        "success": True,
        "data": {"message": "Your email is confirmed."},
        "meta": response_meta(request).model_dump(),
    }


@router.post(
    "/resend-verification",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Send a new code (same answer for every address)",
    responses={
        429: {"description": "RATE_LIMITED: one a minute and 5 an hour per address"},
        503: {"description": "EMAIL_UNAVAILABLE"},
    },
)
def resend_verification(
    req: ResendVerificationRequest,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
) -> dict:
    limit_resend_code(request, req.email)
    if not get_settings().email_enabled:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail=EMAIL_UNAVAILABLE)
    user_id = EmailVerificationService(db).account_to_verify(req.email)
    queue_account_email("verify_email", user_id, background)
    return {
        "success": True,
        "data": {"message": "If this email is waiting to be confirmed, a new code is on its way."},
        "meta": response_meta(request).model_dump(),
    }


@router.post(
    "/forgot-password",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Request a password reset link (same answer for every address)",
    responses={
        429: {"description": "RATE_LIMITED: 3 an hour per address, 10 per IP"},
        503: {"description": "EMAIL_UNAVAILABLE: this server has no email provider"},
    },
)
def forgot_password(
    req: ForgotPasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
) -> dict:
    limit_forgot_password(request, req.email)
    if not get_settings().email_enabled:
        # About the server, not the address: it reveals nothing about accounts.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "EMAIL_UNAVAILABLE",
                "message": "Password reset by email isn't available right now.",
            },
        )
    user_id = PasswordResetService(db).account_for(req.email)
    queue_account_email("password_reset", user_id, background)
    return {
        "success": True,
        "data": {
            "message": "If this email is registered, you will receive a reset link."
        },
        "meta": response_meta(request).model_dump(),
    }


@router.post(
    "/reset-password",
    status_code=status.HTTP_200_OK,
    summary="Set a new password with a reset token (signs out every session)",
    responses={400: {"description": "AUTH_RESET_TOKEN_INVALID: unknown, used or expired"}},
)
def reset_password(
    req: ResetPasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
) -> dict:
    limit_reset_password(request)
    user_id = PasswordResetService(db).reset(req.reset_token, req.new_password)
    queue_account_email("password_changed", user_id, background)
    return {
        "success": True,
        "data": {"message": "Your password was changed. Sign in with the new one."},
        "meta": response_meta(request).model_dump(),
    }


@router.put(
    "/change-password",
    status_code=status.HTTP_200_OK,
    summary="Change the authenticated user's password (signs out every session)",
    responses={401: {"description": "AUTH_INVALID_CREDENTIALS: wrong current password"}},
)
def change_password(
    req: ChangePasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    limit_password_check(request, str(current_user.id))
    service = AuthService(db)
    service.change_password(current_user.id, req)
    queue_account_email("password_changed", current_user.id, background)
    return {
        "success": True,
        "data": {"message": "Password changed successfully."},
        "meta": response_meta(request).model_dump(),
    }
