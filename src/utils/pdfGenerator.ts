import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BudgetRecord, ForecastRecord, RealizationRecord, CategoryDetail, ItemSummary } from '../types';
import { AJINOMOTO_LOGO_BASE64 } from './ajinomotoLogoData';

export function formatIDR(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function formatSignedIDR(amount: number): string {
  const rounded = Math.round(amount || 0);
  if (rounded === 0) return 'Rp 0';
  return (rounded > 0 ? '+Rp ' : '-Rp ') + Math.abs(rounded).toLocaleString('id-ID');
}

function formatCompactIDR(amount: number): string {
  const abs = Math.abs(amount || 0);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} Rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

export function exportCSV(
  budget: BudgetRecord[],
  forecast: ForecastRecord[],
  realization: RealizationRecord[]
): void {
  let csv = '=== DABACO BUDGET CONTROL SYSTEM - EXPORT DATA ===\r\n';
  csv += `Export Timestamp: ${new Date().toISOString()}\r\n\r\n`;

  // BUDGET
  csv += '=== BUDGET_PLAN ===\r\n';
  csv += 'ID,Year,Month,Cost Center,Item Code,Amount\r\n';
  budget.forEach(b => {
    csv += `"${b.id}","${b.year}","${b.month}","${b.costCenter}","${b.item}",${b.amount}\r\n`;
  });
  csv += '\r\n';

  // FORECAST
  csv += '=== FORECAST ===\r\n';
  csv += 'ID,Year,Month,Cost Center,Item Code,Amount\r\n';
  forecast.forEach(f => {
    csv += `"${f.id}","${f.year}","${f.month}","${f.costCenter}","${f.item}",${f.amount}\r\n`;
  });
  csv += '\r\n';

  // REALIZATION
  csv += '=== REALIZATION ===\r\n';
  csv += 'ID,Date,Year,Month,Cost Center,Item Code,Amount,Keterangan,Banking Reference\r\n';
  realization.forEach(r => {
    const cleanKet = (r.keterangan || '').replace(/"/g, '""');
    csv += `"${r.id}","${r.tanggal}","${r.year}","${r.month}","${r.costCenter}","${r.item}",${r.amount},"${cleanKet}","${r.bankingReference || '-'}"\r\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DABACO_Financial_Export_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface PDFReportPayload {
  periodLabel: string;
  filterLabel: string;
  totalBudget: number;
  totalForecast: number;
  totalActual: number;
  categories?: CategoryDetail[];
  items: ItemSummary[];
  monthlyData: { month: string; budget: number; forecast: number; actual: number }[];
  darkTheme?: boolean;
}

// Color Palette — Swiss Corporate Ajinomoto Financial Dossier
const PALETTE = {
  navy: [11, 29, 58] as [number, number, number],
  navyMid: [18, 42, 79] as [number, number, number],
  navyBorder: [39, 75, 133] as [number, number, number],
  crimson: [217, 4, 41] as [number, number, number],
  gold: [197, 155, 79] as [number, number, number],
  goldLight: [228, 193, 122] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  canvas: [248, 250, 252] as [number, number, number],
  surfaceAlt: [241, 245, 249] as [number, number, number],
  border: [226, 232, 240] as [number, number, number],
  ink: [15, 23, 42] as [number, number, number],
  slate: [71, 85, 105] as [number, number, number],
  muted: [100, 116, 139] as [number, number, number],
  blue: [37, 99, 235] as [number, number, number],
  amber: [217, 119, 6] as [number, number, number],
  amberTint: [255, 251, 235] as [number, number, number],
  emerald: [5, 150, 105] as [number, number, number],
  emeraldTint: [236, 253, 245] as [number, number, number],
  rose: [225, 29, 72] as [number, number, number],
  roseTint: [255, 241, 242] as [number, number, number]
};

function fitSingleLineText(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number = 6.5
): { fontSize: number; fittedText: string } {
  let size = startSize;
  doc.setFontSize(size);
  while (doc.getTextWidth(text) > maxWidth && size > minSize) {
    size = Number((size - 0.5).toFixed(1));
    doc.setFontSize(size);
  }
  if (doc.getTextWidth(text) <= maxWidth) {
    return { fontSize: size, fittedText: text };
  }
  let truncated = text;
  while (truncated.length > 4 && doc.getTextWidth(`${truncated}...`) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return { fontSize: size, fittedText: `${truncated}...` };
}

function drawStatusVectorIcon(
  doc: jsPDF,
  cx: number,
  cy: number,
  status: 'ok' | 'warn' | 'over',
  color: [number, number, number]
): void {
  doc.setFillColor(color[0], color[1], color[2]);
  doc.circle(cx, cy, 3.6, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.55);

  if (status === 'ok') {
    doc.line(cx - 1.5, cy + 0.1, cx - 0.3, cy + 1.3);
    doc.line(cx - 0.3, cy + 1.3, cx + 1.8, cy - 1.2);
  } else if (status === 'warn') {
    doc.line(cx, cy - 1.6, cx, cy + 0.4);
    doc.setFillColor(255, 255, 255);
    doc.circle(cx, cy + 1.5, 0.4, 'F');
  } else {
    doc.line(cx - 1.2, cy - 1.2, cx + 1.2, cy + 1.2);
    doc.line(cx + 1.2, cy - 1.2, cx - 1.2, cy + 1.2);
  }
}

function drawSectionHeading(doc: jsPDF, title: string, subtitle: string, y: number): number {
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(14, y - 3.6, 1.4, 4.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PALETTE.navy);
  doc.text(title, 17.5, y);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.muted);
    doc.text(subtitle, 196, y, { align: 'right' });
  }
  return y + 3.2;
}

function drawInteriorHeader(doc: jsPDF, payload: PDFReportPayload): void {
  // Deep Navy top banner
  doc.setFillColor(...PALETTE.navy);
  doc.rect(0, 0, 210, 18.5, 'F');
  // Gold hairline + Crimson accent bar
  doc.setFillColor(...PALETTE.gold);
  doc.rect(0, 18.5, 210, 0.45, 'F');
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(0, 18.95, 210, 0.85, 'F');

  // Mini white logo plate
  doc.setFillColor(...PALETTE.white);
  doc.roundedRect(14, 3.3, 12.5, 11.5, 1.5, 1.5, 'F');
  doc.addImage(AJINOMOTO_LOGO_BASE64, 'PNG', 15, 4.6, 10.5, 8.8, undefined, 'FAST');

  // Title & subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(...PALETTE.white);
  doc.text('DABACO — Financial Performance & Variance Breakdown', 29.5, 8.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  doc.text('PT Ajinomoto Indonesia  •  PT Ajinex International  •  Mojokerto Factory', 29.5, 13.6);

  // Right-aligned filter & period summary (never overflows)
  doc.setFont('helvetica', 'bold');
  const periodFitted = fitSingleLineText(doc, payload.periodLabel, 64, 7.5, 6);
  doc.setFontSize(periodFitted.fontSize);
  doc.setTextColor(...PALETTE.goldLight);
  doc.text(periodFitted.fittedText, 196, 8.4, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  const filterFitted = fitSingleLineText(doc, payload.filterLabel, 68, 7, 5.8);
  doc.setFontSize(filterFitted.fontSize);
  doc.setTextColor(203, 213, 225);
  doc.text(filterFitted.fittedText, 196, 13.4, { align: 'right' });
}

function drawCoverMonthlyChart(
  doc: jsPDF,
  monthlyData: { month: string; budget: number; forecast: number; actual: number }[],
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Card Container
  doc.setFillColor(...PALETTE.white);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');

  // Header inside chart card
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PALETTE.navy);
  doc.text('TREN ANGGARAN, PROYEKSI & REALISASI BULANAN', x + 5, y + 7);

  // Legend (right aligned)
  const legendItems: { label: string; color: [number, number, number]; offset: number }[] = [
    { label: 'Budget Plan', color: PALETTE.blue, offset: 53 },
    { label: 'Forecast', color: PALETTE.amber, offset: 29 },
    { label: 'Realisasi', color: PALETTE.emerald, offset: 6 }
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  legendItems.forEach(item => {
    const lx = x + w - item.offset - doc.getTextWidth(item.label) - 3;
    doc.setFillColor(...item.color);
    doc.roundedRect(lx, y + 4.8, 2.5, 2.5, 0.5, 0.5, 'F');
    doc.setTextColor(...PALETTE.slate);
    doc.text(item.label, lx + 3.6, y + 7);
  });

  // Divider line under card header
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.2);
  doc.line(x + 5, y + 9.8, x + w - 5, y + 9.8);

  const plotX = x + 23;
  const plotY = y + 14;
  const plotW = w - 28;
  const plotH = h - 22;

  if (!monthlyData || monthlyData.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.muted);
    doc.text('Belum ada data tren bulanan untuk filter yang dipilih.', x + w / 2, y + h / 2 + 2, { align: 'center' });
    return;
  }

  const maxVal = Math.max(
    ...monthlyData.flatMap(m => [m.budget || 0, m.forecast || 0, m.actual || 0]),
    0
  );

  if (maxVal <= 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.muted);
    doc.text('Seluruh transaksi pada periode ini bernilai Rp 0.', x + w / 2, y + h / 2 + 2, { align: 'center' });
    return;
  }

  // Horizontal Gridlines & Y-Axis Labels
  const gridSteps = 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  for (let i = 0; i <= gridSteps; i++) {
    const ratio = i / gridSteps;
    const gy = plotY + plotH - ratio * plotH;
    doc.setDrawColor(i === 0 ? 180 : 232, i === 0 ? 192 : 238, i === 0 ? 208 : 245);
    doc.setLineWidth(i === 0 ? 0.3 : 0.2);
    doc.line(plotX, gy, plotX + plotW, gy);

    const tickVal = maxVal * ratio;
    doc.setTextColor(...PALETTE.muted);
    doc.text(i === 0 ? 'Rp 0' : formatCompactIDR(tickVal), plotX - 2, gy + 1, { align: 'right' });
  }

  // Grouped Bars
  const count = monthlyData.length;
  const slotW = plotW / count;
  const groupW = Math.min(slotW * 0.72, 14);
  const barGap = 0.55;
  const barW = Math.max(1.4, (groupW - barGap * 2) / 3);

  monthlyData.forEach((m, idx) => {
    const centerX = plotX + idx * slotW + slotW / 2;
    const startX = centerX - (barW * 3 + barGap * 2) / 2;

    const bars: { val: number; color: [number, number, number] }[] = [
      { val: m.budget || 0, color: PALETTE.blue },
      { val: m.forecast || 0, color: PALETTE.amber },
      { val: m.actual || 0, color: PALETTE.emerald }
    ];

    bars.forEach((b, bIdx) => {
      const barH = Math.max(0, (b.val / maxVal) * plotH);
      if (barH > 0.25) {
        const bx = startX + bIdx * (barW + barGap);
        const by = plotY + plotH - barH;
        doc.setFillColor(...b.color);
        doc.rect(bx, by, barW, barH, 'F');
      }
    });

    // X-Axis Month Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...PALETTE.slate);
    doc.text(m.month.slice(0, 3), centerX, plotY + plotH + 4.3, { align: 'center' });
  });
}

export function generateExecutivePDF(payload: PDFReportPayload): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const generatedTimestamp = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  const docRefId = `AJN/DABACO/${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  const usage = payload.totalForecast > 0 ? (payload.totalActual / payload.totalForecast) * 100 : 0;
  const budgetUsage = payload.totalBudget > 0 ? (payload.totalActual / payload.totalBudget) * 100 : 0;
  const forecastVsBudget = payload.totalBudget > 0 ? (payload.totalForecast / payload.totalBudget) * 100 : 0;
  const diffVal = payload.totalActual - payload.totalForecast;

  const isOver = usage > 100;
  const isWarn = usage > 85 && usage <= 100;
  const statusKind: 'ok' | 'warn' | 'over' = isOver ? 'over' : isWarn ? 'warn' : 'ok';
  const statusHeadline = isOver
    ? 'PERLU TINDAKAN — REALISASI MELEBIHI PROYEKSI'
    : isWarn
    ? 'WASPADA — MENDEKATI BATAS PROYEKSI ANGGARAN'
    : 'TERKENDALI — REALISASI DALAM BATAS PROYEKSI';
  const statusColor = isOver ? PALETTE.rose : isWarn ? PALETTE.amber : PALETTE.emerald;
  const statusTint = isOver ? PALETTE.roseTint : isWarn ? PALETTE.amberTint : PALETTE.emeraldTint;

  // Resolve items source
  const resolvedItems: ItemSummary[] =
    payload.items && payload.items.length > 0 ? payload.items : [];
  const sortedByRealization = [...resolvedItems].sort((a, b) => b.realization - a.realization);
  const topItem = sortedByRealization[0];
  const peakMonth =
    payload.monthlyData && payload.monthlyData.length > 0
      ? [...payload.monthlyData].sort((a, b) => b.actual - a.actual)[0]
      : undefined;

  // ============================================================================
  // PAGE 1 — ARCHITECTURAL EXECUTIVE COVER & FINANCIAL SUMMARY
  // ============================================================================
  doc.setFillColor(...PALETTE.canvas);
  doc.rect(0, 0, 210, 297, 'F');

  // Architectural Navy Hero Banner (0..77mm)
  doc.setFillColor(...PALETTE.navy);
  doc.rect(0, 0, 210, 77, 'F');

  // Subtle geometric architectural accent lines in top-right (refined, sharp)
  doc.setFillColor(...PALETTE.navyMid);
  doc.triangle(138, 0, 210, 0, 210, 77, 'F');
  doc.setFillColor(23, 52, 96);
  doc.triangle(166, 0, 210, 0, 210, 48, 'F');
  doc.setDrawColor(...PALETTE.gold);
  doc.setLineWidth(0.25);
  doc.line(138, 0, 210, 77);

  // Left vertical Crimson signature stripe & bottom divider bands
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(0, 0, 3.2, 77, 'F');
  doc.setFillColor(...PALETTE.gold);
  doc.rect(0, 77, 210, 0.7, 'F');
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(0, 77.7, 210, 0.9, 'F');

  // Ajinomoto Brand Badge
  doc.setFillColor(...PALETTE.white);
  doc.roundedRect(14, 11, 21, 16.5, 2, 2, 'F');
  doc.addImage(AJINOMOTO_LOGO_BASE64, 'PNG', 15.7, 12.6, 17.6, 12.8, undefined, 'FAST');

  // Corporate Eyebrow & Division
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PALETTE.goldLight);
  doc.text('PT AJINOMOTO INDONESIA  •  PT AJINEX INTERNATIONAL', 39, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('Mojokerto Factory  |  HR Development Section — DABACO System', 39, 22);

  // Classification Pill top-right
  doc.setFillColor(22, 51, 97);
  doc.setDrawColor(...PALETTE.gold);
  doc.setLineWidth(0.3);
  doc.roundedRect(148, 11.5, 48, 7, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...PALETTE.goldLight);
  doc.text('CONFIDENTIAL  •  EXECUTIVE', 172, 16.1, { align: 'center' });

  // Main Cover Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22.5);
  doc.setTextColor(...PALETTE.white);
  doc.text('Executive Budget Report', 14, 41);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(191, 204, 221);
  doc.text('Laporan Konsolidasi Rencana Anggaran, Proyeksi Kas & Realisasi Operasional', 14, 47.5);

  // Scope Bar (Period & Active Department Filter)
  doc.setFillColor(...PALETTE.navyMid);
  doc.setDrawColor(...PALETTE.navyBorder);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 54.5, 182, 14.5, 2, 2, 'FD');

  doc.setDrawColor(...PALETTE.navyBorder);
  doc.line(78, 57, 78, 66.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...PALETTE.goldLight);
  doc.text('PERIODE LAPORAN', 18, 59.3);
  const coverPeriod = fitSingleLineText(doc, payload.periodLabel, 56, 8.3, 6.5);
  doc.setFontSize(coverPeriod.fontSize);
  doc.setTextColor(...PALETTE.white);
  doc.text(coverPeriod.fittedText, 18, 65.1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...PALETTE.goldLight);
  doc.text('CAKUPAN BAGIAN / FILTER AKTIF', 82.5, 59.3);
  const coverFilter = fitSingleLineText(doc, payload.filterLabel, 108, 8.3, 6.5);
  doc.setFontSize(coverFilter.fontSize);
  doc.setTextColor(...PALETTE.white);
  doc.text(coverFilter.fittedText, 82.5, 65.1);

  // ---- Executive Health Status Banner (84..98mm) ----
  doc.setFillColor(...statusTint);
  doc.setDrawColor(...statusColor);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 84, 182, 14, 2, 2, 'FD');
  doc.setFillColor(...statusColor);
  doc.rect(14, 84, 2.2, 14, 'F');

  drawStatusVectorIcon(doc, 22.5, 91, statusKind, statusColor);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...PALETTE.ink);
  doc.text(statusHeadline, 29, 89.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PALETTE.slate);
  doc.text(
    `Penyerapan mencapai ${usage.toFixed(1)}% dari total proyeksi (${budgetUsage.toFixed(1)}% dari pagu anggaran awal).`,
    29,
    95
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...statusColor);
  const badgeRightText =
    diffVal > 0 ? `Over: ${formatIDR(diffVal)}` : `Sisa: ${formatIDR(Math.abs(diffVal))}`;
  doc.text(badgeRightText, 192, 92.2, { align: 'right' });

  // ---- 4-Column Executive KPI Scorecard (103..131mm) ----
  const kpiCards: {
    title: string;
    value: string;
    sub: string;
    accent: [number, number, number];
    valueColor?: [number, number, number];
  }[] = [
    {
      title: 'RENCANA ANGGARAN',
      value: formatIDR(payload.totalBudget),
      sub: 'Alokasi Pagu Awal',
      accent: PALETTE.blue
    },
    {
      title: 'PROYEKSI ANGGARAN',
      value: formatIDR(payload.totalForecast),
      sub: `${forecastVsBudget.toFixed(1)}% dari Rencana`,
      accent: PALETTE.amber
    },
    {
      title: 'REALISASI AKTUAL',
      value: formatIDR(payload.totalActual),
      sub: `${usage.toFixed(1)}% dari Proyeksi`,
      accent: PALETTE.emerald
    },
    {
      title: diffVal > 0 ? 'SELISIH LEBIH' : 'EFISIENSI / SISA',
      value: formatSignedIDR(-diffVal),
      sub: diffVal > 0 ? 'Melebihi Proyeksi' : 'Saldo Proyeksi Tersisa',
      accent: diffVal > 0 ? PALETTE.rose : PALETTE.emerald,
      valueColor: diffVal > 0 ? PALETTE.rose : PALETTE.emerald
    }
  ];

  const cardW = 43.25;
  const cardGap = 3;
  kpiCards.forEach((c, idx) => {
    const cx = 14 + idx * (cardW + cardGap);
    const cy = 103;
    const ch = 27.5;

    // Subtle elevation shadow
    doc.setFillColor(229, 235, 243);
    doc.roundedRect(cx + 0.5, cy + 0.7, cardW, ch, 2, 2, 'F');

    // Card surface
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, cy, cardW, ch, 2, 2, 'FD');

    // Top accent strip
    doc.setFillColor(...c.accent);
    doc.rect(cx + 0.5, cy, cardW - 1, 1.8, 'F');

    // Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...PALETTE.muted);
    doc.text(c.title, cx + 3.5, cy + 7.5);

    // Value (auto-fitted)
    doc.setFont('helvetica', 'bold');
    const fittedVal = fitSingleLineText(doc, c.value, cardW - 7, 10.2, 6.8);
    doc.setFontSize(fittedVal.fontSize);
    doc.setTextColor(...(c.valueColor || PALETTE.ink));
    doc.text(fittedVal.fittedText, cx + 3.5, cy + 16.5);

    // Subcaption
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...PALETTE.slate);
    doc.text(c.sub, cx + 3.5, cy + 23.2);
  });

  // ---- Visual Utilization Meter Card (135.5..154.5mm) ----
  doc.setFillColor(...PALETTE.white);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 135.5, 182, 19, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...PALETTE.navy);
  doc.text('RASIO PENYERAPAN TERHADAP PROYEKSI', 18, 141.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...statusColor);
  doc.text(`${usage.toFixed(1)}% Proyeksi  |  ${budgetUsage.toFixed(1)}% Budget Plan`, 192, 141.5, { align: 'right' });

  const trackX = 18;
  const trackY = 144.5;
  const trackW = 174;
  const trackH = 4.2;
  doc.setFillColor(...PALETTE.surfaceAlt);
  doc.roundedRect(trackX, trackY, trackW, trackH, 1.8, 1.8, 'F');

  const fillRatio = Math.min(Math.max(usage, 0), 100) / 100;
  if (fillRatio > 0) {
    doc.setFillColor(...statusColor);
    doc.roundedRect(trackX, trackY, Math.max(3, trackW * fillRatio), trackH, 1.8, 1.8, 'F');
  }

  // 85% Warning Threshold tick
  const warnX = trackX + trackW * 0.85;
  doc.setDrawColor(...PALETTE.amber);
  doc.setLineWidth(0.45);
  doc.line(warnX, trackY - 0.7, warnX, trackY + trackH + 0.7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(...PALETTE.muted);
  doc.text('0%', trackX, trackY + 7.8);
  doc.text('50%', trackX + trackW * 0.5, trackY + 7.8, { align: 'center' });
  doc.setTextColor(...PALETTE.amber);
  doc.text('85% Batas Waspada', warnX, trackY + 7.8, { align: 'center' });
  doc.setTextColor(...PALETTE.muted);
  doc.text('100%', trackX + trackW, trackY + 7.8, { align: 'right' });

  // ---- Executive Audit Summary Box (158.5..196.5mm) ----
  doc.setFillColor(...PALETTE.white);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 158.5, 182, 38, 2, 2, 'FD');
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(14, 158.5, 2.2, 38, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...PALETTE.crimson);
  doc.text('RINGKASAN AUDIT EKSEKUTIF & SOROTAN UTAMA', 20, 165);

  const topItemLabel = topItem
    ? topItem.item.length > 44
      ? `${topItem.item.slice(0, 41)}...`
      : topItem.item
    : '';
  const insight1 = `• Total realisasi pengeluaran mencapai ${formatIDR(payload.totalActual)} atau ${usage.toFixed(1)}% terhadap proyeksi (${formatIDR(payload.totalForecast)}).`;
  const insight2 =
    diffVal > 0
      ? `• Pengeluaran tercatat melebihi batas proyeksi sebesar ${formatIDR(diffVal)}; diperlukan tinjauan realokasi anggaran.`
      : `• Pengendalian biaya terjaga dengan saldo efisiensi tersisa sebesar ${formatIDR(Math.abs(diffVal))} di bawah batas proyeksi.`;
  const insight3 =
    topItem && topItem.realization > 0
      ? `• Pos realisasi terbesar: ${topItemLabel} (${formatIDR(topItem.realization)})${peakMonth && peakMonth.actual > 0 ? `, dengan puncak belanja pada bulan ${peakMonth.month} (${formatIDR(peakMonth.actual)}).` : '.'}`
      : `• Cakupan data memuat ${resolvedItems.length} pos anggaran aktif pada periode ${payload.periodLabel}.`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PALETTE.ink);
  let insY = 171;
  [insight1, insight2, insight3].forEach(line => {
    const wrapped = doc.splitTextToSize(line, 171) as string[];
    doc.text(wrapped, 20, insY);
    insY += wrapped.length * 3.6 + 1.1;
  });

  // ---- Monthly Trend Vector Chart on Cover (200..257mm) ----
  drawCoverMonthlyChart(doc, payload.monthlyData, 14, 200, 182, 57);

  // ---- Cover Footer Metadata Box (261..279mm) ----
  doc.setFillColor(...PALETTE.navy);
  doc.roundedRect(14, 261, 182, 17, 2, 2, 'F');

  const metaCols = [
    { label: 'DITUJUKAN KEPADA', val: 'Management & Dept. Head Committee', x: 19 },
    { label: 'REFERENSI DOKUMEN', val: docRefId, x: 96 },
    { label: 'WAKTU CETAK', val: generatedTimestamp, x: 146 }
  ];
  metaCols.forEach(col => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...PALETTE.goldLight);
    doc.text(col.label, col.x, 267);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.white);
    doc.text(col.val, col.x, 272.8);
  });

  // ============================================================================
  // PAGE 2+ — FINANCIAL TABLES, BREAKDOWNS & DIGITAL APPROVAL
  // ============================================================================
  doc.addPage();
  drawInteriorHeader(doc, payload);

  const hasCategories = Boolean(payload.categories && payload.categories.length > 0);
  let sectionNum = 1;

  // ---- Section 1: Monthly Budget, Forecast & Realization Trend ----
  let cursorY = drawSectionHeading(
    doc,
    `${sectionNum++}. Tren Anggaran, Proyeksi & Realisasi Bulanan`,
    `Periode: ${payload.periodLabel}`,
    28.5
  );

  const sumMBudget = payload.monthlyData.reduce((s, m) => s + (m.budget || 0), 0);
  const sumMForecast = payload.monthlyData.reduce((s, m) => s + (m.forecast || 0), 0);
  const sumMActual = payload.monthlyData.reduce((s, m) => s + (m.actual || 0), 0);
  const sumMVariance = sumMActual - sumMForecast;
  const sumMUsage = sumMForecast > 0 ? (sumMActual / sumMForecast) * 100 : 0;

  const monthlyBody = [
    ...payload.monthlyData.map(m => {
      const diff = (m.actual || 0) - (m.forecast || 0);
      const mRate = m.forecast > 0 ? (m.actual / m.forecast) * 100 : 0;
      return [
        m.month,
        formatIDR(m.budget),
        formatIDR(m.forecast),
        formatIDR(m.actual),
        formatSignedIDR(diff),
        `${mRate.toFixed(1)}%`
      ];
    }),
    [
      'TOTAL PERIODE',
      formatIDR(sumMBudget),
      formatIDR(sumMForecast),
      formatIDR(sumMActual),
      formatSignedIDR(sumMVariance),
      `${sumMUsage.toFixed(1)}%`
    ]
  ];

  const monthlyTotalRowIndex = monthlyBody.length - 1;

  autoTable(doc, {
    startY: cursorY,
    margin: { top: 25, left: 14, right: 14, bottom: 18 },
    head: [['Bulan', 'Budget Plan', 'Forecast', 'Realisasi', 'Selisih (Act - Fc)', 'Serapan (%)']],
    body: monthlyBody,
    theme: 'plain',
    headStyles: {
      fillColor: PALETTE.navy,
      textColor: PALETTE.white,
      fontSize: 7.5,
      fontStyle: 'bold',
      cellPadding: { top: 2.6, bottom: 2.6, left: 2.5, right: 2.5 }
    },
    alternateRowStyles: {
      fillColor: PALETTE.canvas
    },
    styles: {
      fontSize: 7.3,
      cellPadding: { top: 2.1, bottom: 2.1, left: 2.5, right: 2.5 },
      textColor: PALETTE.ink,
      lineColor: PALETTE.border,
      lineWidth: { bottom: 0.15 }
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 26 },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right', cellWidth: 22, fontStyle: 'bold' }
    },
    didParseCell: data => {
      if (data.section === 'head' && data.column.index >= 1) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body') {
        if (data.row.index === monthlyTotalRowIndex) {
          data.cell.styles.fillColor = PALETTE.surfaceAlt;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = PALETTE.navy;
          data.cell.styles.lineWidth = { top: 0.4, bottom: 0.5 };
          data.cell.styles.lineColor = PALETTE.navy;
        }
        if (data.column.index === 4) {
          const rawStr = String(data.cell.raw || '');
          if (rawStr.startsWith('+')) data.cell.styles.textColor = PALETTE.rose;
          else if (rawStr.startsWith('-')) data.cell.styles.textColor = PALETTE.emerald;
        }
        if (data.column.index === 5 && data.row.index !== monthlyTotalRowIndex) {
          const pct = parseFloat(String(data.cell.raw || '0'));
          if (pct > 100) data.cell.styles.textColor = PALETTE.rose;
          else if (pct > 85) data.cell.styles.textColor = PALETTE.amber;
          else if (pct > 0) data.cell.styles.textColor = PALETTE.emerald;
        }
      }
    },
    didDrawPage: data => {
      if (data.pageNumber > 1) {
        drawInteriorHeader(doc, payload);
      }
    }
  });

  // @ts-expect-error lastAutoTable injected by jspdf-autotable
  cursorY = (doc.lastAutoTable?.finalY || 120) + 9;

  // ---- Optional Section 2: Cost Center / Department Performance Breakdown ----
  if (hasCategories && payload.categories) {
    if (cursorY > 240) {
      doc.addPage();
      drawInteriorHeader(doc, payload);
      cursorY = 28.5;
    }

    cursorY = drawSectionHeading(
      doc,
      `${sectionNum++}. Ringkasan Kinerja Anggaran per Bagian / Cost Center`,
      `${payload.categories.length} Bagian Aktif`,
      cursorY
    );

    const sumCB = payload.categories.reduce((s, c) => s + c.budget, 0);
    const sumCF = payload.categories.reduce((s, c) => s + c.forecast, 0);
    const sumCR = payload.categories.reduce((s, c) => s + c.realization, 0);
    const sumCEff = sumCF - sumCR;
    const sumCUsage = sumCF > 0 ? (sumCR / sumCF) * 100 : 0;

    const ccBody = [
      ...payload.categories.map((c, idx) => [
        String(idx + 1),
        c.category,
        formatIDR(c.budget),
        formatIDR(c.forecast),
        formatIDR(c.realization),
        formatSignedIDR(c.diffFR),
        `${c.usage.toFixed(1)}%`
      ]),
      [
        '',
        'TOTAL BAGIAN',
        formatIDR(sumCB),
        formatIDR(sumCF),
        formatIDR(sumCR),
        formatSignedIDR(sumCEff),
        `${sumCUsage.toFixed(1)}%`
      ]
    ];
    const ccTotalIdx = ccBody.length - 1;

    autoTable(doc, {
      startY: cursorY,
      margin: { top: 25, left: 14, right: 14, bottom: 18 },
      head: [['#', 'Bagian / Cost Center', 'Budget Plan', 'Forecast', 'Realisasi', 'Efisiensi (F - R)', 'Utilisasi']],
      body: ccBody,
      theme: 'plain',
      headStyles: {
        fillColor: PALETTE.navy,
        textColor: PALETTE.white,
        fontSize: 7.4,
        fontStyle: 'bold',
        cellPadding: { top: 2.5, bottom: 2.5, left: 2.2, right: 2.2 }
      },
      alternateRowStyles: {
        fillColor: PALETTE.canvas
      },
      styles: {
        fontSize: 7.2,
        cellPadding: { top: 2, bottom: 2, left: 2.2, right: 2.2 },
        textColor: PALETTE.ink,
        lineColor: PALETTE.border,
        lineWidth: { bottom: 0.15 }
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center', textColor: PALETTE.muted },
        1: { fontStyle: 'bold', cellWidth: 50 },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
        5: { halign: 'right', fontStyle: 'bold' },
        6: { halign: 'right', cellWidth: 20, fontStyle: 'bold' }
      },
      didParseCell: data => {
        if (data.section === 'head' && data.column.index >= 2) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body') {
          if (data.row.index === ccTotalIdx) {
            data.cell.styles.fillColor = PALETTE.surfaceAlt;
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = PALETTE.navy;
            data.cell.styles.lineWidth = { top: 0.4, bottom: 0.5 };
            data.cell.styles.lineColor = PALETTE.navy;
          }
          if (data.column.index === 5) {
            const rawStr = String(data.cell.raw || '');
            if (rawStr.startsWith('+')) data.cell.styles.textColor = PALETTE.emerald;
            else if (rawStr.startsWith('-')) data.cell.styles.textColor = PALETTE.rose;
          }
          if (data.column.index === 6 && data.row.index !== ccTotalIdx) {
            const pct = parseFloat(String(data.cell.raw || '0'));
            if (pct > 100) data.cell.styles.textColor = PALETTE.rose;
            else if (pct > 85) data.cell.styles.textColor = PALETTE.amber;
            else data.cell.styles.textColor = PALETTE.emerald;
          }
        }
      },
      didDrawPage: () => {
        drawInteriorHeader(doc, payload);
      }
    });

    // @ts-expect-error lastAutoTable injected by jspdf-autotable
    cursorY = (doc.lastAutoTable?.finalY || 170) + 9;
  }

  // ---- Section 2/3: Item Performance & Utilization Breakdown ----
  if (cursorY > 240) {
    doc.addPage();
    drawInteriorHeader(doc, payload);
    cursorY = 28.5;
  }

  const itemListSource: ItemSummary[] =
    resolvedItems.length > 0
      ? resolvedItems
      : (payload.categories || []).map(c => ({
          item: c.category,
          budget: c.budget,
          forecast: c.forecast,
          realization: c.realization,
          diffBF: c.diffFB,
          diffFA: c.diffFR,
          usage: c.usage
        }));

  cursorY = drawSectionHeading(
    doc,
    `${sectionNum++}. Rincian Penyerapan Anggaran per Pos Item`,
    `${itemListSource.length} Pos Anggaran`,
    cursorY
  );

  const sumIB = itemListSource.reduce((s, i) => s + i.budget, 0);
  const sumIF = itemListSource.reduce((s, i) => s + i.forecast, 0);
  const sumIR = itemListSource.reduce((s, i) => s + i.realization, 0);
  const sumIEff = sumIF - sumIR;
  const sumIUsage = sumIF > 0 ? (sumIR / sumIF) * 100 : 0;

  const itemBody = [
    ...itemListSource.map((i, idx) => [
      String(idx + 1),
      i.item,
      formatIDR(i.budget),
      formatIDR(i.forecast),
      formatIDR(i.realization),
      formatSignedIDR(i.diffFA),
      `${i.usage.toFixed(1)}%`
    ]),
    [
      '',
      'TOTAL KESELURUHAN',
      formatIDR(sumIB),
      formatIDR(sumIF),
      formatIDR(sumIR),
      formatSignedIDR(sumIEff),
      `${sumIUsage.toFixed(1)}%`
    ]
  ];
  const itemTotalIdx = itemBody.length - 1;

  autoTable(doc, {
    startY: cursorY,
    margin: { top: 25, left: 14, right: 14, bottom: 18 },
    head: [['#', 'Nama Pos Item', 'Budget Plan', 'Forecast', 'Realisasi', 'Efisiensi (F - R)', 'Utilisasi']],
    body: itemBody,
    theme: 'plain',
    headStyles: {
      fillColor: PALETTE.navyMid,
      textColor: PALETTE.white,
      fontSize: 7.4,
      fontStyle: 'bold',
      cellPadding: { top: 2.5, bottom: 2.5, left: 2.2, right: 2.2 }
    },
    alternateRowStyles: {
      fillColor: PALETTE.canvas
    },
    styles: {
      fontSize: 7.1,
      cellPadding: { top: 2, bottom: 2.4, left: 2.2, right: 2.2 },
      textColor: PALETTE.ink,
      lineColor: PALETTE.border,
      lineWidth: { bottom: 0.15 }
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', textColor: PALETTE.muted },
      1: { fontStyle: 'bold', cellWidth: 49 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right', fontStyle: 'bold' },
      6: { halign: 'right', cellWidth: 23, fontStyle: 'bold', cellPadding: { top: 1.6, bottom: 4.2, left: 2, right: 2.2 } }
    },
    didParseCell: data => {
      if (data.section === 'head' && data.column.index >= 2) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body') {
        if (data.row.index === itemTotalIdx) {
          data.cell.styles.fillColor = PALETTE.surfaceAlt;
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = PALETTE.navy;
          data.cell.styles.lineWidth = { top: 0.4, bottom: 0.5 };
          data.cell.styles.lineColor = PALETTE.navy;
        }
        if (data.column.index === 5) {
          const rawStr = String(data.cell.raw || '');
          if (rawStr.startsWith('+')) data.cell.styles.textColor = PALETTE.emerald;
          else if (rawStr.startsWith('-')) data.cell.styles.textColor = PALETTE.rose;
        }
        if (data.column.index === 6) {
          const pct = parseFloat(String(data.cell.raw || '0'));
          if (pct > 100) data.cell.styles.textColor = PALETTE.rose;
          else if (pct > 85) data.cell.styles.textColor = PALETTE.amber;
          else data.cell.styles.textColor = PALETTE.emerald;
        }
      }
    },
    didDrawCell: data => {
      // Draw mini inline utilization progress bar inside Utilisasi column
      if (data.section === 'body' && data.column.index === 6 && data.row.index !== itemTotalIdx) {
        const pct = parseFloat(String(data.cell.raw || '0')) || 0;
        const barW = Math.max(8, data.cell.width - 4.4);
        const barX = data.cell.x + 2.2;
        const barY = data.cell.y + data.cell.height - 2.7;
        const barH = 1.2;

        doc.setFillColor(...PALETTE.border);
        doc.roundedRect(barX, barY, barW, barH, 0.5, 0.5, 'F');

        const fillW = Math.min(1, Math.max(0, pct / 100)) * barW;
        if (fillW > 0) {
          const barColor = pct > 100 ? PALETTE.rose : pct > 85 ? PALETTE.amber : PALETTE.emerald;
          doc.setFillColor(...barColor);
          doc.roundedRect(barX, barY, Math.max(1, fillW), barH, 0.5, 0.5, 'F');
        }
      }
    },
    didDrawPage: () => {
      drawInteriorHeader(doc, payload);
    }
  });

  // ============================================================================
  // DIGITAL VERIFICATION & MANAGEMENT APPROVAL BLOCK (Smart Page-Break)
  // ============================================================================
  // @ts-expect-error lastAutoTable injected by jspdf-autotable
  let signY = (doc.lastAutoTable?.finalY || 200) + 10;
  if (signY + 52 > 282) {
    doc.addPage();
    drawInteriorHeader(doc, payload);
    signY = 28;
  }

  doc.setFillColor(...PALETTE.canvas);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, signY, 182, 47, 2.5, 2.5, 'FD');

  // Vertical divider between Verification Metadata & Approval Stamp
  doc.setDrawColor(...PALETTE.border);
  doc.line(112, signY + 4, 112, signY + 43);

  // Left: System Verification Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PALETTE.navy);
  doc.text('VERIFIKASI & KEABSAHAN DOKUMEN', 19, signY + 8);

  const verifRows = [
    ['No. Referensi', docRefId],
    ['Periode Fiskal', payload.periodLabel],
    ['Cakupan Bagian', fitSingleLineText(doc, payload.filterLabel, 58, 7.2, 6).fittedText],
    ['Total Pos Item', `${itemListSource.length} Pos Anggaran`],
    ['Protokol Audit', 'DABACO Enterprise Control v2.4']
  ];
  let vy = signY + 14.5;
  verifRows.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...PALETTE.muted);
    doc.text(k, 19, vy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...PALETTE.ink);
    doc.text(v, 47, vy);
    vy += 5.4;
  });

  // Right: Official E-Approval Seal & Signatory
  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PALETTE.slate);
  doc.text(`Mojokerto, ${todayFormatted}`, 118, signY + 8);
  doc.text('Mengetahui & Menyetujui,', 118, signY + 12.8);

  // Digital E-Verified Stamp Card
  doc.setFillColor(...PALETTE.emeraldTint);
  doc.setDrawColor(...PALETTE.emerald);
  doc.setLineWidth(0.35);
  doc.roundedRect(118, signY + 15.5, 68, 14, 1.8, 1.8, 'FD');

  drawStatusVectorIcon(doc, 125.5, signY + 22.5, 'ok', PALETTE.emerald);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...PALETTE.emerald);
  doc.text('E-VERIFIED & APPROVED', 132, signY + 21.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(...PALETTE.slate);
  doc.text(`Tervalidasi secara elektronik • ${generatedTimestamp}`, 132, signY + 26.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...PALETTE.navy);
  doc.text('HR Department Head', 118, signY + 35.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...PALETTE.muted);
  doc.text('PT AJINOMOTO INDONESIA - PT AJINEX INTERNATIONAL (MOJOKERTO)', 118, signY + 40.5);

  // ============================================================================
  // GLOBAL CONSISTENT FOOTERS (PAGE X OF Y)
  // ============================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.25);
    doc.line(14, 285.5, 196, 285.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.muted);
    doc.text(
      'CONFIDENTIAL — PT AJINOMOTO INDONESIA (MOJOKERTO FACTORY) • DABACO SYSTEM',
      14,
      290
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PALETTE.navy);
    doc.text(`Halaman ${p} dari ${totalPages}`, 196, 290, { align: 'right' });
  }

  // Save/Download PDF
  const filename = `DABACO_Executive_Report_${payload.periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}
