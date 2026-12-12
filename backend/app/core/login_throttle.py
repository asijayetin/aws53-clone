from collections import defaultdict, deque
from threading import Lock
from time import monotonic


MAX_FAILED_ATTEMPTS = 8
ATTEMPT_WINDOW_SECONDS = 15 * 60
_attempts: dict[str, deque[float]] = defaultdict(deque)
_lock = Lock()


def login_retry_after(key: str) -> int | None:
    now = monotonic()
    with _lock:
        attempts = _attempts[key]
        while attempts and now - attempts[0] >= ATTEMPT_WINDOW_SECONDS:
            attempts.popleft()
        if len(attempts) < MAX_FAILED_ATTEMPTS:
            return None
        return max(1, int(ATTEMPT_WINDOW_SECONDS - (now - attempts[0])))


def record_failed_login(key: str) -> None:
    now = monotonic()
    with _lock:
        attempts = _attempts[key]
        while attempts and now - attempts[0] >= ATTEMPT_WINDOW_SECONDS:
            attempts.popleft()
        attempts.append(now)


def clear_failed_logins(key: str) -> None:
    with _lock:
        _attempts.pop(key, None)


def reset_login_throttle() -> None:
    """Reset in-memory attempts, primarily for isolated tests."""
    with _lock:
        _attempts.clear()
