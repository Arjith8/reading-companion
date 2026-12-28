"""Send account links through the configured SMTP relay."""

import os
import smtplib
import ssl
from email.message import EmailMessage

from fastapi import HTTPException

WEB_ORIGIN = os.getenv("WEB_ORIGIN", "http://localhost:3000").rstrip("/")


def mail_settings():
    host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    user = os.getenv("SMTP_USERNAME", "").strip()
    password = os.getenv("SMTP_PASSWORD", "")
    sender = os.getenv("SMTP_FROM") or user
    local = host in {"localhost", "127.0.0.1", "mailpit"}
    if not sender or (not local and not (user and password)):
        raise HTTPException(503, "Email delivery isn’t configured. Ask the site owner to set up SMTP.")

    return host, user, password, sender, local


def send_link(email: str, purpose: str, token: str, username: str | None = None):
    host, user, password, sender, local = mail_settings()
    verify = purpose == "verify"
    action = "Verify your email and create your account" if verify else "Reset your password"
    message = EmailMessage()
    message["From"] = sender
    message["To"] = email
    message["Subject"] = f"{action} · Reading Companion"
    greeting = f"Hi {username}," if username else "Hello,"
    message.set_content(
        f"{greeting}\n\n{action} using this one-time link within 20 minutes:\n\n"
        f"{WEB_ORIGIN}/account#{purpose}={token}\n\n"
        "If you didn’t request this, you can ignore this email.\n\nReading Companion"
    )
    try:
        port = int(os.getenv("SMTP_PORT", "587"))
        client = smtplib.SMTP_SSL if port == 465 and not local else smtplib.SMTP
        options = {"context": ssl.create_default_context()} if client is smtplib.SMTP_SSL else {}
        with client(host, port, timeout=12, **options) as smtp:
            if not local and port != 465:
                smtp.starttls(context=ssl.create_default_context())
            if user and password:
                smtp.login(user, password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException, ValueError) as error:
        raise HTTPException(503, "Email delivery failed. Check the mail settings and try again.") from error
