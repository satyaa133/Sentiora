"""Fake email for the Playwright stack: emails go to a file, never to a provider."""

from __future__ import annotations

import json
import os
import sys


def install() -> None:
    from app.services import email_service
    from app.services.email_templates import Email

    def deliver(to: str, email: Email) -> bool:
        with open(os.environ["E2E_OUTBOX"], "a", encoding="utf8") as outbox:
            outbox.write(json.dumps({"to": to, "subject": email.subject, "text": email.text}) + "\n")
        return True

    email_service.deliver = deliver  # type: ignore[assignment]


if __name__ == "__main__":
    install()
    if sys.argv[1] == "worker":
        from app.workers.worker import main

        main([])
    else:
        import uvicorn

        uvicorn.run("app.main:app", host="127.0.0.1", port=int(sys.argv[2]))
