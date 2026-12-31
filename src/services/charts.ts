import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import * as echarts from "echarts";
import { categoryById } from "../domain/categories.js";
import type { BudgetStatus, Report } from "./reports.js";

const FONT = "DejaVu Sans";
const require = createRequire(import.meta.url);
/** Shrift paket ichidan olinadi: natija har qanday qurilmada bir xil va tez. */
const FONT_FILES = ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf"].map((f) => require.resolve(`dejavu-fonts-ttf/ttf/${f}`));
const BACKGROUND = "#0f172a";
const TEXT = "#e2e8f0";
const MUTED = "#94a3b8";
const EXPENSE = "#f43f5e";
const INCOME = "#22c55e";

export function short(value: number): string {
  if (Math.abs(value) >= 1e9) return `${+(value / 1e9).toFixed(1)} mlrd`;
  if (Math.abs(value) >= 1e6) return `${+(value / 1e6).toFixed(1)} mln`;
  if (Math.abs(value) >= 1e3) return `${+(value / 1e3).toFixed(1)} ming`;
  return String(Math.round(value));
}

function render(option: echarts.EChartsCoreOption, width: number, height: number): Buffer {
  const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width, height });
  try {
    chart.setOption({ animation: false, backgroundColor: BACKGROUND, textStyle: { fontFamily: FONT, color: TEXT }, ...option });
    const resvg = new Resvg(chart.renderToSVGString(), { font: { loadSystemFonts: false, fontFiles: FONT_FILES, defaultFontFamily: FONT } });
    return resvg.render().asPng();
  } finally {
    chart.dispose();
  }
}

const title = (text: string, top: number, size: number, color = TEXT) => ({
  text,
  left: "center",
  top,
  textStyle: { fontFamily: FONT, fontSize: size, color },
});

/** Kategoriyalar doirasi va (oy/yil uchun) kirim-chiqim ustunlari bitta rasmda. */
export function reportChart(report: Report): Buffer {
  const hasBars = report.series.length > 0;
  const legendText = { color: TEXT, fontSize: 24, fontFamily: FONT };
  const height = hasBars ? 1500 : 1000;
  const slices = report.categories.map((c) => {
    const category = categoryById(c.id);
    return { name: `${category.name}  ${Math.round(c.share * 100)}%`, value: c.amount, itemStyle: { color: category.color } };
  });

  return render(
    {
      title: [
        title(report.period.title.toUpperCase(), 30, 40),
        title(`Chiqim: ${short(report.expense)}   Kirim: ${short(report.income)} so'm`, 90, 28, MUTED),
        { ...title(short(report.expense), 405, 52), left: "center" },
      ],
      legend: [
        { data: slices.map((s) => s.name), bottom: hasBars ? 690 : 40, left: "center", width: 940, itemGap: 24, textStyle: legendText },
        ...(hasBars ? [{ data: ["Chiqim", "Kirim"], top: 870, left: "center", textStyle: legendText }] : []),
      ],
      series: [
        {
          type: "pie",
          radius: [180, 270],
          center: [540, 435],
          label: { show: false },
          itemStyle: { borderColor: BACKGROUND, borderWidth: 6, borderRadius: 12 },
          data: slices.length ? slices : [{ name: "Chiqim yo'q", value: 1, itemStyle: { color: "#334155" } }],
        },
        ...(hasBars
          ? [
              { type: "bar", name: "Chiqim", data: report.series.map((s) => s.expense), itemStyle: { color: EXPENSE, borderRadius: [6, 6, 0, 0] } },
              { type: "bar", name: "Kirim", data: report.series.map((s) => s.income), itemStyle: { color: INCOME, borderRadius: [6, 6, 0, 0] } },
            ]
          : []),
      ],
      ...(hasBars
        ? {
            grid: { left: 130, right: 40, top: 940, bottom: 80 },
            xAxis: { type: "category", data: report.series.map((s) => s.label), axisLabel: { color: MUTED, fontSize: 20 } },
            yAxis: { type: "value", axisLabel: { color: MUTED, fontSize: 22, formatter: short }, splitLine: { lineStyle: { color: "#1e293b" } } },
          }
        : {}),
    },
    1080,
    height,
  );
}

export function budgetChart(statuses: BudgetStatus[], monthTitle: string): Buffer {
  const rows = [...statuses].reverse();
  const color = (ratio: number) => (ratio >= 1 ? EXPENSE : ratio >= 0.8 ? "#f59e0b" : INCOME);
  return render(
    {
      title: title(`BYUDJET · ${monthTitle}`, 30, 36),
      grid: { left: 270, right: 150, top: 120, bottom: 30 },
      xAxis: { type: "value", show: false, max: (v: { max: number }) => Math.max(v.max, 100) },
      yAxis: {
        type: "category",
        data: rows.map((r) => categoryById(r.category).name),
        axisLabel: { color: TEXT, fontSize: 26 },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [
        {
          type: "bar",
          barWidth: 40,
          showBackground: true,
          backgroundStyle: { color: "#1e293b", borderRadius: 20 },
          data: rows.map((r) => ({ value: Math.round(r.ratio * 100), itemStyle: { color: color(r.ratio), borderRadius: 20 } })),
          label: { show: true, position: "right", color: TEXT, fontSize: 24, formatter: "{c}%" },
        },
      ],
    },
    1080,
    180 + rows.length * 90,
  );
}
