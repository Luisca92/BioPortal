# BioPortal certificate verification

**For the administrative dashboard, follow [ADMIN_SETUP.md](ADMIN_SETUP.md). After importing existing records, stop using the legacy local generator described below.**

This patch fits the existing static bilingual site. It adds a footer link on both
homepages and a standalone responsive verification page at /certificates/.
There is no Firebase dependency, paid service, or certificate record published
by default.

## Issue certificates

1. Install the local QR-generation dependency once (on macOS, a virtual environment
   avoids modifying the system Python):

       python3 -m venv ~/.bioportal-certificates-venv
       source ~/.bioportal-certificates-venv/bin/activate
       python -m pip install reportlab

2. From the website repository root, substitute the real website HTTPS root,
   actual recipient, date, and verified training hours:

       python tools/certificates.py issue --site-url https://example.org --number BP-2026-001 --recipient "Actual participant name" --date 2026-12-23 --hours 24 --public-consent

   The domain, date and hours in this example are placeholders, not confirmed
   details for the BioPortal workshop. The date must be today or earlier.
   Obtain permission to publish the recipient name before using --public-consent.
   You may override --program for a different workshop. The default is the
   Taller de Escritura y Publicación Científica.

3. The script generates the certificate's JSON record in certificates/records/
   and writes SVG and PNG QR codes and a text file containing the URL and verification
   code to ~/Downloads/BioPortal-QR (outside the website).
4. Import the PNG or SVG into Canva, about 2.5 cm square, with its white quiet zone.
   Place it above the existing certificate number. In the PDF, also link the QR
   or caption to the verification URL if your design software supports hyperlinks.
5. Commit and deploy the new JSON file along with the website changes using your
   normal hosting workflow. Scan each QR after deployment and check the details
   against the PDF before sending it. Do not send certificates with test links.

## Verification and revocation

QR links use a random 128-bit verification code, not the sequential printed
certificate number. The page also accepts the full URL or code manually; to
support manual lookup without scanning, make the verification link clickable
in the PDF or print the random code as an additional field. A sequential
BP-2026-001 alone cannot look up a participant. Language selection preserves
the verification code.

To revoke a record without breaking its link:

    python tools/certificates.py revoke --number BP-2026-001

Deploy the changed record. To correct a typo, edit the relevant JSON record
without changing its filename (the QR will remain the same). Keep backups and
do not reuse certificate numbers.

## Privacy and limitations

The site is static: the records are public and accessible to anyone with the
link. A public Git repository exposes records even without knowing their links.
Use only participant-approved public fields and never store national identity
numbers, emails or private documents here. A private repository/deployment
workflow reduces repository exposure but does not make an individual hosted
record private. If you need identity-data lookup, restricted access, rate
limits or privacy guarantees, implement a server-side database/API instead.

No search-engine indexing is requested for the verification page, but this is
not a privacy or access-control guarantee. Verification confirms the issuer's
public record; it is not a cryptographic PDF signature or external accreditation.
The QR code is permanent only while the domain and path are maintained.
