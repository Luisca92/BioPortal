import { siteRoot } from "../firebase-config.js";
export function verificationURL(token) {
  return siteRoot.replace(/\/$/, "") + "/certificates/?code=" + token;
}
export async function buildPDF(record, deps = {}) {
  const lib = deps.pdfLib || globalThis.PDFLib;
  const qrFactory = deps.qrFactory || globalThis.qrcode;
  if (!lib || !qrFactory)
    throw new Error(
      "No se cargó el generador PDF/QR. Revisa la conexión e intenta descargar nuevamente.",
    );
  const { PDFDocument, StandardFonts, rgb } = lib;
  const doc = await PDFDocument.create();
  doc.setTitle(record.number + " | BioPortal");
  doc.setAuthor("BioPortal");
  const page = doc.addPage([792, 612]);
  const regular = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const charcoal = rgb(0.216, 0.251, 0.286),
    black = rgb(0, 0, 0);
  const getAsset =
    deps.getAsset ||
    (async (name) => {
      const res = await fetch(new URL("../template/" + name, import.meta.url));
      if (!res.ok) throw new Error("No se pudo cargar la plantilla.");
      return new Uint8Array(await res.arrayBuffer());
    });
  const border = await doc.embedPng(await getAsset("border.png"));
  const logo = await doc.embedPng(await getAsset("logo.png"));
  page.drawImage(border, {
    x: 5,
    y: 5,
    width: 782,
    height: 602,
    opacity: 0.55,
  });
  const lw = 317,
    lh = (lw * logo.height) / logo.width;
  page.drawImage(logo, {
    x: (792 - lw) / 2,
    y: 550 - lh,
    width: lw,
    height: lh,
  });
  function line(
    str,
    y,
    size,
    font = regular,
    color = black,
    center = 396,
    maxWidth = 560,
    min = 10,
  ) {
    let s = size;
    while (font.widthOfTextAtSize(str, s) > maxWidth && s > min) s -= 0.5;
    const width = font.widthOfTextAtSize(str, s);
    if (width > maxWidth)
      throw new Error("Texto demasiado largo para la plantilla: " + str);
    page.drawText(str, { x: center - width / 2, y, size: s, font, color });
  }
  line("Hace constar que", 418, 15);
  line(record.recipient, 370, 31, bold, charcoal, 396, 590, 14);
  if (deps.publicCopy) {
    line(
      "Copia pública de verificación · Documento de identidad reservado",
      348,
      12,
      regular,
      charcoal,
      396,
      570,
      10,
    );
  } else {
    line(
      "Con documento de identidad n.° " + record.identity,
      348,
      15,
      regular,
      black,
      396,
      570,
      10,
    );
  }
  line("ha completado satisfactoriamente el", 306, 15);
  const words = record.program.toLocaleUpperCase("es-CO").trim().split(/\s+/);
  // Pick a balanced two-line heading without exceeding the original text area.
  const whole = words.join(" ");
  let lines = [whole];
  if (bold.widthOfTextAtSize(whole, 30) > 575 && words.length > 1) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const candidate = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const widths = candidate.map((x) => bold.widthOfTextAtSize(x, 30));
      const score =
        Math.max(...widths) + Math.abs(widths[0] - widths[1]) * 0.15;
      if (score < best) {
        best = score;
        lines = candidate;
      }
    }
  }
  const titleSize = Math.min(
    31,
    ...lines.map((x) => (30 * 575) / bold.widthOfTextAtSize(x, 30)),
  );
  if (titleSize < 12)
    throw new Error("El nombre del programa es demasiado largo.");
  lines.forEach((s, i) =>
    line(
      s,
      lines.length === 1 ? 251 : 268 - i * 36,
      titleSize,
      bold,
      charcoal,
      396,
      575,
      12,
    ),
  );
  const formatted = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(record.issuedOn + "T00:00:00Z"));
  const hours = new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 8,
  }).format(record.hours);
  line("Con una intensidad horaria de " + hours + " horas", 175, 15);
  line("Expedido el " + formatted, 155, 15);
  if (!deps.publicCopy) {
    const signature = await doc.embedPng(await getAsset("signature.png"));
    const scale = Math.min(180 / signature.width, 48 / signature.height);
    const width = signature.width * scale,
      height = signature.height * scale;
    page.drawImage(signature, {
      x: 396 - width / 2,
      y: 107 + (46 - height) / 2,
      width,
      height,
    });
  }
  page.drawLine({
    start: { x: 260, y: 107 },
    end: { x: 532, y: 107 },
    thickness: 1.15,
    color: black,
  });
  line("Luis Carlos Beltrán Lacouture", 85, 15, bold);
  line("Biólogo, PhD | Fundador y director de BioPortal", 70, 11.5, bold);
  const qr = qrFactory(0, "M");
  qr.addData(verificationURL(record.token));
  qr.make();
  const n = qr.getModuleCount(),
    size = 76,
    unit = size / (n + 8),
    x = 675 - size / 2,
    y = 92;
  page.drawRectangle({ x, y, width: size, height: size, color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c))
        page.drawRectangle({
          x: x + (c + 4) * unit,
          y: y + (n - r + 3) * unit,
          width: unit + 0.01,
          height: unit + 0.01,
          color: black,
        });
  line("Verificar certificado", 87, 8, regular, charcoal, 675, 110);
  line("Certificado n.°", 72, 11, bold, charcoal, 675, 120);
  line(record.number, 58, 11, bold, charcoal, 675, 125);
  return doc.save();
}
export async function downloadPDF(record) {
  const bytes = await buildPDF(record);
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = record.number + ".pdf";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
