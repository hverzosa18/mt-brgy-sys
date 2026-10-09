import { existsSync } from 'node:fs';
import PDFDocument from 'pdfkit';

/**
 * Renders a barangay certificate (spec Phase 6: "Printable certificates (PDF)") with PDFKit's
 * built-in Times/Helvetica fonts — no font files to ship. A4 portrait.
 */

const INK = '#1f2a2b';
const MUTED = '#5b6b6c';
const TEAL = '#0b4f4c';
const RULE = '#b8c7c6';

/** The 14 standard PDF fonts only cover Latin-1; map common extras and drop the rest. */
const clean = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/₱/g, 'PHP ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, (ch) => ch.normalize('NFD').replace(/[^\x20-\x7e]/g, ''));

const formatLongDate = (iso) =>
  iso ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '-';

const peso = (n) => (n === null || n === undefined ? 'Free of charge' : `PHP ${Number(n).toFixed(2)}`);

/** Paragraph built from [text, bold?] runs, justified, first-line indent. */
function paragraph(doc, runs, { indent = 36 } = {}) {
  runs.forEach(([text, bold], i) => {
    doc
      .font(bold ? 'Times-Bold' : 'Times-Roman')
      .text(clean(text), { continued: i < runs.length - 1, align: 'justify', indent: i === 0 ? indent : 0, lineGap: 4 });
  });
  doc.moveDown(0.9);
}

function bodyRuns(d) {
  const r = d.resident;
  const he = r.sex === 'female' ? 'she' : 'he';
  const He = he[0].toUpperCase() + he.slice(1);
  const person = [`${r.age} years old`, r.civilStatus].filter(Boolean).join(', ');
  const where = `${r.address ? `${r.address}, ` : ''}${d.barangay.shortPlace}`;
  const purpose = [['This certification is issued upon the request of the above-named person for '], [d.purpose, true], ['.']];

  switch (d.type) {
    case 'barangay_clearance':
      return [
        [['This is to certify that '], [r.name, true], [`, ${person}, and a resident of ${where}, is known to be of good moral character and a law-abiding citizen of this community.`]],
        [[`This further certifies that, as of this date, ${he} has no derogatory record or pending complaint filed in this barangay.`]],
        purpose,
      ];
    case 'residency':
      return [
        [
          ['This is to certify that '],
          [r.name, true],
          [`, ${person}, born on ${formatLongDate(r.birthDate)}, is a bona fide resident of ${where}.`],
        ],
        ...(r.householdNo ? [[[`${He} is listed in the records of this barangay as a member of Household No. ${r.householdNo}.`]]] : []),
        purpose,
      ];
    case 'indigency':
      return [
        [
          ['This is to certify that '],
          [r.name, true],
          [`, ${person}, a resident of ${where}, belongs to an indigent family in this barangay`],
          [r.householdIncome ? `, with a reported monthly household income of ${r.householdIncome}.` : '.'],
        ],
        [[`Based on the records of this office, ${he} is in need of financial assistance.`]],
        purpose,
      ];
    default:
      return [purpose];
  }
}

/** Streams the certificate into `stream` (an Express response). */
export function renderCertificate(d, stream) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 54, bottom: 48, left: 64, right: 64 },
    info: { Title: `${d.title} - ${d.controlNo}`, Author: `Barangay ${d.barangay.name}`, Subject: d.title },
  });
  doc.pipe(stream);

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const right = left + width;

  // ─── Letterhead ──────────────────────────────────────────────────────
  doc.fillColor(MUTED).font('Times-Roman').fontSize(11);
  doc.text('Republic of the Philippines', left, 54, { width, align: 'center' });
  doc.text(clean(d.barangay.provinceLine), { width, align: 'center' });
  doc.text(clean(d.barangay.cityLine), { width, align: 'center' });
  doc.moveDown(0.3);
  doc.fillColor(TEAL).font('Times-Bold').fontSize(18).text(clean(`BARANGAY ${d.barangay.name.toUpperCase()}`), { width, align: 'center' });
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(8.5).text('OFFICE OF THE PUNONG BARANGAY', { width, align: 'center', characterSpacing: 1.5 });
  if (d.barangay.contact || d.barangay.address) {
    doc.font('Helvetica').fontSize(8).fillColor(MUTED);
    doc.text(clean([d.barangay.address, d.barangay.contact && `Tel. ${d.barangay.contact}`].filter(Boolean).join('  ·  ')), { width, align: 'center' });
  }

  let y = doc.y + 10;
  doc.moveTo(left, y).lineTo(right, y).lineWidth(2).strokeColor(TEAL).stroke();
  doc.moveTo(left, y + 3).lineTo(right, y + 3).lineWidth(0.6).strokeColor(TEAL).stroke();

  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(`Control No. ${d.controlNo}`, left, y + 10, { width, align: 'right' });

  // ─── Title & body ────────────────────────────────────────────────────
  doc.fillColor(INK).font('Times-Bold').fontSize(22).text(d.title.toUpperCase(), left, y + 34, { width, align: 'center', characterSpacing: 1 });
  doc.moveDown(1.4);
  doc.font('Times-Bold').fontSize(12).text('TO WHOM IT MAY CONCERN:', left, doc.y, { width });
  doc.moveDown(0.9);
  doc.fontSize(12).fillColor(INK);
  for (const runs of bodyRuns(d)) paragraph(doc, runs);
  paragraph(doc, [[`Issued this ${d.issuedDay} day of ${d.issuedMonthYear} at ${d.barangay.shortPlace}.`]]);

  // ─── Signatures ──────────────────────────────────────────────────────
  y = Math.max(doc.y + 24, 560);
  const sigW = 210;
  const sigX = right - sigW;
  doc.moveTo(sigX, y + 30).lineTo(right, y + 30).lineWidth(0.8).strokeColor(INK).stroke();
  doc.font('Times-Bold').fontSize(12).fillColor(INK).text(clean((d.signatory ?? '').toUpperCase()) || ' ', sigX, y + 14, { width: sigW, align: 'center' });
  doc.font('Times-Roman').fontSize(11).fillColor(MUTED).text('Punong Barangay', sigX, y + 34, { width: sigW, align: 'center' });

  // Applicant: photo, thumbmark, signature (bottom-left)
  const box = 78;
  if (d.resident.photoPath && existsSync(d.resident.photoPath)) {
    try {
      doc.image(d.resident.photoPath, left, y - 10, { fit: [box, box], align: 'center', valign: 'center' });
    } catch {
      /* unreadable image: leave the box empty */
    }
  }
  doc.rect(left, y - 10, box, box).lineWidth(0.6).strokeColor(RULE).stroke();
  doc.rect(left + box + 12, y - 10, box, box).lineWidth(0.6).strokeColor(RULE).stroke();
  doc.font('Helvetica').fontSize(7).fillColor(MUTED);
  if (!d.resident.photoPath) doc.text('1x1 photo', left, y + box / 2 - 14, { width: box, align: 'center' });
  doc.text('Right thumbmark', left + box + 12, y + box - 22, { width: box, align: 'center' });
  const appY = y + box + 12;
  doc.moveTo(left, appY + 14).lineTo(left + box * 2 + 12, appY + 14).lineWidth(0.6).strokeColor(INK).stroke();
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text("Applicant's signature", left, appY + 18, { width: box * 2 + 12, align: 'center' });

  if (d.secretary) {
    doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(clean(`Attested: ${d.secretary}, Barangay Secretary`), sigX, appY + 18, { width: sigW, align: 'center' });
  }

  // ─── Footer: issuance details ────────────────────────────────────────
  const fy = doc.page.height - doc.page.margins.bottom - 62;
  doc.moveTo(left, fy).lineTo(right, fy).lineWidth(0.6).strokeColor(RULE).stroke();
  const cols = [
    ['Control No.', d.controlNo],
    ['O.R. No.', d.orNumber || '-'],
    ['Amount paid', peso(d.amount)],
    ['Date issued', formatLongDate(d.issuedOn)],
    ['Valid until', formatLongDate(d.validUntil)],
  ];
  const colW = width / cols.length;
  cols.forEach(([label, value], i) => {
    doc.font('Helvetica').fontSize(7).fillColor(MUTED).text(label.toUpperCase(), left + i * colW, fy + 8, { width: colW - 6, characterSpacing: 0.5 });
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(INK).text(clean(value), left + i * colW, fy + 18, { width: colW - 6 });
  });
  doc.font('Helvetica-Oblique').fontSize(7).fillColor(MUTED).text(
    clean(
      `Not valid without the official dry seal. Any erasure or alteration voids this certificate.${d.issuedByName ? ` Prepared by ${d.issuedByName}.` : ''}`
    ),
    left,
    fy + 38,
    { width, align: 'center' }
  );

  doc.end();
  return doc;
}
