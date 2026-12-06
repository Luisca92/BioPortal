# BioPortal certificate administration (Netlify + Firebase)

Apply this **after** the first certificate verification patch. Keep your static
Spanish/English website and Netlify account. No React migration or build required.

## 1. Create a dedicated Firebase project

Use https://console.firebase.google.com/. Create a new Firebase project for
BioPortal certificates (not the existing BioIndex project).

- Add a Web app, copy its Firebase configuration into
  `certificates/firebase-config.js` replacing the four REPLACE_ME strings.
  The public web configuration is not a secret. Do NOT paste a private
  service-account key into any website file.
- Under Build > Authentication > Sign-in method, enable Email/Password.
- In Authentication > Users, manually create your own account with a strong,
  unique password. Copy its UID (not email).
- In Authentication > Settings > Authorized domains, add
  `bio-portal.netlify.app`. If testing locally, add localhost if necessary.
- Create a Cloud Firestore database in production mode. Choose a region
  appropriate for your users; this is a separate project.
- In Firestore > Rules, paste the contents of `certificates/firestore.rules`
  and replace REPLACE_WITH_YOUR_FIREBASE_UID with your exact UID. Click Publish.
  Never use test-mode rules. Only that UID can access the private register,
  issue, edit, revoke or list certificates. Public lookup can only fetch an
  individual random-token record, never list them.
- Check Firebase usage and billing settings before using the project in production.

## 2. Run the local site or deploy when ready

From the website root (the directory containing index.html):

    python3 -m http.server 8000

Visit http://localhost:8000/certificates/admin/ in your browser (not file://).
Sign in with the account created in step 1. The public QR URL always uses the
production domain https://bio-portal.netlify.app configured in firebase-config.js.
The QR will not verify online until the updated files are deployed.

If you prefer Netlify, commit the patched website and publish it through your
existing workflow. Then open https://bio-portal.netlify.app/certificates/admin/.

The admin HTML itself is publicly accessible; authorization is enforced by
Firebase Authentication and Firestore Rules, not by hiding the URL.

## 3. Import the test record you already created

In the initial registry screen, use Select files to choose every previous
JSON record in the local website folder `certificates/records/`. Choose the
JSON file(s), NOT the PNG/SVG/TXT generated in Downloads.

Your test BP-2026-000 can be imported; its old QR token/URL stays unchanged.
The importer preserves IDs/tokens and initializes the yearly counter. It
supports up to eight records in one atomic import. For a larger migration,
do not initialize yet; ask for a larger migration utility.

After initialization, stop using tools/certificates.py. If you have any other
previously assigned certificate numbers, import them before issuing new ones.
After successful migration, remove the migrated JSON records from the site
in a subsequent commit and deploy the updated verifier. Until removed, the
original JSON files are still directly accessible and could contain outdated
names. The new verifier checks Firestore first; if Firebase is not configured
or no matching document exists it can still read old files.

## 4. Normal workflow

- Open /certificates/admin/ and sign in.
- Enter the name, identity document, programme, issue date and hours. Confirm
  that the participant has authorized publication of their name/training data.
- The next ID is shown automatically. It is a preview; the definitive next
  number is assigned in a Firestore transaction when you save. If two browser
  sessions issue simultaneously, only one transaction gets a number and the
  other retries. IDs are unique per year (e.g. BP-2026-001), never reused,
  even after revocation. A new year starts at 001.
- Click Emitir y descargar PDF. A one-page PDF with the QR is downloaded.
  If the download fails after saving, use the PDF button on the existing record;
  do not issue a second certificate.
- Search the register by name or ID. Edit records and download a replacement
  PDF. The original number and QR stay the same. Old PDF copies do not change;
  the verification page shows the latest saved details. Revocation is retained
  and the ID never becomes available again.
- The identity number is stored in the administrator-only register and printed
  in the PDF, but is not published to public verification records. Public
  verification shows name, programme, hours, date, status, and certificate ID.
  Do not publish or share student PDFs or private data without permission.

## 5. Certificate layout

The master Word file is included under
`certificates/template/BioPortal_Certificate_Template.docx`.
The PDF generator reuses its original botanical border and BioPortal logo
and reproduces the layout as a single landscape US Letter page, using standard
Times serif fonts. It does **not** run Word conversion online; editing the DOCX
does not automatically update the PDF. For changes to the layout, adjust
`certificates/admin/pdf.js` and the two PNG assets in the template directory.
The original Word document remains the editable master. The signature line
is intentionally blank, as in the supplied document; adding a scanned
signature requires an additional design change.

The PDF generator uses pinned pdf-lib and qrcode-generator browser libraries.
The Firebase web modules load from Google's CDN. An internet connection is
therefore needed to administer the registry. The PDF is generated locally in
the administrator's browser rather than submitted to a document conversion
service. The PDF contains a QR, not a cryptographic digital signature.

## 6. Test before distributing real certificates

Use the imported test record (enter a dummy identity in Edit) or a clearly
fictional record. Verify login, record creation, PDF download, QR scanning,
public view, editing, a repeat download, and revocation. Use an incognito
browser to confirm no private register is visible and the QR can be checked
without signing in. Attempt a login using a different UID to verify rejection.
If your administrator cannot read the database, recheck the UID and rules.

Keep all project ownership, Firebase access, and credentials private.
