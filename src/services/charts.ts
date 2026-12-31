import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import { categoryById } from "../domain/categories.js";
import type { BudgetStatus, Report } from "./reports.js";

/** iOS uslubidagi kartochkalar: SVG qo'lda chiziladi va PNG'ga o'giriladi. */

export type Theme = "dark" | "light";

const THEMES = {
  dark: { bg: "#000000", card: "#1c1c1e", text: "#ffffff", muted: "#8e8e93", line: "#38383a", green: "#30d158", red: "#ff453a", orange: "#ff9f0a" },
  light: { bg: "#f2f2f7", card: "#ffffff", text: "#000000", muted: "#8a8a8e", line: "#e5e5ea", green: "#34c759", red: "#ff3b30", orange: "#ff9500" },
};
type Palette = (typeof THEMES)[Theme];

const require = createRequire(import.meta.url);
/** Shrift paket ichidan olinadi: natija har qanday qurilmada bir xil. */
const FONT_FILES = ["400Regular/Inter_400Regular", "500Medium/Inter_500Medium", "600SemiBold/Inter_600SemiBold", "700Bold/Inter_700Bold"].map(
  (f) => require.resolve(`@expo-google-fonts/inter/${f}.ttf`),
);

const WIDTH = 1080;
const MARGIN = 40;
const PAD = 48;
const INNER = WIDTH - 2 * MARGIN;
const LEFT = MARGIN + PAD;
const RIGHT = WIDTH - MARGIN - PAD;
const GAP = 32;

export function short(value: number): string {
  if (Math.abs(value) >= 1e9) return `${+(value / 1e9).toFixed(1)} mlrd`;
  if (Math.abs(value) >= 1e6) return `${+(value / 1e6).toFixed(1)} mln`;
  if (Math.abs(value) >= 1e3) return `${+(value / 1e3).toFixed(1)} ming`;
  return String(Math.round(value));
}

const grouped = (value: number) => Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface TextStyle {
  size: number;
  fill: string;
  weight?: 400 | 500 | 600 | 700;
  anchor?: "start" | "middle" | "end";
}

const text = (x: number, y: number, value: string, { size, fill, weight = 400, anchor = "start" }: TextStyle) =>
  `<text x="${x}" y="${y}" font-family="Inter" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${escapeXml(value)}</text>`;
const rect = (x: number, y: number, w: number, h: number, r: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${Math.max(w, 0)}" height="${h}" rx="${r}" fill="${fill}"/>`;
const card = (y: number, height: number, p: Palette) => rect(MARGIN, y, INNER, height, 44, p.card);

/** iOS Sozlamalaridagi kabi rangli kvadrat belgi (emoji o'rniga bosh harf). */
const icon = (x: number, y: number, color: string, name: string) =>
  rect(x, y, 68, 68, 18, color) + text(x + 34, y + 46, name.charAt(0), { size: 34, weight: 700, fill: "#ffffff", anchor: "middle" });

function header(title: string, subtitle: string, p: Palette): string {
  return text(MARGIN + 12, 80, subtitle.toUpperCase(), { size: 28, weight: 600, fill: p.muted }) +
    text(MARGIN + 12, 156, title, { size: 68, weight: 700, fill: p.text });
}

function render(body: string, height: number, p: Palette): Buffer {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}">${rect(0, 0, WIDTH, height, 0, p.bg)}${body}</svg>`;
  return new Resvg(svg, { font: { loadSystemFonts: false, fontFiles: FONT_FILES, defaultFontFamily: "Inter" } }).render().asPng();
}

function summaryCard(report: Report, y: number, p: Palette) {
  const net = report.income - report.expense;
  const half = (INNER - 2 * PAD - GAP) / 2;
  const pill = (x: number, label: string, value: number, color: string) =>
    rect(x, y + 190, half, 150, 28, p.bg) +
    `<circle cx="${x + 36}" cy="${y + 232}" r="10" fill="${color}"/>` +
    text(x + 58, y + 242, label, { size: 28, weight: 500, fill: p.muted }) +
    text(x + 28, y + 308, short(value), { size: 52, weight: 700, fill: p.text });
  const svg =
    card(y, 376, p) +
    text(LEFT, y + 66, "Farq (so'm)", { size: 30, weight: 500, fill: p.muted }) +
    text(LEFT, y + 148, `${net > 0 ? "+" : net < 0 ? "−" : ""}${grouped(Math.abs(net))}`, { size: 76, weight: 700, fill: net < 0 ? p.red : p.text }) +
    pill(LEFT, "Kirim", report.income, p.green) +
    pill(LEFT + half + GAP, "Chiqim", report.expense, p.red);
  return { svg, height: 376 };
}

function donut(report: Report, cx: number, cy: number, p: Palette): string {
  const radius = 170;
  const length = 2 * Math.PI * radius;
  let offset = 0;
  const gap = report.categories.length > 1 ? 6 : 0;
  const slices = report.categories.map((item) => {
    const size = item.share * length;
    const slice = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${categoryById(item.id).color}" stroke-width="56" stroke-dasharray="${Math.max(size - gap, 1)} ${length}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
    offset += size;
    return slice;
  });
  return slices.join("") +
    text(cx, cy - 8, "Jami chiqim", { size: 28, weight: 500, fill: p.muted, anchor: "middle" }) +
    text(cx, cy + 52, short(report.expense), { size: 56, weight: 700, fill: p.text, anchor: "middle" });
}

function categoryCard(report: Report, y: number, p: Palette) {
  const MAX_ROWS = 7;
  const shown = report.categories.slice(0, MAX_ROWS);
  const rest = report.categories.slice(MAX_ROWS);
  const rows = shown.map((c) => ({ ...categoryById(c.id), amount: c.amount, share: c.share }));
  if (rest.length) {
    const sum = (key: "amount" | "share") => rest.reduce((total, c) => total + c[key], 0);
    rows.push({ ...categoryById("other"), name: "Qolganlari", amount: sum("amount"), share: sum("share") });
  }
  const top = y + 500;
  const height = 500 + rows.length * 116 + 16;
  const barX = LEFT + 96;
  const barWidth = RIGHT - barX;
  const list = rows.map((row, i) => {
    const rowY = top + i * 116;
    return icon(LEFT, rowY + 10, row.color, row.name) +
      text(barX, rowY + 42, row.name, { size: 34, weight: 600, fill: p.text }) +
      text(RIGHT, rowY + 42, `${grouped(row.amount)}  ·  ${Math.round(row.share * 100)}%`, { size: 30, weight: 500, fill: p.muted, anchor: "end" }) +
      rect(barX, rowY + 62, barWidth, 14, 7, p.line) +
      rect(barX, rowY + 62, Math.max(barWidth * row.share, 14), 14, 7, row.color);
  });
  return { svg: card(y, height, p) + donut(report, WIDTH / 2, y + 260, p) + list.join(""), height };
}

function barsCard(report: Report, y: number, p: Palette) {
  const height = 560;
  const base = y + height - 80;
  const chartHeight = 340;
  const max = Math.max(1, ...report.series.flatMap((s) => [s.expense, s.income]));
  const slot = (RIGHT - LEFT) / report.series.length;
  const barWidth = Math.min(slot * 0.36, 24);
  const bar = (x: number, value: number, color: string) =>
    value ? rect(x, base - Math.max((value / max) * chartHeight, barWidth), barWidth, Math.max((value / max) * chartHeight, barWidth), barWidth / 2, color) : "";
  const yearly = report.period.kind === "year";
  const columns = report.series.map((s, i) => {
    const x = LEFT + i * slot + slot / 2;
    const labelled = yearly || i === 0 || (i + 1) % 5 === 0;
    return bar(x - barWidth, s.income, p.green) + bar(x, s.expense, p.red) +
      (labelled ? text(x, base + 44, s.label, { size: 24, fill: p.muted, anchor: "middle" }) : "");
  });
  const svg =
    card(y, height, p) +
    text(LEFT, y + 66, yearly ? "Oylar bo'yicha" : "Kunlar bo'yicha", { size: 36, weight: 600, fill: p.text }) +
    text(RIGHT, y + 66, `eng yuqori: ${short(max)}`, { size: 26, fill: p.muted, anchor: "end" }) +
    `<line x1="${LEFT}" x2="${RIGHT}" y1="${base - chartHeight}" y2="${base - chartHeight}" stroke="${p.line}" stroke-width="2" stroke-dasharray="6 8"/>` +
    `<line x1="${LEFT}" x2="${RIGHT}" y1="${base}" y2="${base}" stroke="${p.line}" stroke-width="2"/>` +
    columns.join("");
  return { svg, height };
}

/** Balans, kategoriyalar va (oy/yil uchun) ustunlar — bitta rasmda. */
export function reportChart(report: Report, theme: Theme = "dark"): Buffer {
  const p = THEMES[theme];
  const subtitle = { day: "Kunlik hisobot", month: "Oylik hisobot", year: "Yillik hisobot" }[report.period.kind];
  const title = report.period.title.charAt(0).toUpperCase() + report.period.title.slice(1);
  let body = header(title, subtitle, p);
  let y = 196;
  const cards = [summaryCard, ...(report.categories.length ? [categoryCard] : []), ...(report.series.length ? [barsCard] : [])];
  for (const draw of cards) {
    const { svg, height } = draw(report, y, p);
    body += svg;
    y += height + GAP;
  }
  return render(body, y - GAP + MARGIN, p);
}

export function budgetChart(statuses: BudgetStatus[], monthTitle: string, theme: Theme = "dark"): Buffer {
  const p = THEMES[theme];
  const top = 196;
  const rowHeight = 170;
  const height = statuses.length * rowHeight + 24;
  const barWidth = RIGHT - LEFT - 96;
  const rows = statuses.map((s, i) => {
    const category = categoryById(s.category);
    const y = top + 24 + i * rowHeight;
    const color = s.ratio >= 1 ? p.red : s.ratio >= 0.8 ? p.orange : p.green;
    return icon(LEFT, y + 16, category.color, category.name) +
      text(LEFT + 96, y + 48, category.name, { size: 36, weight: 600, fill: p.text }) +
      text(RIGHT, y + 48, `${Math.round(s.ratio * 100)}%`, { size: 36, weight: 700, fill: color, anchor: "end" }) +
      rect(LEFT + 96, y + 70, barWidth, 18, 9, p.line) +
      rect(LEFT + 96, y + 70, barWidth * Math.min(s.ratio, 1), 18, 9, color) +
      text(LEFT + 96, y + 128, `${grouped(s.spent)} / ${grouped(s.limit)} so'm`, { size: 28, fill: p.muted });
  });
  const title = monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1);
  return render(header(title, "Byudjet", p) + card(top, height, p) + rows.join(""), top + height + MARGIN, p);
}
