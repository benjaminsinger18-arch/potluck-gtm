import { toCsv } from "@potluck/core";
import type { TextItem } from "pdfjs-dist/types/src/display/api";

export const SHEET_TYPES = ".csv,.tsv,.txt,.xlsx,.xml,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Any supported file as CSV text. Everything is read in the browser; nothing is uploaded. */
export async function readSheet(f: File): Promise<string> {
  const head = new Uint8Array(await f.slice(0, 8).arrayBuffer()), starts = (...b: number[]) => b.every((x, i) => head[i] === x);
  // By content, since files are often misnamed.
  if (starts(0x25, 0x50, 0x44, 0x46)) return table(await pdfRows(await f.arrayBuffer()));
  if (starts(0x50, 0x4b)) return table(await xlsxRows(await f.arrayBuffer()));
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("Save it as .xlsx first"); // old .xls, or a password on an .xlsx
  if (/\.(?:xlsx?|pdf)$/i.test(f.name)) throw new Error("Can't read this file");
  const text = await f.text();
  if (/^\uFEFF?\s*<\?xml/.test(text)) return table(oldXmlRows(xml(text)));
  return text;
}

export const DOC_TYPES = ".txt,.md,.pdf,.docx,.csv,.xlsx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Any document as plain text, read in the browser. Word headings keep a "#" so their sections can be told apart. */
export async function readDoc(f: File): Promise<string> {
  if (f.size > 20_000_000) throw new Error("Use a file under 20 MB");
  const head = new Uint8Array(await f.slice(0, 8).arrayBuffer()), starts = (...b: number[]) => b.every((x, i) => head[i] === x);
  let text: string;
  if (starts(0x25, 0x50, 0x44, 0x46)) text = (await pdfPages(await f.arrayBuffer())).map(pageText).join("\n\n");
  else if (starts(0x50, 0x4b)) {
    const doc = await (await unzip(await f.arrayBuffer()))("word/document.xml");
    if (!doc) return readSheet(f);
    text = all(xml(doc), "p").map((p) => {
      const t = [...p.getElementsByTagNameNS("*", "*")].map((n) => (n.localName === "t" ? n.textContent : n.localName === "tab" && n.parentElement?.localName === "r" ? "\t" : n.localName === "br" ? "\n" : "")).join("");
      return t.trim() && /^(?:heading|title)/i.test(all(p, "pStyle")[0]?.getAttribute("w:val") ?? "") ? `# ${t}` : t;
    }).join("\n");
  } else if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("Save it as .docx first");
  else text = (await f.text()).replace(/^\uFEFF/, "");
  if (/\u0000/.test(text)) throw new Error("Can't read this file");
  if (!text.trim()) throw new Error("Empty file");
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

/** Words of one page back into lines, top to bottom. A bigger gap means a new paragraph. */
function pageText(words: Word[]): string {
  const lines: { y: number; h: number; w: Word[] }[] = [];
  for (const w of [...words].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = lines.at(-1);
    if (l && Math.abs(l.y - w.y) < Math.max(l.h, w.h) * 0.5) l.w.push(w); else lines.push({ y: w.y, h: w.h, w: [w] });
  }
  return lines.map((l, i) => { const p = lines[i - 1]; return (p && p.y - l.y > Math.max(p.h, l.h) * 1.9 ? "\n" : "") + l.w.sort((a, b) => a.x - b.x).map((w) => w.s.trim()).join(" "); }).join("\n");
}

/** Titles above the table are dropped, so the first line is the header. */
function table(rows: string[][]): string {
  const full = (r: string[]) => r.filter((c) => c.trim()).length;
  const used = rows.filter((r) => full(r)), wide = used.some((r) => full(r) > 1);
  const from = wide ? used.findIndex((r) => full(r) > 1) : 0;
  if (!used.length) throw new Error("Empty file");
  return toCsv(used.slice(from));
}

/* ---------- Excel: a zip of XML files ---------- */

async function unzip(buf: ArrayBuffer): Promise<(name: string) => Promise<string | null>> {
  const v = new DataView(buf), files = new Map<string, { at: number; size: number; packed: boolean }>();
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Can't read this file");
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(p, true) === 0x02014b50; n--) {
    const len = v.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(new Uint8Array(buf, p + 46, len)), { at: v.getUint32(p + 42, true), size: v.getUint32(p + 20, true), packed: v.getUint16(p + 10, true) === 8 });
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = files.get(name);
    if (!f) return null;
    const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = new Blob([new Uint8Array(buf, from, f.size)]);
    return f.packed ? new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : raw.text();
  };
}

const xml = (t: string) => new DOMParser().parseFromString(t, "application/xml");
const all = (n: Document | Element, tag: string) => [...n.getElementsByTagNameNS("*", tag)];
/** Text of a cell, without the reading aids (rPh) that Japanese files carry. */
const words = (n: Element) => all(n, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent ?? "").join("");

async function xlsxRows(buf: ArrayBuffer): Promise<string[][]> {
  const open = await unzip(buf), book = await open("xl/workbook.xml");
  if (!book) throw new Error("Can't read this file"); // a zip, but not a workbook
  const doc = xml(book), rels = new Map(all(xml((await open("xl/_rels/workbook.xml.rels")) ?? "<x/>"), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));
  const shared = all(xml((await open("xl/sharedStrings.xml")) ?? "<x/>"), "si").map(words);
  const styles = xml((await open("xl/styles.xml")) ?? "<x/>");
  const custom = new Map(all(styles, "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), (f.getAttribute("formatCode") ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")]));
  const dates = all(styles, "cellXfs").flatMap((x) => all(x, "xf")).map((x) => { const id = Number(x.getAttribute("numFmtId")); return (id >= 14 && id <= 17) || id === 22 || /[yd]/i.test(custom.get(id) ?? ""); });
  const shift = /^(?:1|true)$/.test(all(doc, "workbookPr")[0]?.getAttribute("date1904") ?? "") ? 1462 : 0;
  // The first visible sheet with anything on it.
  for (const s of all(doc, "sheet")) {
    if (/hidden/i.test(s.getAttribute("state") ?? "")) continue;
    const id = [...s.attributes].find((a) => a.localName === "id" && a.name !== "sheetId" && a.name.includes(":"))?.value, target = rels.get(id ?? "") ?? "";
    const text = await open(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (!text) continue;
    const rows = all(xml(text), "row").map((r) => {
      const out: string[] = [];
      for (const c of all(r, "c")) {
        const col = [...(c.getAttribute("r") ?? "").replace(/\d/g, "")].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1, i = col >= 0 ? col : out.length;
        while (out.length < i) out.push("");
        const t = c.getAttribute("t"), v = all(c, "v")[0]?.textContent ?? "";
        out[i] = t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? words(c) : t === "b" ? (v === "1" ? "TRUE" : "FALSE") : t === "e" ? ""
          : !t || t === "n" ? (v && dates[Number(c.getAttribute("s") ?? -1)] ? new Date(Math.round((Number(v) + shift - 25569) * 86400) * 1000).toISOString().slice(0, 10) : v) : v;
      }
      return out;
    });
    if (rows.some((r) => r.some((c) => c.trim()))) return rows;
  }
  throw new Error("Empty file");
}

/** Excel 2003 XML, which some shop systems still export. A cell can say which column it sits in. */
function oldXmlRows(doc: Document): string[][] {
  const at = (e: Element) => Number(e.getAttributeNS("urn:schemas-microsoft-com:office:spreadsheet", "Index"));
  for (const sheet of all(doc, "Worksheet")) {
    const rows = all(sheet, "Row").map((r) => {
      const out: string[] = [];
      for (const c of all(r, "Cell")) { while (out.length < at(c) - 1) out.push(""); out.push(all(c, "Data")[0]?.textContent?.trim() ?? ""); }
      return out;
    });
    if (rows.some((r) => r.some(Boolean))) return rows;
  }
  throw new Error("Can't read this file"); // some other XML
}

/* ---------- PDF: words with positions, put back into rows and columns ---------- */

export interface Word { s: string; x: number; y: number; w: number; h: number }
interface Cell { s: string; x: number; end: number }

const pdfRows = async (data: ArrayBuffer) => pagesToRows(await pdfPages(data));

async function pdfPages(data: ArrayBuffer): Promise<Word[][]> {
  // Loaded only when a PDF is opened: it is bigger than the rest of the app.
  const [{ getDocument, GlobalWorkerOptions }, { default: PdfWorker }] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?worker")]);
  const worker = new PdfWorker();
  GlobalWorkerOptions.workerPort = worker;
  try {
    const doc = await getDocument({ data }).promise, pages: Word[][] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 200); i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      pages.push(c.items.filter((t): t is TextItem => "str" in t && !!t.str.trim()).map((t) => ({ s: t.str, x: t.transform[4], y: t.transform[5], w: t.width, h: t.height || Math.abs(t.transform[3]) || 10 })));
    }
    if (!pages.some((p) => p.length)) throw new Error("No text in this PDF"); // a scan
    return pages;
  } catch (e) {
    const m = (e as Error).name;
    throw m === "PasswordException" ? new Error("This PDF has a password") : m === "InvalidPDFException" ? new Error("Can't read this file") : e;
  } finally { GlobalWorkerOptions.workerPort = null; worker.terminate(); }
}

export function pagesToRows(pages: Word[][]): string[][] {
  const lines: { cells: Cell[]; y: number; h: number; page: number }[] = [];
  pages.forEach((words, page) => {
    const rows: Word[][] = [];
    for (const w of [...words].sort((a, b) => b.y - a.y)) {
      const r = rows.at(-1);
      if (r && Math.abs(r[0]!.y - w.y) < Math.min(r[0]!.h, w.h) * 0.5) r.push(w); else rows.push([w]);
    }
    for (const r of rows) {
      const cells: Cell[] = [];
      for (const w of r.sort((a, b) => a.x - b.x)) {
        const last = cells.at(-1), gap = last ? w.x - last.end : 0;
        // A gap wider than a word space starts the next column.
        if (last && gap < w.h * 0.7) { last.s += (gap > w.h * 0.12 && !/\s$/.test(last.s) ? " " : "") + w.s; last.end = Math.max(last.end, w.x + w.w); }
        else cells.push({ s: w.s, x: w.x, end: w.x + w.w });
      }
      lines.push({ cells, y: r[0]!.y, h: r[0]!.h, page });
    }
  });
  const count = new Map<number, number>();
  for (const l of lines) if (l.cells.length > 1) count.set(l.cells.length, (count.get(l.cells.length) ?? 0) + 1);
  const usual = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];
  // No columns at all: a plain list, one name a line.
  if (!usual) return [["company"], ...lines.map((l) => [l.cells[0]!.s.trim()]).filter(([s], i) => i || !/^(?:company|companies|name)$/i.test(s!))];
  const at = lines.findIndex((l) => l.cells.length >= usual), cols = lines[at]!.cells, head = cols.map((c) => c.s.trim());
  const out = [head];
  let prev: (typeof lines)[number] | undefined;
  for (const l of lines.slice(at + 1)) {
    const row = head.map(() => "");
    for (const c of l.cells) {
      const over = cols.map((k) => Math.min(k.end, c.end) - Math.max(k.x, c.x));
      const i = over.indexOf(Math.max(...over)); // the most overlap, else the smallest gap
      row[i] = `${row[i]} ${c.s}`.trim();
    }
    if (row.join("|") === head.join("|")) continue; // the header again on a new page
    const wrapped = !row[0] && prev && prev.page === l.page && prev.y - l.y < l.h * 1.7;
    if (wrapped) out[out.length - 1] = out.at(-1)!.map((c, i) => `${c} ${row[i]}`.trim()); else out.push(row);
    prev = l;
  }
  return out;
}
