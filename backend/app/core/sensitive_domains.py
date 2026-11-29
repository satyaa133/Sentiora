"""Centralized sensitive-domain and URL safety checks for capture ingest.

The API refuses the same sites the extension does, as a second line of defence.
"""

from __future__ import annotations

from urllib.parse import urlparse

from app.models.memory_item import SourceType

# Same list as extension/src/shared/blocklist.ts (checked by test_sensitive_domains.py).
DEFAULT_BLOCKED_DOMAINS: tuple[str, ...] = (
    "chase.com",
    "bankofamerica.com",
    "wellsfargo.com",
    "citi.com",
    "citibank.com",
    "capitalone.com",
    "americanexpress.com",
    "usbank.com",
    "pnc.com",
    "td.com",
    "tdbank.com",
    "rbcroyalbank.com",
    "scotiabank.com",
    "ally.com",
    "discover.com",
    "sofi.com",
    "chime.com",
    "hsbc.com",
    "hsbc.co.uk",
    "hsbc.co.in",
    "barclays.com",
    "barclays.co.uk",
    "santander.co.uk",
    "lloydsbank.com",
    "natwest.com",
    "halifax.co.uk",
    "monzo.com",
    "revolut.com",
    "n26.com",
    "sc.com",
    "dbs.com",
    "ocbc.com",
    "uob.com.sg",
    "commbank.com.au",
    "westpac.com.au",
    "anz.com",
    "nab.com.au",
    "onlinesbi.sbi",
    "sbi.co.in",
    "hdfcbank.com",
    "icicibank.com",
    "axisbank.com",
    "kotak.com",
    "pnbindia.in",
    "netpnb.com",
    "bankofbaroda.in",
    "bobibanking.com",
    "canarabank.com",
    "unionbankofindia.co.in",
    "bankofindia.co.in",
    "indianbank.in",
    "idbibank.in",
    "indusind.com",
    "yesbank.in",
    "idfcfirstbank.com",
    "federalbank.co.in",
    "rblbank.com",
    "aubank.in",
    "bandhanbank.com",
    "iob.in",
    "centralbankofindia.co.in",
    "ucobank.com",
    "paypal.com",
    "stripe.com",
    "venmo.com",
    "cash.app",
    "zelle.com",
    "wise.com",
    "klarna.com",
    "afterpay.com",
    "paytm.com",
    "phonepe.com",
    "pay.google.com",
    "bhimupi.org.in",
    "mobikwik.com",
    "cred.club",
    "amazonpay.in",
    "freecharge.in",
    "dashboard.razorpay.com",
    "fidelity.com",
    "vanguard.com",
    "schwab.com",
    "robinhood.com",
    "etrade.com",
    "interactivebrokers.com",
    "coinbase.com",
    "binance.com",
    "kraken.com",
    "crypto.com",
    "kite.zerodha.com",
    "console.zerodha.com",
    "coin.zerodha.com",
    "groww.in",
    "upstox.com",
    "angelone.in",
    "wazirx.com",
    "coindcx.com",
    "cdslindia.com",
    "camsonline.com",
    "mfcentral.com",
    "geico.com",
    "progressive.com",
    "statefarm.com",
    "allstate.com",
    "aetna.com",
    "cigna.com",
    "uhc.com",
    "myuhc.com",
    "anthem.com",
    "humana.com",
    "licindia.in",
    "policybazaar.com",
    "starhealth.in",
    "hdfcergo.com",
    "icicilombard.com",
    "careinsurance.com",
    "nivabupa.com",
    "acko.com",
    "godigit.com",
    "sbilife.co.in",
    "iciciprulife.com",
    "maxlifeinsurance.com",
    "mychart.org",
    "epic.com",
    "kp.org",
    "kaiserpermanente.org",
    "followmyhealth.com",
    "myhealth.va.gov",
    "healthcare.gov",
    "zocdoc.com",
    "onemedical.com",
    "teladoc.com",
    "labcorp.com",
    "questdiagnostics.com",
    "23andme.com",
    "nhsapp.service.nhs.uk",
    "abdm.gov.in",
    "cowin.gov.in",
    "practo.com",
    "apollo247.com",
    "apollohospitals.com",
    "maxhealthcare.in",
    "fortishealthcare.com",
    "manipalhospitals.com",
    "narayanahealth.org",
    "medanta.org",
    "ors.gov.in",
    "eka.care",
    "1mg.com",
    "pharmeasy.in",
    "netmeds.com",
    "irs.gov",
    "ssa.gov",
    "login.gov",
    "id.me",
    "studentaid.gov",
    "turbotax.com",
    "intuit.com",
    "tax.service.gov.uk",
    "account.gov.uk",
    "access.service.gov.uk",
    "my.gov.au",
    "digilocker.gov.in",
    "uidai.gov.in",
    "incometax.gov.in",
    "incometaxindia.gov.in",
    "gst.gov.in",
    "epfindia.gov.in",
    "passportindia.gov.in",
    "umang.gov.in",
    "parivahan.gov.in",
    "nsdl.co.in",
    "protean-tinpan.com",
    "utiitsl.com",
    "my.1password.com",
    "vault.bitwarden.com",
    "lastpass.com",
)

BLOCKED_URL_PREFIXES: tuple[str, ...] = (
    "chrome://",
    "chrome-extension://",
    "moz-extension://",
    "edge://",
    "about:",
    "view-source:",
    "devtools://",
)

_MANUAL_VAULT_PATHS = ("/manual/", "/notes", "/notes/", "/welcome")


def _is_pdf_url(url: str) -> bool:
    lower = url.lower()
    return lower.endswith(".pdf") or ".pdf?" in lower


def _is_synthetic_manual_url(path: str) -> bool:
    lower = path.lower()
    return any(lower == prefix or lower.startswith(prefix) for prefix in _MANUAL_VAULT_PATHS)


def is_sensitive_url(url: str, source_type: SourceType | str | None = None) -> bool:
    """Return True when a capture URL must not be persisted."""
    if not url or not url.strip():
        return True

    raw = url.strip()
    lower = raw.lower()

    if lower.startswith("file://"):
        source = source_type.value if isinstance(source_type, SourceType) else source_type
        return not (source == "pdf" and _is_pdf_url(raw))

    if any(lower.startswith(prefix) for prefix in BLOCKED_URL_PREFIXES):
        return True

    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    path = parsed.path or "/"
    try:
        port = parsed.port
    except ValueError:
        # Malformed port: refuse rather than fail the request.
        return True

    for domain in DEFAULT_BLOCKED_DOMAINS:
        if host == domain or host.endswith("." + domain):
            return True

    if "sentiora" in host:
        # Only Sentiora's own synthetic note URLs may be saved from its hosts.
        return not _is_synthetic_manual_url(path)

    # The local Sentiora app/API/pgAdmin ports are never captured.
    return host in {"localhost", "127.0.0.1"} and port in {5173, 8000, 5050}
