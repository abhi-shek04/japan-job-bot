#!/usr/bin/env python3
"""Email yourself a receipt for a job application.

Usage:
    python scripts/send_receipt.py --company "Acme" --role "Web Developer" [--url URL]

Reads GMAIL_USER and GMAIL_APP_PASSWORD from the environment, falling back to
the .env file in the project root.
"""
import argparse
import os
import smtplib
import ssl
import sys
from datetime import datetime
from email.message import EmailMessage
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def load_env(path=ENV_FILE):
    """Load KEY=VALUE lines from .env. Existing environment variables win."""
    if not path.is_file():
        return
    # utf-8-sig drops the BOM that some Windows editors add.
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        os.environ.setdefault(key.strip(), value)


def build_message(user, company, role, url):
    message = EmailMessage()
    message["From"] = user
    message["To"] = user
    message["Subject"] = f"Application receipt: {role} at {company}"
    message.set_content(
        f"Company: {company}\n"
        f"Role: {role}\n"
        f"URL: {url}\n"
        f"Recorded: {datetime.now().astimezone():%Y-%m-%d %H:%M %Z}\n"
    )
    return message


def main():
    parser = argparse.ArgumentParser(description="Email yourself a job application receipt.")
    parser.add_argument("--company", required=True)
    parser.add_argument("--role", required=True)
    parser.add_argument("--url", default="N/A")
    args = parser.parse_args()

    load_env()
    user = os.environ.get("GMAIL_USER", "").strip()
    # Google shows app passwords in groups of four; the spaces are not part of it.
    password = "".join(os.environ.get("GMAIL_APP_PASSWORD", "").split())
    if not user or not password:
        sys.exit("Error: set GMAIL_USER and GMAIL_APP_PASSWORD in .env (see .env.example).")

    message = build_message(user, args.company, args.role, args.url)
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=30) as smtp:
            smtp.login(user, password)
            smtp.send_message(message)
    except (smtplib.SMTPException, OSError) as error:
        sys.exit(f"Error: could not send receipt: {error}")

    print(f"Receipt sent to {user}")


if __name__ == "__main__":
    main()
