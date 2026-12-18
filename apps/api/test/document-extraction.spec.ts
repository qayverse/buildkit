import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { parseCsvRateCard } from "../src/authoring/document-parser";
import {
  extractBinaryDocument,
  assertSafeZip,
} from "../src/authoring/binary-extraction";
function pdf() {
  const content = "BT /F1 12 Tf 40 700 Td (Printing sheet 2.50) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
  ];
  let text = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((value, index) => {
    offsets.push(Buffer.byteLength(text));
    text += index + 1 + " 0 obj\n" + value + "\nendobj\n";
  });
  const xref = Buffer.byteLength(text);
  text +=
    "xref\n0 6\n0000000000 65535 f \n" +
    offsets
      .slice(1)
      .map((offset) => String(offset).padStart(10, "0") + " 00000 n \n")
      .join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF";
  return Buffer.from(text);
}
describe("Real bounded document extraction", () => {
  it("parses quoted CSV, preserves unique rows and flags invalid numeric rates", () => {
    const result = parseCsvRateCard(
      'item,unit,rate\n"Small, printed label",sheet,2.50\nRepeat,item,3\nRepeat,item,4\nBad,item,price1oops',
    );
    expect(result.rates[0]?.label).toBe("Small, printed label");
    expect(new Set(result.rates.map((row) => row.id)).size).toBe(4);
    expect(result.rates[3]?.confidence).toBe("low");
    expect(() => parseCsvRateCard('item,rate\n"unterminated,3')).toThrow();
  });
  it("extracts real XLSX bytes in a bounded worker", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Rates");
    sheet.addRows([
      ["item", "unit", "rate"],
      ["Printing", "sheet", 2.5],
    ]);
    const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    const result = parseCsvRateCard(
      await extractBinaryDocument(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        bytes,
      ),
    );
    expect(result.rates[0]?.rate).toBe(2.5);
    expect(() => assertSafeZip(Buffer.from("PKgarbage"))).toThrow();
  }, 30000);
  it("extracts a real text PDF without executing document scripts", async () => {
    const result = parseCsvRateCard(
      await extractBinaryDocument("application/pdf", pdf()),
    );
    expect(result.rates[0]?.label).toBe("Printing");
    expect(result.rates[0]?.rate).toBe(2.5);
  }, 30000);
  it("rejects spreadsheet formulas instead of treating cached values as authoritative", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Rates");
    sheet.addRows([
      ["item", "unit", "rate"],
      ["Formula", "sheet", { formula: "1+1", result: 2 }],
    ]);
    const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    await expect(
      extractBinaryDocument(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        bytes,
      ),
    ).rejects.toThrow();
  }, 30000);
});
