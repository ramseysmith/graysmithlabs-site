// Test PDFs for tools/sign/check.py: three pages with a red signature box on each.
//   node tools/sign/fixtures.mjs <out dir>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Node reads .js as CommonJS here, so the ES module goes in as data.
const src = fs.readFileSync(path.join(SITE, "assets/lib/pdf-lib/pdf-lib.esm.min.js"));
const { PDFDocument, StandardFonts, rgb, degrees, PDFOperator } = await import(`data:text/javascript;base64,${src.toString("base64")}`);
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const page = (w, h, text, box) => {
  const p = doc.addPage([w, h]);
  p.drawText(text, { x: 60, y: 420, size: 18, font });
  p.drawRectangle({ ...box, borderColor: rgb(0.9, 0.1, 0.1), borderWidth: 1 });
  return p;
};
// Page 1 leaves a scale switched on at its end, as some generators do; a signature must ignore it.
page(612, 792, "Page one, upright", { x: 80, y: 120, width: 240, height: 80 }).pushOperators(PDFOperator.of("cm", ["0.5", "0", "0", "0.5", "30", "30"]));
// Page 2 is turned 90 degrees and cropped, like a landscape scan.
const two = page(612, 792, "Page two, turned and cropped", { x: 400, y: 200, width: 80, height: 240 });
two.setRotation(degrees(90)); two.setCropBox(40, 100, 520, 600);
page(612, 792, "Page three", { x: 80, y: 120, width: 240, height: 80 }).setRotation(degrees(180));
fs.writeFileSync(path.join(out, "three.pdf"), await doc.save());
fs.writeFileSync(path.join(out, "broken.pdf"), "%PDF-1.7\nnot really a pdf");
fs.writeFileSync(path.join(out, "photo.pdf.txt"), "hello");
