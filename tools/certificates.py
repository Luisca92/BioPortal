#!/usr/bin/env python3
"""Issue BioPortal public certificate records and local printable QR images."""
import argparse
from io import BytesIO
from datetime import date
import json
import math
from pathlib import Path
import re
import secrets
import sys
from urllib.parse import urlsplit, urlencode

ROOT = Path(__file__).resolve().parents[1]
RECORDS = ROOT / "certificates" / "records"
NUMBER = re.compile(r"BP-\d{4}-\d{3,}")
DEFAULT_PROGRAM = "Taller de Escritura y Publicación Científica"

def find_record(number):
    matches = []
    for path in RECORDS.glob("*.json"):
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("number") == number:
            matches.append((path, data))
    if len(matches) > 1:
        raise ValueError("Duplicate certificate numbers in the registry.")
    return matches[0] if matches else None

def qr_images(url):
    try:
        from reportlab.graphics.barcode.qr import QrCodeWidget
    except ImportError:
        raise ValueError("Install the QR dependency: python3 -m pip install reportlab")
    encoder = QrCodeWidget(url, barLevel="M").qr
    encoder.make()
    cells = encoder.modules
    # Four-module white quiet zone around the complete code.
    size = len(cells) + 8
    path = "".join(
        f"M{x+4} {y+4}h1v1h-1z"
        for y, row in enumerate(cells)
        for x, active in enumerate(row) if active
    )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" '
        f'viewBox="0 0 {size} {size}" shape-rendering="crispEdges">'
        f'<rect width="{size}" height="{size}" fill="white"/>'
        f'<path d="{path}" fill="black"/></svg>\n'
    )
    from PIL import Image, ImageDraw
    scale = max(1, 600 // size)
    image = Image.new('RGB', (size * scale, size * scale), 'white')
    draw = ImageDraw.Draw(image)
    for y, row in enumerate(cells):
        for x, active in enumerate(row):
            if active:
                left, top = (x + 4) * scale, (y + 4) * scale
                draw.rectangle((left, top, left + scale - 1, top + scale - 1), fill='black')
    buffer = BytesIO()
    image.save(buffer, format='PNG')
    return svg, buffer.getvalue()

def issue(args):
    number = args.number.upper()
    if not NUMBER.fullmatch(number):
        raise ValueError("Use a certificate number like BP-2026-001.")
    if find_record(number):
        raise ValueError("This certificate number already exists. No files were changed.")
    recipient = args.recipient.strip()
    program = args.program.strip()
    issued = date.fromisoformat(args.date)
    if not recipient or not program:
        raise ValueError("Participant and programme must not be empty.")
    if not math.isfinite(args.hours) or args.hours <= 0:
        raise ValueError("Hours must be a positive, finite number.")
    if issued > date.today():
        raise ValueError("Do not issue a certificate with a future issue date.")
    if not args.public_consent:
        raise ValueError("Confirm you have permission to publish the participant's name with --public-consent.")
    site = urlsplit(args.site_url)
    if site.scheme != "https" or not site.hostname or site.username or site.password or site.query or site.fragment:
        raise ValueError("--site-url must be the HTTPS site root, with no query or fragment.")
    token = secrets.token_hex(16)
    while (RECORDS / (token + ".json")).exists():
        token = secrets.token_hex(16)
    url = args.site_url.rstrip("/") + "/certificates/?" + urlencode({"code": token})
    qr, png_bytes = qr_images(url)
    out = Path(args.output).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    svg = out / (number + ".svg")
    png = out / (number + ".png")
    link = out / (number + ".txt")
    if svg.exists() or png.exists() or link.exists():
        raise ValueError("QR/link output already exists. Choose another output directory.")
    RECORDS.mkdir(parents=True, exist_ok=True)
    record = RECORDS / (token + ".json")
    data = {
        "schema": 1, "number": number, "recipient": recipient,
        "program": program, "issuedOn": issued.isoformat(),
        "hours": args.hours, "status": "valid"
    }
    created = []
    try:
        for path, contents in [
            (svg, qr.encode('utf-8')), (png, png_bytes), (link, url + "\nVerification code: " + token + "\n"),
            (record, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        ]:
            with path.open("xb") as f:
                created.append(path)
                f.write(contents if isinstance(contents, bytes) else contents.encode("utf-8"))
    except Exception:
        for path in created:
            path.unlink(missing_ok=True)
        raise
    print("Verification URL:", url)
    print("QR images:", svg, png)
    print("Link/code:", link)
    print("Public record:", record.relative_to(ROOT))
    print("Deploy the record and verification page before printing the QR.")

def revoke(args):
    found = find_record(args.number.upper())
    if not found:
        raise ValueError("Certificate number not found.")
    path, data = found
    data["status"] = "revoked"
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)
    print("Revoked:", data["number"], "- deploy the updated record.")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    add = sub.add_parser("issue")
    add.add_argument("--site-url", required=True, help="Actual deployed HTTPS site root")
    add.add_argument("--number", required=True)
    add.add_argument("--recipient", required=True)
    add.add_argument("--program", default=DEFAULT_PROGRAM)
    add.add_argument("--date", required=True, help="YYYY-MM-DD")
    add.add_argument("--hours", type=float, required=True)
    add.add_argument("--output", default="~/Downloads/BioPortal-QR")
    add.add_argument("--public-consent", action="store_true")
    rev = sub.add_parser("revoke")
    rev.add_argument("--number", required=True)
    args = parser.parse_args()
    try:
        (issue if args.action == "issue" else revoke)(args)
    except (ValueError, OSError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
