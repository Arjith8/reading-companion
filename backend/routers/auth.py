"""Email-first registration, password recovery and revocable reader sessions."""

import hashlib
import logging
import secrets
from threading import BoundedSemaphore

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, EmailStr, Field

from account_email import WEB_ORIGIN, mail_settings, send_link
from reading_progress import SyncRequest, sync_progress
from db import get_connection

secure = WEB_ORIGIN.startswith("https://")
cookie = "reader_session"
session_age = 7 * 24 * 3600
hasher = PasswordHasher(memory_cost=19456, time_cost=2, parallelism=1)
hash_slots = BoundedSemaphore(2)


async def check_request(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if request.method != "GET" and (
        request.headers.get("origin") != WEB_ORIGIN or request.headers.get("x-reader-request") != "1"
    ):
        raise HTTPException(403, "Open this form from Reading Companion.")


router = APIRouter(prefix="/auth", tags=["accounts"], dependencies=[Depends(check_request)])


class MailRequest(BaseModel):
    email: EmailStr = Field(max_length=254)


class Login(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128, repr=False)


class Redeem(BaseModel):
    token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$", repr=False)
    password: str = Field(min_length=12, max_length=128, repr=False)


class Register(Redeem):
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,30}$")


def digest(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()


def throttle(request: Request, action: str, identity: str):
    # Count failures even if the subsequent authentication transaction rolls back.
    host = request.client.host if request.client else "unknown"
    limits = [(f"{action}:ip:{host}", 40), (f"{action}:account:{identity}", 5 if action == "mail" else 12)]
    with get_connection() as conn:
        conn.execute("DELETE FROM reader_limits WHERE until_at <= now()")
        for key, maximum in limits:
            count = conn.execute("""
                INSERT INTO reader_limits (bucket, attempts, until_at)
                VALUES (%s, 1, now() + interval '15 minutes')
                ON CONFLICT (bucket) DO UPDATE SET attempts = reader_limits.attempts + 1
                RETURNING attempts
            """, (digest(key),)).fetchone()["attempts"]
            if count > maximum:
                raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")


def deliver(email: str, purpose: str, token: str, username: str | None):
    try:
        send_link(email, purpose, token, username)
    except HTTPException:
        # Never log an address, an SMTP response or the raw link.
        logging.getLogger(__name__).error("Account email failed. Check SMTP host and credentials.")
        with get_connection() as conn:
            conn.execute("DELETE FROM reader_links WHERE digest = %s", (digest(token),))


def issue_link(body: MailRequest, request: Request, purpose: str, tasks: BackgroundTasks):
    mail_settings()
    email = str(body.email).lower()
    throttle(request, "mail", email)
    token = secrets.token_urlsafe(32)
    with get_connection() as conn:
        conn.execute("DELETE FROM reader_links WHERE expires_at <= now()")
        conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (email,))
        user = conn.execute("SELECT username FROM reader_accounts WHERE email = %s", (email,)).fetchone()
        eligible = bool(user) == (purpose == "reset")
        if eligible:
            conn.execute("""
                INSERT INTO reader_links (digest, email, purpose, expires_at)
                VALUES (%s, %s, %s, now() + interval '20 minutes')
            """, (digest(token), email, purpose))
    # Keep SMTP latency out of the response for both known and unknown addresses.
    if eligible:
        tasks.add_task(deliver, email, purpose, token, user["username"] if user else None)
    return {"accepted": True}


@router.post("/signup")
def signup(body: MailRequest, request: Request, tasks: BackgroundTasks):
    return issue_link(body, request, "verify", tasks)


@router.post("/forgot-password")
def forgot_password(body: MailRequest, request: Request, tasks: BackgroundTasks):
    return issue_link(body, request, "reset", tasks)


def hash_password(password: str):
    if not password.strip():
        raise HTTPException(422, "Choose a password with non-space characters.")
    if not hash_slots.acquire(blocking=False):
        raise HTTPException(429, "The server is busy. Try again in a moment.")
    try:
        return hasher.hash(password)
    finally:
        hash_slots.release()


def redeem(body: Redeem, purpose: str, request: Request):
    token = digest(body.token)
    throttle(request, "redeem", token.hex())
    with get_connection() as conn:
        # Serialize different links for one mailbox before consuming any of them.
        owner = conn.execute("SELECT email FROM reader_links WHERE digest = %s", (token,)).fetchone()
        if owner:
            conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (owner["email"],))
        link = conn.execute("""
            DELETE FROM reader_links WHERE digest = %s AND purpose = %s AND expires_at > now()
            RETURNING email
        """, (token, purpose)).fetchone()
        if not link:
            raise HTTPException(400, "This link has expired or was already used. Request another link.")
        email = link["email"]
        password_hash = hash_password(body.password)
        if isinstance(body, Register):
            try:
                conn.execute("""
                    INSERT INTO reader_accounts (email, username, password_hash) VALUES (%s, %s, %s)
                """, (email, body.username, password_hash))
            except UniqueViolation as exc:
                raise HTTPException(409, "Username unavailable or account already created. Choose another name or sign in.") from exc
        else:
            account = conn.execute("""
                UPDATE reader_accounts SET password_hash = %s WHERE email = %s RETURNING id
            """, (password_hash, email)).fetchone()
            if not account:
                raise HTTPException(400, "Request a new password reset link.")
            conn.execute("DELETE FROM reader_sessions WHERE account_id = %s", (account["id"],))
        conn.execute("DELETE FROM reader_links WHERE email = %s", (email,))
    return {"ok": True}


@router.post("/verify")
def verify(body: Register, request: Request):
    return redeem(body, "verify", request)


@router.post("/reset-password")
def reset_password(body: Redeem, request: Request):
    return redeem(body, "reset", request)


@router.post("/login")
def login(body: Login, request: Request, response: Response):
    identifier = body.identifier.strip().lower()
    throttle(request, "login", identifier)
    with get_connection() as conn:
        account = conn.execute("""
            SELECT id, email, username, password_hash FROM reader_accounts
            WHERE email = %s OR lower(username) = %s
        """, (identifier, identifier)).fetchone()
        invalid = HTTPException(401, "Incorrect email, username or password.")
        if not account:
            # Spend the same password work on a missing account.
            hash_password(body.password)
            raise invalid
        if not hash_slots.acquire(blocking=False):
            raise HTTPException(429, "The server is busy. Try again in a moment.")
        try:
            hasher.verify(account["password_hash"], body.password)
        except VerifyMismatchError as exc:
            raise invalid from exc
        finally:
            hash_slots.release()

        # Serialize with password resets without locking during password verification.
        if not conn.execute(
            "SELECT id FROM reader_accounts WHERE id = %s AND password_hash = %s FOR UPDATE",
            (account["id"], account["password_hash"]),
        ).fetchone():
            raise invalid
        token = secrets.token_urlsafe(32)
        conn.execute("DELETE FROM reader_sessions WHERE expires_at <= now() OR digest = %s",
                     (digest(request.cookies.get(cookie, "")),))
        conn.execute("""
            INSERT INTO reader_sessions (digest, account_id, expires_at)
            VALUES (%s, %s, now() + interval '7 days')
        """, (digest(token), account["id"]))
    response.set_cookie(cookie, token, max_age=session_age, httponly=True, secure=secure,
                        samesite="lax", path="/auth")
    return {"id": account["id"], "username": account["username"], "email": account["email"]}


@router.get("/me")
def me(request: Request):
    token = request.cookies.get(cookie)
    if not token:
        return None
    with get_connection() as conn:
        return conn.execute("""
            SELECT a.id, a.username, a.email FROM reader_sessions s
            JOIN reader_accounts a ON a.id = s.account_id
            WHERE s.digest = %s AND s.expires_at > now()
        """, (digest(token),)).fetchone()


@router.post("/progress")
def progress(body: SyncRequest, account: dict | None = Depends(me)):
    return sync_progress(body, account)


@router.post("/logout")
def logout(request: Request, response: Response):
    with get_connection() as conn:
        conn.execute("DELETE FROM reader_sessions WHERE digest = %s",
                     (digest(request.cookies.get(cookie, "")),))
    response.delete_cookie(cookie, path="/auth", httponly=True, secure=secure, samesite="lax")
    return {"ok": True}
