import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { run } from "./process.js";
import { findReceiptTotal } from "./receipt-text.js";

const TAX_HOST = "ofd.soliq.uz";
const require = createRequire(import.meta.url);
let prepared: Promise<unknown> | undefined;

/** WASM faylni CDN'dan emas, node_modules'dan yuklaymiz. */
function prepareScanner(): Promise<unknown> {
  prepared ??= readFile(require.resolve("zxing-wasm/reader/zxing_reader.wasm")).then((wasm) =>
    prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer }, fireImmediately: true }),
  );
  return prepared;
}

export interface ReceiptResult {
  /** So'mda. */
  total: number;
  via: "qr" | "ocr";
  text: string;
}

/** Faqat soliq qo'mitasining https manzili ochiladi: rasmdagi begona havolaga so'rov yuborilmaydi. */
export function taxReceiptUrl(qr: string): URL | undefined {
  try {
    const url = new URL(qr);
    if (url.hostname !== TAX_HOST || url.username || url.port) return undefined;
    url.protocol = "https:";
    return url;
  } catch {
    return undefined;
  }
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(tr|p|div|li|h\d)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, " ");
}

export class ReceiptService {
  async read(image: Buffer): Promise<ReceiptResult | undefined> {
    return (await this.fromQr(image)) ?? (await this.fromOcr(image));
  }

  private async fromQr(image: Buffer): Promise<ReceiptResult | undefined> {
    try {
      await prepareScanner();
      const codes = await readBarcodes(new Uint8Array(image), { formats: ["QRCode"], tryHarder: true });
      const url = codes.map((c) => taxReceiptUrl(c.text)).find(Boolean);
      if (!url) return undefined;
      const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return undefined;
      const text = htmlToText((await res.text()).slice(0, 500_000));
      const total = findReceiptTotal(text);
      return total ? { total, via: "qr", text } : undefined;
    } catch (error) {
      console.warn("QR orqali o'qib bo'lmadi:", error);
      return undefined;
    }
  }

  private async fromOcr(image: Buffer): Promise<ReceiptResult | undefined> {
    const prepared = await run(
      "ffmpeg",
      ["-nostdin", "-loglevel", "error", "-i", "pipe:0", "-vf", "scale='max(iw,1500)':-1,format=gray", "-f", "image2pipe", "-c:v", "png", "pipe:1"],
      image,
    );
    const text = (await run("tesseract", ["stdin", "stdout", "-l", "uzb+rus+eng", "--psm", "6"], prepared)).toString("utf8");
    const total = findReceiptTotal(text);
    return total ? { total, via: "ocr", text } : undefined;
  }
}
