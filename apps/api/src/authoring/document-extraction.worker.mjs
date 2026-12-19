import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
const buffer = Buffer.from(workerData.bytes);
const csv = (rows) =>
  rows
    .map((row) =>
      row
        .map((value) => '"' + String(value ?? "").replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\n");
async function extract() {
  if (workerData.mimeType === "application/pdf") {
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loading = getDocument({
      data: new Uint8Array(buffer),
      standardFontDataUrl:
        join(
          dirname(
            createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
          ),
          "standard_fonts",
        ).replaceAll("\\", "/") + "/",
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true,
      maxImageSize: 0,
      stopAtErrors: true,
    });
    let document;
    try {
      document = await loading.promise;
      if (document.numPages > 30) throw Error("PDF_LIMIT");
      let text = "";
      for (let number = 1; number <= document.numPages; number++) {
        const page = await document.getPage(number);
        const content = await page.getTextContent();
        for (const item of content.items) {
          if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
          if (text.length > 2000000) throw Error("PDF_LIMIT");
        }
        page.cleanup();
      }
      const rows = [["item", "unit", "rate"]];
      for (const line of text.split(/\r?\n/)) {
        const match = line
          .trim()
          .match(
            /^(.+?)\s+([a-zA-Z]{1,32})\s+((?:(?:USD|PKR|EUR|GBP|[$\u00a3\u20ac])\s*)?[\d,.]+)$/i,
          );
        if (match) rows.push([match[1], match[2], match[3]]);
        if (rows.length > 501) throw Error("ROW_LIMIT");
      }
      if (rows.length === 1) throw Error("PDF_TEXT_REVIEW_REQUIRED");
      return csv(rows);
    } finally {
      await loading.destroy();
    }
  }
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer, {
    ignoreNodes: ["drawing", "picture", "extLst"],
  });
  const sheet = workbook.worksheets[0];
  if (
    !sheet ||
    sheet.rowCount > 501 ||
    sheet.columnCount > 20 ||
    workbook.worksheets.length > 10
  )
    throw Error("SHEET_LIMIT");
  const rows = [];
  sheet.eachRow((row) => {
    const values = [];
    for (let i = 1; i <= sheet.columnCount; i++) {
      const cell = row.getCell(i);
      if (cell.type === ExcelJS.ValueType.Formula)
        throw Error("SPREADSHEET_FORMULA_REQUIRES_REVIEW");
      values.push(cell.text);
    }
    rows.push(values);
  });
  return csv(rows);
}
extract()
  .then((text) => parentPort.postMessage({ text }))
  .catch((error) => {
    return parentPort.postMessage({
      error: [
        "PDF_LIMIT",
        "ROW_LIMIT",
        "PDF_TEXT_REVIEW_REQUIRED",
        "SHEET_LIMIT",
        "SPREADSHEET_FORMULA_REQUIRES_REVIEW",
      ].includes(error.message)
        ? error.message
        : "DOCUMENT_EXTRACTION_FAILED",
    });
  });
