"""Write every email with sample data as HTML, to look at (nothing is sent).

    python -m scripts.preview_emails <folder>

Run from backend/.
"""

from __future__ import annotations

import sys
from pathlib import Path

from app.services.email_templates import all_previews


def main() -> None:
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else "email-previews")
    folder.mkdir(parents=True, exist_ok=True)
    for name, email in all_previews("https://sentiora.space").items():
        (folder / f"{name}.html").write_text(email.html, encoding="utf8")
        (folder / f"{name}.txt").write_text(f"Subject: {email.subject}\n\n{email.text}", encoding="utf8")
        print(f"{name}: {email.subject}")


if __name__ == "__main__":
    main()
