(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const lang = params.get("lang") === "en" ? "en" : "es";
  const strings = {
    es: {
      title: "Verificación de certificados", skip: "Ir al contenido", eyebrow: "Registro de formación · BioPortal",
      heading: "Verificación de certificados", intro: "Consulta la autenticidad de un certificado emitido por BioPortal mediante su código de verificación o el enlace de su código QR.",
      lookup: "Consultar certificado", label: "Número de certificado o enlace de verificación", verify: "Verificar",
      hint: "También puedes escanear el QR del documento con la cámara de tu teléfono.", recipient: "Participante",
      program: "Programa de formación", date: "Fecha de expedición", hours: "Intensidad horaria", number: "Número de certificado",
      issuer: "Emisor", disclaimer: "Compara estos datos con el documento presentado. Esta consulta verifica el registro de emisión de BioPortal, no una acreditación externa.",
      copy: "Copiar enlace de verificación", help: "¿Necesitas ayuda?", contact: "Contactar a BioPortal", footer: "Registro de certificados",
      invalid: "Introduce un código de verificación válido o el enlace completo del QR.", loading: "Consultando el registro…",
      missing: "No se encontró un certificado con este código. Comprueba el enlace o contacta a BioPortal.",
      unavailable: "No se pudo consultar el registro. Intenta de nuevo más tarde.", valid: "Certificado válido",
      validMsg: "El certificado consta como vigente en el registro de BioPortal.", revoked: "Certificado revocado",
      revokedMsg: "Este certificado ha sido retirado por el emisor.", hourUnit: "horas", copied: "Enlace copiado.",
      copyFail: "Copia el enlace directamente desde la barra de direcciones.",
      viewPDF: "Ver certificado (PDF)", downloadPDF: "Descargar PDF",
      publicPDFHint: "La copia pública no incluye el número de documento de identidad.",
      preparingPDF: "Preparando el PDF…", pdfError: "No se pudo generar el PDF. Intenta nuevamente.",
      popupBlocked: "El navegador bloqueó la ventana. Puedes usar Descargar PDF."
    },
    en: {
      title: "Certificate verification", skip: "Skip to content", eyebrow: "Training registry · BioPortal",
      heading: "Certificate verification", intro: "Check the authenticity of a BioPortal certificate using its verification code or QR code link.",
      lookup: "Check certificate", label: "Certificate number or verification link", verify: "Verify",
      hint: "You can also scan the document’s QR code using your phone camera.", recipient: "Participant",
      program: "Training programme", date: "Issue date", hours: "Training hours", number: "Certificate number",
      issuer: "Issuer", disclaimer: "Compare these details with the presented document. This page confirms BioPortal’s issuance record, not external accreditation.",
      copy: "Copy verification link", help: "Need assistance?", contact: "Contact BioPortal", footer: "Certificate registry",
      invalid: "Enter a valid verification code or the full QR code link.", loading: "Checking the registry…",
      missing: "No certificate matches this code. Check the link or contact BioPortal.",
      unavailable: "The registry could not be reached. Please try again later.", valid: "Valid certificate",
      validMsg: "This certificate is recorded as valid in BioPortal’s registry.", revoked: "Revoked certificate",
      revokedMsg: "The issuer has withdrawn this certificate.", hourUnit: "hours", copied: "Link copied.",
      copyFail: "Copy the link directly from the address bar.",
      viewPDF: "View certificate (PDF)", downloadPDF: "Download PDF",
      publicPDFHint: "The public copy omits the identity document number.",
      preparingPDF: "Preparing the PDF…", pdfError: "Could not generate the PDF. Please try again.",
      popupBlocked: "The browser blocked the new window. You can use Download PDF."
    }
  };
  const t = strings[lang];
  document.documentElement.lang = lang;
  document.title = "BioPortal | " + t.title;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t[el.dataset.i18n]; });
  $("home").href = lang === "es" ? "../index.html" : "../index_en.html";
  $("contact").href = lang === "es" ? "../contacto.html" : "../contact_en.html";
  $("workshop-back").href = lang === "es" ? "../taller.html#certificados" : "../workshop_en.html#certificados";
  $("workshop-back").textContent = lang === "es" ? "‹ Volver al taller" : "‹ Back to workshop";
  $("verification-code").placeholder = lang === "es" ? "Número de certificado o enlace del QR" : "Certificate number or QR link";
  $("lang-" + lang).setAttribute("aria-current", "page");
  const tokenPattern = /^[a-f0-9]{32}$/;
  const numberPattern = /^BP-\d{4}-\d{3,}$/;
  let currentRequest = 0;
  let currentRecord = null;
  let pdfLibraries;
  function setPDFStatus(message, error = false) {
    $("pdf-status").textContent = message;
    $("pdf-status").dataset.error = String(error);
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.referrerPolicy = "no-referrer";
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error("PDF library unavailable")); };
      document.head.append(script);
    });
  }
  function ensurePDFLibraries() {
    if (!pdfLibraries) {
      pdfLibraries = Promise.all([
        globalThis.PDFLib ? Promise.resolve() : loadScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"),
        globalThis.qrcode ? Promise.resolve() : loadScript("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js")
      ]).catch(error => { pdfLibraries = undefined; throw error; });
    }
    return pdfLibraries;
  }
  async function readPublicRecord(code) {
    const { configured } = await import("../../certificates/firebase-config.js");
    if (configured) {
      const { connect } = await import("../../certificates/firebase.js");
      const { f, db } = await connect();
      let token = code;
      if (numberPattern.test(code)) {
        const index = await f.getDocFromServer(f.doc(db, "bpNumberIndex", code));
        if (!index.exists()) return null;
        token = index.data().token;
        if (!tokenPattern.test(token)) throw new Error("Invalid certificate index");
      }
      const snapshot = await f.getDocFromServer(f.doc(db, "bpPublic", token));
      if (snapshot.exists()) return snapshot.data();
      // With Firebase active, it is the only authoritative registry.
      return null;
    }
    const response = await fetch(new URL("records/" + code + ".json", location.href), { cache: "no-store", credentials: "same-origin", redirect: "error" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Registry unavailable");
    if (!(response.headers.get("content-type") || "").includes("json")) return null;
    return response.json();
  }
  async function publicPDF(view) {
    if (!currentRecord) return;
    const { code, request } = currentRecord;
    let popup = null;
    if (view) {
      popup = window.open("", "_blank");
      if (!popup) { setPDFStatus(t.popupBlocked, true); return; }
      popup.opener = null;
      popup.document.body.textContent = t.preparingPDF;
    }
    $("view-pdf").disabled = $("download-pdf").disabled = true;
    setPDFStatus(t.preparingPDF);
    try {
      // Recheck status against the authoritative registry before generating any copy.
      const record = await readPublicRecord(code);
      if (request !== currentRequest) { if (popup) popup.close(); return; }
      if (!isValidRecord(record) || record.status !== "valid") {
        if (popup) popup.close();
        await lookup(code);
        return;
      }
      await ensurePDFLibraries();
      const { buildPDF } = await import("../../certificates/admin/pdf.js");
      const bytes = await buildPDF({
        number: record.number, recipient: record.recipient, program: record.program,
        issuedOn: record.issuedOn, hours: record.hours, token: code
      }, { publicCopy: true });
      if (request !== currentRequest) { if (popup) popup.close(); return; }
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      if (view) {
        if (!popup || popup.closed) { URL.revokeObjectURL(url); return; }
        popup.location.href = url;
        // Keep the object URL available while the PDF viewer may need it.
        setTimeout(() => URL.revokeObjectURL(url), 300000);
      } else {
        const a = document.createElement("a");
        a.href = url; a.download = record.number + "-copia-publica.pdf";
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      setPDFStatus("");
    } catch (error) {
      if (popup && !popup.closed) popup.close();
      if (request === currentRequest) setPDFStatus(t.pdfError, true);
    } finally {
      if (request === currentRequest) $("view-pdf").disabled = $("download-pdf").disabled = false;
    }
  }
  const normalize = value => {
    let token = value.trim();
    if (token.startsWith("https://") || token.startsWith("http://")) {
      try { token = new URL(token).searchParams.get("code") || ""; } catch { return ""; }
    }
    if (numberPattern.test(token.toUpperCase())) return token.toUpperCase();
    token = token.toLowerCase();
    return tokenPattern.test(token) ? token : "";
  };
  function urlFor(code, language) {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "";
    if (code) url.searchParams.set("code", code);
    if (language === "en") url.searchParams.set("lang", "en");
    return url;
  }
  function updateLinks(code) {
    $("lang-es").href = urlFor(code, "es").href;
    $("lang-en").href = urlFor(code, "en").href;
  }
  function showNotice(message, kind) {
    $("notice").textContent = message;
    $("notice").dataset.kind = kind;
    $("notice").hidden = false;
  }
  function isValidRecord(data) {
    if (!data || data.schema !== 1 || !["valid", "revoked"].includes(data.status)) return false;
    if (!["number", "recipient", "program", "issuedOn"].every(key => typeof data[key] === "string" && data[key].trim())) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.issuedOn)) return false;
    const date = new Date(data.issuedOn + "T00:00:00Z");
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === data.issuedOn && Number.isFinite(data.hours) && data.hours > 0;
  }
  async function lookup(raw) {
    const request = ++currentRequest;
    const code = normalize(raw);
    $("result").hidden = true;
    currentRecord = null;
    $("public-pdf").hidden = true;
    $("view-pdf").disabled = $("download-pdf").disabled = false;
    setPDFStatus("");
    $("copy-status").textContent = "";
    if (!code) {
      showNotice(t.invalid, "error");
      updateLinks("");
      history.replaceState(null, "", urlFor("", lang));
      return;
    }
    $("verification-code").value = code;
    history.replaceState(null, "", urlFor(code, lang));
    updateLinks(code);
    showNotice(t.loading, "info");
    try {
      const data = await readPublicRecord(code);
      if (request !== currentRequest) return;
      if (!data) { showNotice(t.missing, "error"); return; }
      if (!isValidRecord(data)) throw new Error("Invalid record");
      $("recipient").textContent = data.recipient;
      $("program").textContent = data.program;
      $("issue-date").textContent = new Intl.DateTimeFormat(lang === "es" ? "es-CO" : "en-GB", {dateStyle: "long", timeZone: "UTC"}).format(new Date(data.issuedOn + "T00:00:00Z"));
      $("hours").textContent = new Intl.NumberFormat(lang === "es" ? "es-CO" : "en-GB").format(data.hours) + " " + t.hourUnit;
      $("number").textContent = data.number;
      const revoked = data.status === "revoked";
      $("result").dataset.status = data.status;
      $("status-mark").textContent = revoked ? "×" : "✓";
      $("result-title").textContent = revoked ? t.revoked : t.valid;
      $("result-message").textContent = revoked ? t.revokedMsg : t.validMsg;
      $("notice").hidden = true;
      $("result").hidden = false;
      if (!revoked) {
        currentRecord = { code, request };
        $("public-pdf").hidden = false;
      }
    } catch {
      if (request === currentRequest) showNotice(t.unavailable, "error");
    }
  }
  if (location.protocol === "file:") {
    $("local-file-warning").hidden = false;
    $("local-file-message").textContent = lang === "es"
      ? "Estás abriendo un archivo local. Para consultar el registro de certificados, utiliza el sitio en línea o un servidor local HTTP."
      : "You are opening a local file. To check the certificate registry, use the live website or a local HTTP server.";
    const liveURL = new URL("https://bio-portal.netlify.app/certificates/");
    liveURL.search = location.search;
    $("local-file-link").href = liveURL.href;
    $("local-file-link").textContent = lang === "es" ? "Abrir verificación en línea" : "Open online verification";
    $("verify-form").addEventListener("submit", event => {
      event.preventDefault();
      const code = normalize($("verification-code").value);
      if (code) liveURL.searchParams.set("code", code);
      location.href = liveURL.href;
    });
    $("lang-es").href = "?lang=es" + (params.has("code") ? "&code=" + encodeURIComponent(params.get("code")) : "");
    $("lang-en").href = "?lang=en" + (params.has("code") ? "&code=" + encodeURIComponent(params.get("code")) : "");
    if (params.has("code")) $("verification-code").value = params.get("code") || "";
    return;
  }
  $("verify-form").addEventListener("submit", event => {
    event.preventDefault();
    lookup($("verification-code").value);
  });
  $("view-pdf").addEventListener("click", () => publicPDF(true));
  $("download-pdf").addEventListener("click", () => publicPDF(false));
  $("copy-link").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); $("copy-status").textContent = t.copied; }
    catch { $("copy-status").textContent = t.copyFail; }
  });
  updateLinks(normalize(params.get("code") || ""));
  if (params.has("code")) lookup(params.get("code") || "");
})();
