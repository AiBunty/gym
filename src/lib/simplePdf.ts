function toAscii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

function escapePdfText(value: string): string {
  return toAscii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toAscii(text);
  if (!clean) return [""];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if ((current + " " + word).trim().length <= maxChars) {
      current = (current + " " + word).trim();
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export function buildSimplePdfBuffer(title: string, lines: string[]): Buffer {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 50;
  const fontSize = 11;
  const titleSize = 16;
  const lineHeight = 16;

  const wrapped: string[] = [];
  for (const line of lines) {
    if (line === "") wrapped.push("");
    else wrapped.push(...wrapText(line, 92));
  }

  const maxLinesFirstPage = 42;
  const maxLinesNextPage = 45;
  const pages: string[][] = [];
  let index = 0;
  pages.push(wrapped.slice(0, maxLinesFirstPage));
  index = maxLinesFirstPage;
  while (index < wrapped.length) {
    pages.push(wrapped.slice(index, index + maxLinesNextPage));
    index += maxLinesNextPage;
  }

  const objects: string[] = [];
  const pageObjectNumbers: number[] = [];
  const firstPageObj = 4;

  const pageContents: { pageObjNum: number; content: string }[] = pages.map((pageLines, pageIdx) => {
    let y = pageHeight - margin;
    let stream = "";
    if (pageIdx === 0) {
      stream += `BT /F1 ${titleSize} Tf ${margin} ${y} Td (${escapePdfText(title)}) Tj ET\n`;
      y -= lineHeight + 8;
    }
    for (const l of pageLines) {
      if (l === "") {
        y -= lineHeight;
        continue;
      }
      stream += `BT /F1 ${fontSize} Tf ${margin} ${y.toFixed(2)} Td (${escapePdfText(l)}) Tj ET\n`;
      y -= lineHeight;
    }
    const pageObjNum = firstPageObj + pageIdx * 2;
    pageObjectNumbers.push(pageObjNum);
    return { pageObjNum, content: stream };
  });

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjectNumbers.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  for (const pc of pageContents) {
    const contentObjNum = pc.pageObjNum + 1;
    objects[pc.pageObjNum] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjNum} 0 R >>`;
    objects[contentObjNum] = `<< /Length ${Buffer.byteLength(pc.content, "latin1")} >>\nstream\n${pc.content}endstream`;
  }

  const totalObjects = objects.length - 1;
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let i = 1; i <= totalObjects; i++) {
    offsets[i] = Buffer.byteLength(pdf, "latin1");
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${totalObjects + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= totalObjects; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
