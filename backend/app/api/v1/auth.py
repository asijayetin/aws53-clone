import secrets

from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.login_throttle import clear_failed_logins, login_retry_after, record_failed_login
from app.core.security import require_authenticated_session
from app.schemas.auth import LoginRequest, SessionResponse

router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post("/login", response_model=SessionResponse)
def login(payload: LoginRequest, request: Request) -> SessionResponse:
    settings = get_settings()
    client_host = request.client.host if request.client else "unknown"
    throttle_key = f"{client_host}:{payload.username.casefold()}"
    retry_after = login_retry_after(throttle_key)
    if retry_after is not None:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": "Too many failed sign-in attempts. Try again later."},
            headers={"Retry-After": str(retry_after)},
        )
    username_matches = secrets.compare_digest(payload.username, settings.demo_username)
    password_matches = secrets.compare_digest(payload.password, settings.demo_password)
    if not (username_matches and password_matches):
        record_failed_login(throttle_key)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    clear_failed_logins(throttle_key)
    request.session.clear()
    request.session["username"] = settings.demo_username
    return SessionResponse(authenticated=True, username=settings.demo_username)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request) -> Response:
    request.session.clear()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/session", response_model=SessionResponse)
def session_status(request: Request) -> SessionResponse:
    username = request.session.get("username")
    return SessionResponse(authenticated=bool(username), username=username)

