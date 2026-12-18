/**
 * Generates a minimal valid single-page PDF Blob URL for sample past papers
 * so the embedded PDF viewer works completely offline without a backend.
 */
function escapePdfText(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

export function createSamplePaperPdfUrl(paper) {
  const lines = [
    `CSS REHBAR - FPSC CSS PAST PAPER (${paper.year})`,
    `${paper.paperCode} | ${paper.subject}`,
    `Title: ${paper.title}`,
    '------------------------------------------------------------',
    'TIME ALLOWED: THREE HOURS | MAXIMUM MARKS: 100',
    'NOTE: Attempt FIVE questions in all, including Question No. 1.',
    '------------------------------------------------------------',
    ...paper.questions.map((q, idx) => `Q${idx + 1}. ${q}`),
    '------------------------------------------------------------',
    'SAMPLE PDF PREVIEW - Replace with official FPSC PDF URL from backend.',
  ];

  const textOps = lines
    .map((line, idx) => {
      const y = 750 - idx * 24;
      const fontSize = idx === 0 ? 14 : 10;
      return `BT /F1 ${fontSize} Tf 50 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const streamContent = `${textOps}\n`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${streamContent.length} >> stream\n${streamContent}endstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}
