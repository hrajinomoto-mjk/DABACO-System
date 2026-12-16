import * as XLSX from 'xlsx';
import {
  BudgetRecord,
  ForecastRecord,
  RealizationRecord,
  MasterCostCenter,
  MasterItem,
  BulkUploadTarget,
  ValidatedRow,
  PreValidationSummary,
  UnifiedParsedRow,
  UnifiedImportPayload
} from '../types';
import {
  parseCSV,
  autoMapHeaders,
  parseFinancialAmount,
  normalizeMonth,
  normalizeDate,
  monthToNumberStr,
  SCHEMA_DEFINITIONS
} from './csvParser';
import { Language } from './i18n';

export interface ParsedSpreadsheetResult {
  headers: string[];
  rows: Record<string, string>[];
  sheetNames: string[];
  activeSheetName: string;
  detectedSource: 'unified_sheet' | 'multi_sheet_merged' | 'single_sheet' | 'csv';
}

const GUIDE_OR_REF_SHEET_KEYWORDS = [
  'panduan',
  'guide',
  'instruction',
  'petunjuk',
  'referensi',
  'reference',
  'master'
];

const UNIFIED_SHEET_KEYWORDS = ['update_terpadu', 'dabaco_update', 'unified', 'gabungan', 'terpadu'];

function formatCellValue(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    // SheetJS cellDates can be 23:59:59 previous day due to timezone/leap-ms rounding; add 60s buffer
    const safe = new Date(val.getTime() + 60 * 1000);
    const y = safe.getFullYear();
    const m = String(safe.getMonth() + 1).padStart(2, '0');
    const d = String(safe.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number') {
    if (!isFinite(val)) return '';
    return String(val);
  }
  return String(val).trim();
}

function isGuideSheet(name: string): boolean {
  const lower = name.toLowerCase().trim();
  return GUIDE_OR_REF_SHEET_KEYWORDS.some(kw => lower.includes(kw));
}

function scoreHeaderRow(cells: string[]): number {
  const joined = cells.map(c => c.toLowerCase().trim()).filter(Boolean);
  if (joined.length < 2) return 0;
  const keywords = [
    'tahun', 'year', 'fy',
    'bulan', 'month', 'periode',
    'cost', 'cc', 'departemen', 'dept',
    'item', 'akun', 'account', 'coa',
    'budget', 'forecast', 'realisasi', 'realization', 'aktual', 'nominal', 'amount',
    'tanggal', 'date', 'tgl', 'keterangan', 'memo'
  ];
  let score = 0;
  for (const cell of joined) {
    if (keywords.some(kw => cell.includes(kw))) {
      score += 2;
    } else if (cell.length > 0 && isNaN(Number(cell))) {
      score += 0.2;
    }
  }
  return score;
}

function worksheetToTable(ws: XLSX.WorkSheet): { headers: string[]; rows: Record<string, string>[] } {
  const matrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: true, defval: '' });
  if (!matrix || matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  // Scan top 8 rows to find best header row (supports Excel files with title banners above table)
  let headerRowIndex = 0;
  let bestScore = -1;
  const scanLimit = Math.min(8, matrix.length);

  for (let i = 0; i < scanLimit; i++) {
    const rowCells = (matrix[i] || []).map(formatCellValue);
    const nonEmptyCount = rowCells.filter(c => c !== '').length;
    if (nonEmptyCount < 2) continue;
    const score = scoreHeaderRow(rowCells);
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = i;
    }
  }

  const rawHeaderCells = (matrix[headerRowIndex] || []).map(formatCellValue);
  // Trim trailing empty columns
  let lastNonEmptyCol = rawHeaderCells.length - 1;
  while (lastNonEmptyCol >= 0 && rawHeaderCells[lastNonEmptyCol] === '') {
    lastNonEmptyCol--;
  }
  if (lastNonEmptyCol < 0) {
    return { headers: [], rows: [] };
  }

  const seenHeaders = new Map<string, number>();
  const headers: string[] = [];
  for (let c = 0; c <= lastNonEmptyCol; c++) {
    const base = rawHeaderCells[c] || `Kolom_${c + 1}`;
    const count = seenHeaders.get(base) || 0;
    seenHeaders.set(base, count + 1);
    headers.push(count === 0 ? base : `${base}_${count + 1}`);
  }

  const rows: Record<string, string>[] = [];
  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const rowArr = matrix[r] || [];
    const formatted = headers.map((_, idx) => formatCellValue(rowArr[idx]));
    if (formatted.every(cell => cell === '')) continue;

    // Skip footer total rows if user accidentally kept a "TOTAL" summary line
    const firstCellLower = formatted[0].toLowerCase();
    if (firstCellLower === 'total' || firstCellLower === 'grand total' || firstCellLower === 'jumlah total') {
      continue;
    }

    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = formatted[idx] ?? '';
    });
    rows.push(rowObj);
  }

  return { headers, rows };
}

function mergeSeparateDatasetSheets(
  wb: XLSX.WorkBook,
  budgetSheetName?: string,
  forecastSheetName?: string,
  realizationSheetName?: string
): { headers: string[]; rows: Record<string, string>[] } {
  const unifiedHeaders = [
    'Tahun',
    'Bulan',
    'Cost_Center',
    'Kode_Item',
    'Nominal_Budget',
    'Nominal_Forecast',
    'Nominal_Realisasi',
    'Tanggal_Realisasi',
    'Keterangan'
  ];

  interface MergedBucket {
    year: string;
    month: string;
    costCenter: string;
    item: string;
    budgetAmount: string;
    forecastAmount: string;
    realizations: Array<{ amount: string; date: string; keterangan: string }>;
  }

  const buckets = new Map<string, MergedBucket>();

  const ensureBucket = (year: string, month: string, cc: string, item: string): MergedBucket => {
    const normMonth = normalizeMonth(month) || month;
    const key = `${year}|${normMonth}|${cc.trim().toUpperCase()}|${item.trim().toUpperCase()}`;
    let existing = buckets.get(key);
    if (!existing) {
      existing = {
        year,
        month: normMonth,
        costCenter: cc.trim(),
        item: item.trim(),
        budgetAmount: '',
        forecastAmount: '',
        realizations: []
      };
      buckets.set(key, existing);
    }
    return existing;
  };

  if (budgetSheetName && wb.Sheets[budgetSheetName]) {
    const { headers, rows } = worksheetToTable(wb.Sheets[budgetSheetName]);
    const map = autoMapHeaders(headers, 'budget');
    rows.forEach(r => {
      const year = (map.year ? r[map.year] : '') || '';
      const month = (map.month ? r[map.month] : '') || '';
      const cc = (map.costCenter ? r[map.costCenter] : '') || '';
      const item = (map.item ? r[map.item] : '') || '';
      const amount = (map.amount ? r[map.amount] : '') || '';
      if (!cc && !item && !amount) return;
      const b = ensureBucket(year, month, cc, item);
      if (amount !== '') b.budgetAmount = amount;
    });
  }

  if (forecastSheetName && wb.Sheets[forecastSheetName]) {
    const { headers, rows } = worksheetToTable(wb.Sheets[forecastSheetName]);
    const map = autoMapHeaders(headers, 'forecast');
    rows.forEach(r => {
      const year = (map.year ? r[map.year] : '') || '';
      const month = (map.month ? r[map.month] : '') || '';
      const cc = (map.costCenter ? r[map.costCenter] : '') || '';
      const item = (map.item ? r[map.item] : '') || '';
      const amount = (map.amount ? r[map.amount] : '') || '';
      if (!cc && !item && !amount) return;
      const b = ensureBucket(year, month, cc, item);
      if (amount !== '') b.forecastAmount = amount;
    });
  }

  if (realizationSheetName && wb.Sheets[realizationSheetName]) {
    const { headers, rows } = worksheetToTable(wb.Sheets[realizationSheetName]);
    const map = autoMapHeaders(headers, 'realization');
    rows.forEach(r => {
      const rawDate = (map.tanggal ? r[map.tanggal] : '') || '';
      const normD = normalizeDate(rawDate);
      const year = (map.year && r[map.year]) ? r[map.year] : (normD ? String(normD.year) : '');
      const month = (map.month && r[map.month]) ? r[map.month] : (normD ? normD.month : '');
      const cc = (map.costCenter ? r[map.costCenter] : '') || '';
      const item = (map.item ? r[map.item] : '') || '';
      const amount = (map.amount ? r[map.amount] : '') || '';
      const ket = (map.keterangan ? r[map.keterangan] : '') || '';
      if (!cc && !item && !amount) return;
      const b = ensureBucket(year, month, cc, item);
      if (amount !== '') {
        b.realizations.push({
          amount,
          date: normD ? normD.dateStr : rawDate,
          keterangan: ket
        });
      }
    });
  }

  const mergedRows: Record<string, string>[] = [];
  buckets.forEach(b => {
    if (b.realizations.length === 0) {
      mergedRows.push({
        Tahun: b.year,
        Bulan: b.month,
        Cost_Center: b.costCenter,
        Kode_Item: b.item,
        Nominal_Budget: b.budgetAmount,
        Nominal_Forecast: b.forecastAmount,
        Nominal_Realisasi: '',
        Tanggal_Realisasi: '',
        Keterangan: ''
      });
    } else {
      b.realizations.forEach((rel, idx) => {
        mergedRows.push({
          Tahun: b.year,
          Bulan: b.month,
          Cost_Center: b.costCenter,
          Kode_Item: b.item,
          Nominal_Budget: idx === 0 ? b.budgetAmount : '',
          Nominal_Forecast: idx === 0 ? b.forecastAmount : '',
          Nominal_Realisasi: rel.amount,
          Tanggal_Realisasi: rel.date,
          Keterangan: rel.keterangan
        });
      });
    }
  });

  return { headers: unifiedHeaders, rows: mergedRows };
}

/**
 * Parses .xlsx, .xls, or .csv/.tsv files cleanly into header+row tables.
 * Automatically detects Unified sheets OR merges separate Budget / Forecast / Realization tabs.
 */
export async function parseSpreadsheetFile(
  file: File,
  preferredTarget: BulkUploadTarget = 'unified'
): Promise<ParsedSpreadsheetResult> {
  const lowerName = file.name.toLowerCase();
  const isCSVLike =
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.tsv') ||
    lowerName.endsWith('.txt') ||
    file.type === 'text/csv';

  if (isCSVLike) {
    const text = await file.text();
    const parsed = parseCSV(text);
    return {
      headers: parsed.headers,
      rows: parsed.rows,
      sheetNames: ['CSV'],
      activeSheetName: 'CSV',
      detectedSource: 'csv'
    };
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) {
    return {
      headers: [],
      rows: [],
      sheetNames: [],
      activeSheetName: '',
      detectedSource: 'single_sheet'
    };
  }

  const dataSheets = sheetNames.filter(name => !isGuideSheet(name));
  const candidateSheets = dataSheets.length > 0 ? dataSheets : sheetNames;

  // 1. Check for dedicated Unified sheet first
  const unifiedSheet = candidateSheets.find(name => {
    const lower = name.toLowerCase().replace(/\s+/g, '_');
    return UNIFIED_SHEET_KEYWORDS.some(kw => lower.includes(kw));
  });

  if (unifiedSheet && preferredTarget === 'unified') {
    const table = worksheetToTable(wb.Sheets[unifiedSheet]);
    return {
      headers: table.headers,
      rows: table.rows,
      sheetNames,
      activeSheetName: unifiedSheet,
      detectedSource: 'unified_sheet'
    };
  }

  // 2. Check if workbook has separate Budget / Forecast / Realization tabs
  const budgetTab = candidateSheets.find(n => n.toLowerCase().includes('budget'));
  const forecastTab = candidateSheets.find(n => n.toLowerCase().includes('forecast') || n.toLowerCase().includes('proyeksi'));
  const realizationTab = candidateSheets.find(
    n => n.toLowerCase().includes('realisasi') || n.toLowerCase().includes('realization') || n.toLowerCase().includes('actual')
  );
  const detectedDatasetTabCount = [budgetTab, forecastTab, realizationTab].filter(Boolean).length;

  if (preferredTarget === 'unified' && detectedDatasetTabCount >= 2) {
    const merged = mergeSeparateDatasetSheets(wb, budgetTab, forecastTab, realizationTab);
    return {
      headers: merged.headers,
      rows: merged.rows,
      sheetNames,
      activeSheetName: [budgetTab, forecastTab, realizationTab].filter(Boolean).join(' + '),
      detectedSource: 'multi_sheet_merged'
    };
  }

  // 3. Single target specific sheet or fallback first non-guide sheet
  let chosenSheet = candidateSheets[0];
  if (preferredTarget === 'budget' && budgetTab) chosenSheet = budgetTab;
  else if (preferredTarget === 'forecast' && forecastTab) chosenSheet = forecastTab;
  else if (preferredTarget === 'realization' && realizationTab) chosenSheet = realizationTab;
  else if (unifiedSheet) chosenSheet = unifiedSheet;

  const table = worksheetToTable(wb.Sheets[chosenSheet]);
  return {
    headers: table.headers,
    rows: table.rows,
    sheetNames,
    activeSheetName: chosenSheet,
    detectedSource: unifiedSheet === chosenSheet ? 'unified_sheet' : 'single_sheet'
  };
}

/**
 * Validates unified rows combining Budget, Forecast, and Realization in one spreadsheet.
 */
export function preValidateUnifiedRows(
  rawRows: Record<string, string>[],
  headerMapping: Record<string, string>,
  masterCostCenters: MasterCostCenter[],
  masterItems: MasterItem[],
  lang: Language = 'id'
): {
  validatedRows: ValidatedRow<UnifiedParsedRow>[];
  summary: PreValidationSummary;
} {
  const isEn = lang === 'en';
  const knownCostCenters = new Set(masterCostCenters.map(cc => cc.code.toUpperCase()));
  const knownItems = new Set(masterItems.map(item => item.code.toUpperCase()));

  const requiredStructural = SCHEMA_DEFINITIONS.unified
    .filter(f => f.required && (!headerMapping[f.key] || headerMapping[f.key].trim() === ''))
    .map(f => f.label);

  const hasAnyAmountColumn =
    Boolean(headerMapping.budgetAmount) ||
    Boolean(headerMapping.forecastAmount) ||
    Boolean(headerMapping.realizationAmount);

  const unmappedRequiredFields = [...requiredStructural];
  if (!hasAnyAmountColumn) {
    unmappedRequiredFields.push(
      isEn
        ? 'At least 1 nominal column (Budget / Forecast / Realization)'
        : 'Minimal 1 kolom nominal (Budget / Forecast / Realisasi)'
    );
  }

  const validatedRows: ValidatedRow<UnifiedParsedRow>[] = [];
  let validCount = 0;
  let errorCount = 0;
  let warningCount = 0;
  let budgetCount = 0;
  let forecastCount = 0;
  let realizationCount = 0;
  let totalBudgetAmount = 0;
  let totalForecastAmount = 0;
  let totalRealizationAmount = 0;

  rawRows.forEach((row, index) => {
    const errors: ValidatedRow['errors'] = [];
    const rowIndex = index + 1;

    if (unmappedRequiredFields.length > 0) {
      errors.push({
        field: 'mapping',
        message: isEn
          ? `Required columns unmapped: ${unmappedRequiredFields.join(', ')}`
          : `Kolom wajib belum dipetakan: ${unmappedRequiredFields.join(', ')}`,
        severity: 'error'
      });
    }

    const rawYear = headerMapping.year ? row[headerMapping.year] : '';
    const rawMonth = headerMapping.month ? row[headerMapping.month] : '';
    const rawCC = headerMapping.costCenter ? row[headerMapping.costCenter] : '';
    const rawItem = headerMapping.item ? row[headerMapping.item] : '';
    const rawItemName = headerMapping.itemName ? row[headerMapping.itemName] : '';
    const rawBudget = headerMapping.budgetAmount ? row[headerMapping.budgetAmount] : '';
    const rawForecast = headerMapping.forecastAmount ? row[headerMapping.forecastAmount] : '';
    const rawRealization = headerMapping.realizationAmount ? row[headerMapping.realizationAmount] : '';
    const rawRealDate = headerMapping.realizationDate ? row[headerMapping.realizationDate] : '';
    const rawKet = headerMapping.keterangan ? row[headerMapping.keterangan] : '';

    // 1. Year
    const yearNum = parseInt(String(rawYear || '').trim(), 10);
    if (!rawYear || isNaN(yearNum) || yearNum < 2000 || yearNum > 2100) {
      errors.push({
        field: 'year',
        message: isEn
          ? `Invalid year: "${rawYear || 'empty'}" (4-digit e.g. 2026)`
          : `Tahun tidak valid: "${rawYear || 'kosong'}" (Harus 4 digit, misal 2026)`,
        severity: 'error'
      });
    }

    // 2. Month
    const normMonth = normalizeMonth(rawMonth);
    if (!normMonth) {
      errors.push({
        field: 'month',
        message: isEn
          ? `Invalid month: "${rawMonth || 'empty'}" (use Jan..Dec or 1..12)`
          : `Bulan tidak valid: "${rawMonth || 'kosong'}" (Gunakan Jan..Dec atau 1..12)`,
        severity: 'error'
      });
    }

    // 3. Cost Center
    const cleanCC = (rawCC || '').trim();
    if (!cleanCC) {
      errors.push({
        field: 'costCenter',
        message: isEn ? 'Cost Center is required' : 'Kode Cost Center wajib diisi',
        severity: 'error'
      });
    } else if (!knownCostCenters.has(cleanCC.toUpperCase())) {
      errors.push({
        field: 'costCenter',
        message: isEn
          ? `New Cost Center "${cleanCC}" (will be auto-registered)`
          : `Cost Center baru "${cleanCC}" (otomatis didaftarkan ke master)`,
        severity: 'warning'
      });
    }

    // 4. Item
    const cleanItem = (rawItem || '').trim();
    if (!cleanItem) {
      errors.push({
        field: 'item',
        message: isEn ? 'Item Code is required' : 'Kode Item wajib diisi',
        severity: 'error'
      });
    } else if (!knownItems.has(cleanItem.toUpperCase())) {
      errors.push({
        field: 'item',
        message: isEn
          ? `New Item "${cleanItem}" (will be auto-registered)`
          : `Item baru "${cleanItem}" (otomatis didaftarkan ke Master Item)`,
        severity: 'warning'
      });
    }

    // 5. Amounts (empty or '-' means skip updating that metric on this row)
    const parseOptionalAmount = (raw: string, fieldKey: string, labelId: string, labelEn: string): number | null => {
      const trimmed = (raw || '').trim();
      if (!trimmed || trimmed === '-' || trimmed === '—') return null;
      const parsed = parseFinancialAmount(trimmed);
      if (parsed === null) {
        errors.push({
          field: fieldKey,
          message: isEn
            ? `Invalid ${labelEn} amount: "${trimmed}"`
            : `Nominal ${labelId} tidak valid: "${trimmed}"`,
          severity: 'error'
        });
        return null;
      }
      if (parsed < 0) {
        errors.push({
          field: fieldKey,
          message: isEn
            ? `Negative ${labelEn} amount (${parsed.toLocaleString('en-US')})`
            : `Nominal ${labelId} bernilai negatif (${parsed.toLocaleString('id-ID')})`,
          severity: 'warning'
        });
      }
      return parsed;
    };

    const budgetAmt = parseOptionalAmount(rawBudget, 'budgetAmount', 'Budget', 'Budget');
    const forecastAmt = parseOptionalAmount(rawForecast, 'forecastAmount', 'Forecast', 'Forecast');
    const realizationAmt = parseOptionalAmount(rawRealization, 'realizationAmount', 'Realisasi', 'Realization');

    const hasValidAmountError = errors.some(
      e => e.field === 'budgetAmount' || e.field === 'forecastAmount' || e.field === 'realizationAmount'
    );

    if (!hasValidAmountError && budgetAmt === null && forecastAmt === null && realizationAmt === null) {
      errors.push({
        field: 'amounts',
        message: isEn
          ? 'Fill at least one nominal column: Budget, Forecast, or Realization'
          : 'Isi minimal satu nominal: Budget, Forecast, atau Realisasi',
        severity: 'error'
      });
    }

    // 6. Realization Date (only validated when Realization has a value and date cell is filled)
    let resolvedRealDate: string | undefined = undefined;
    if (realizationAmt !== null) {
      const trimmedDate = (rawRealDate || '').trim();
      if (trimmedDate) {
        const parsedD = normalizeDate(trimmedDate);
        if (!parsedD) {
          errors.push({
            field: 'realizationDate',
            message: isEn
              ? `Unrecognized date "${trimmedDate}" (use YYYY-MM-DD)`
              : `Format tanggal realisasi tidak valid: "${trimmedDate}" (gunakan YYYY-MM-DD)`,
            severity: 'error'
          });
        } else {
          resolvedRealDate = parsedD.dateStr;
        }
      } else if (normMonth && !isNaN(yearNum)) {
        // Default safely to 1st of the period month when user enters monthly realization summary without a specific day
        resolvedRealDate = `${yearNum}-${monthToNumberStr(normMonth)}-01`;
      }
    }

    const hasFatal = errors.some(e => e.severity === 'error');
    const hasWarn = errors.some(e => e.severity === 'warning');

    let parsedData: UnifiedParsedRow | null = null;
    if (!hasFatal && normMonth && !isNaN(yearNum)) {
      parsedData = {
        year: yearNum,
        month: normMonth,
        costCenter: cleanCC,
        item: cleanItem,
        itemName: (rawItemName || '').trim() || undefined,
        budgetAmount: budgetAmt,
        forecastAmount: forecastAmt,
        realizationAmount: realizationAmt,
        realizationDate: resolvedRealDate,
        keterangan: (rawKet || '').trim() || undefined
      };

      if (budgetAmt !== null) {
        budgetCount++;
        totalBudgetAmount += budgetAmt;
      }
      if (forecastAmt !== null) {
        forecastCount++;
        totalForecastAmount += forecastAmt;
      }
      if (realizationAmt !== null) {
        realizationCount++;
        totalRealizationAmount += realizationAmt;
      }
      validCount++;
    } else {
      errorCount++;
    }

    if (hasWarn) warningCount++;

    validatedRows.push({
      rowIndex,
      rawData: row,
      parsedData,
      isValid: !hasFatal,
      hasWarnings: hasWarn,
      errors
    });
  });

  return {
    validatedRows,
    summary: {
      totalRows: rawRows.length,
      validCount,
      errorCount,
      warningCount,
      unmappedRequiredFields,
      budgetCount,
      forecastCount,
      realizationCount,
      totalBudgetAmount,
      totalForecastAmount,
      totalRealizationAmount
    }
  };
}

/**
 * Converts validated unified rows into split payloads for Budget, Forecast, and Realization tables.
 */
export function buildUnifiedPayload(
  validatedRows: ValidatedRow<UnifiedParsedRow>[],
  skipInvalidRows = true
): UnifiedImportPayload {
  const usable = skipInvalidRows
    ? validatedRows.filter(r => r.isValid && r.parsedData !== null)
    : validatedRows.filter(r => r.parsedData !== null);

  const budget: Omit<BudgetRecord, 'id'>[] = [];
  const forecast: Omit<ForecastRecord, 'id'>[] = [];
  const realization: Omit<RealizationRecord, 'id'>[] = [];
  const optionalItemNames: Record<string, string> = {};

  usable.forEach(row => {
    const d = row.parsedData!;
    if (d.itemName) {
      optionalItemNames[d.item.toUpperCase()] = d.itemName;
    }
    if (d.budgetAmount !== null) {
      budget.push({
        year: d.year,
        month: d.month,
        costCenter: d.costCenter,
        item: d.item,
        amount: d.budgetAmount
      });
    }
    if (d.forecastAmount !== null) {
      forecast.push({
        year: d.year,
        month: d.month,
        costCenter: d.costCenter,
        item: d.item,
        amount: d.forecastAmount
      });
    }
    if (d.realizationAmount !== null) {
      realization.push({
        tanggal: d.realizationDate || `${d.year}-${monthToNumberStr(d.month)}-01`,
        year: d.year,
        month: d.month,
        costCenter: d.costCenter,
        item: d.item,
        amount: d.realizationAmount,
        keterangan: d.keterangan || `Update Terpadu Excel (${d.month} ${d.year})`
      });
    }
  });

  return {
    budget,
    forecast,
    realization,
    optionalItemNames,
    includedTargets: {
      budget: budget.length > 0,
      forecast: forecast.length > 0,
      realization: realization.length > 0
    }
  };
}

interface DownloadExcelOptions {
  mode: 'blank' | 'prefilled';
  costCenters: MasterCostCenter[];
  masterItems: MasterItem[];
  budget?: BudgetRecord[];
  forecast?: ForecastRecord[];
  realization?: RealizationRecord[];
  lang?: Language;
}

/**
 * Generates and downloads an intuitive multi-sheet .xlsx workbook combining
 * Budget, Forecast, and Realization in one clean update table + Reference + Guide sheets.
 */
export function downloadUnifiedExcelTemplate({
  mode,
  costCenters,
  masterItems,
  budget = [],
  forecast = [],
  realization = [],
  lang = 'id'
}: DownloadExcelOptions): string {
  const isEn = lang === 'en';
  const wb = XLSX.utils.book_new();

  const itemMap = new Map<string, MasterItem>();
  masterItems.forEach(it => itemMap.set((it.code || '').trim().toUpperCase(), it));

  const headers = [
    'Tahun',
    'Bulan',
    'Cost_Center',
    'Kode_Item',
    'Nama_Item_Opsional',
    'Nominal_Budget',
    'Nominal_Forecast',
    'Nominal_Realisasi',
    'Tanggal_Realisasi',
    'Keterangan'
  ];

  const dataRows: any[][] = [];

  if (mode === 'prefilled' && (budget.length > 0 || forecast.length > 0 || realization.length > 0)) {
    interface CombinedBucket {
      year: number;
      month: string;
      costCenter: string;
      item: string;
      budget: number | '';
      forecast: number | '';
      realizations: Array<{ amount: number; tanggal: string; keterangan: string }>;
    }

    const combinedMap = new Map<string, CombinedBucket>();
    const getBucket = (year: number, month: string, cc: string, item: string): CombinedBucket => {
      const normM = normalizeMonth(month) || month;
      const cleanCC = (cc || '').trim();
      const cleanItem = (item || '').trim();
      const key = `${year}|${normM}|${cleanCC.toUpperCase()}|${cleanItem.toUpperCase()}`;
      let b = combinedMap.get(key);
      if (!b) {
        b = { year, month: normM, costCenter: cleanCC, item: cleanItem, budget: '', forecast: '', realizations: [] };
        combinedMap.set(key, b);
      }
      return b;
    };

    budget.forEach(b => {
      const bucket = getBucket(b.year, b.month, b.costCenter, b.item);
      bucket.budget = Number(bucket.budget || 0) + b.amount;
    });
    forecast.forEach(f => {
      const bucket = getBucket(f.year, f.month, f.costCenter, f.item);
      bucket.forecast = Number(bucket.forecast || 0) + f.amount;
    });
    realization.forEach(r => {
      const bucket = getBucket(r.year, r.month, r.costCenter, r.item);
      bucket.realizations.push({
        amount: r.amount,
        tanggal: r.tanggal || `${r.year}-${monthToNumberStr(r.month)}-01`,
        keterangan: r.keterangan || ''
      });
    });

    const sortedBuckets = Array.from(combinedMap.values()).sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      const ccCmp = a.costCenter.localeCompare(b.costCenter);
      if (ccCmp !== 0) return ccCmp;
      return a.item.localeCompare(b.item);
    });

    sortedBuckets.forEach(bucket => {
      const itemLabel = itemMap.get(bucket.item.trim().toUpperCase())?.name || '';
      if (bucket.realizations.length === 0) {
        dataRows.push([
          bucket.year,
          bucket.month,
          bucket.costCenter,
          bucket.item,
          itemLabel,
          bucket.budget,
          bucket.forecast,
          '',
          '',
          ''
        ]);
      } else {
        bucket.realizations.forEach((rel, idx) => {
          dataRows.push([
            bucket.year,
            bucket.month,
            bucket.costCenter,
            bucket.item,
            itemLabel,
            idx === 0 ? bucket.budget : '',
            idx === 0 ? bucket.forecast : '',
            rel.amount,
            rel.tanggal,
            rel.keterangan
          ]);
        });
      }
    });
  } else {
    // Blank/Sample friendly template using actual Cost Centers & Master Items where available
    const sampleCC1 = costCenters[0]?.code || 'HR001';
    const sampleCC2 = costCenters[1]?.code || sampleCC1;
    const sampleItem1 = masterItems[0]?.code || 'HR001SALARY';
    const sampleItem1Name = masterItems[0]?.name || 'Gaji & Tunjangan Karyawan';
    const sampleItem2 = masterItems[1]?.code || 'HR001TRAINING';
    const sampleItem2Name = masterItems[1]?.name || 'Pelatihan & Pengembangan SDM';
    const sampleItem3 = masterItems[2]?.code || 'HR001RECRUITMENT';
    const sampleItem3Name = masterItems[2]?.name || 'Rekrutmen Karyawan Baru';

    dataRows.push(
      [2026, 'Apr', sampleCC1, sampleItem1, sampleItem1Name, 150000000, 148000000, 146500000, '2026-04-25', isEn ? 'Example: Full row (Budget + Forecast + Realization)' : 'Contoh lengkap: isi Budget, Forecast, dan Realisasi sekaligus'],
      [2026, 'May', sampleCC1, sampleItem2, sampleItem2Name, 65000000, 70000000, '', '', isEn ? 'Example: Leave Realization blank if not yet spent' : 'Contoh: Kosongkan Realisasi jika pengeluaran belum terjadi'],
      [2026, 'Jun', sampleCC2, sampleItem3, sampleItem3Name, '', 42000000, 41200000, '2026-06-18', isEn ? 'Example: Update Forecast & Realization only without touching Budget' : 'Contoh: Update Forecast & Realisasi saja (Budget tidak berubah)']
    );
  }

  // Sheet 1: Update_Terpadu
  const wsMain = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  wsMain['!cols'] = [
    { wch: 9 },  // Tahun
    { wch: 9 },  // Bulan
    { wch: 15 }, // Cost_Center
    { wch: 28 }, // Kode_Item
    { wch: 34 }, // Nama_Item_Opsional
    { wch: 18 }, // Nominal_Budget
    { wch: 18 }, // Nominal_Forecast
    { wch: 18 }, // Nominal_Realisasi
    { wch: 18 }, // Tanggal_Realisasi
    { wch: 42 }  // Keterangan
  ];
  wsMain['!autofilter'] = { ref: `A1:J${Math.max(2, dataRows.length + 1)}` };

  // Format numeric nominal columns F, G, H nicely as #,##0
  for (let r = 1; r <= dataRows.length; r++) {
    [5, 6, 7].forEach(c => {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = wsMain[addr];
      if (cell && typeof cell.v === 'number') {
        cell.z = '#,##0';
      }
    });
  }
  XLSX.utils.book_append_sheet(wb, wsMain, 'Update_Terpadu');

  // Sheet 2: Referensi_Master (Live Cost Centers & Master Items)
  const refRows: any[][] = [
    ['DAFTAR COST CENTER AKTIF', '', '', '', '', 'DAFTAR MASTER ITEM AKTIF', '', '', ''],
    ['Kode_Cost_Center', 'Nama_Unit', 'Departemen', 'Head_of_Dept', '', 'Kode_Item', 'Nama_Item', 'Kategori', 'Status']
  ];
  const maxRefLen = Math.max(costCenters.length, masterItems.length, 1);
  for (let i = 0; i < maxRefLen; i++) {
    const cc = costCenters[i];
    const it = masterItems[i];
    refRows.push([
      cc ? cc.code : '',
      cc ? cc.name : '',
      cc ? cc.department : '',
      cc ? (cc.headOfDept || '') : '',
      '',
      it ? it.code : '',
      it ? it.name : '',
      it ? it.category : '',
      it ? it.status : ''
    ]);
  }
  const wsRef = XLSX.utils.aoa_to_sheet(refRows);
  wsRef['!cols'] = [
    { wch: 18 }, { wch: 30 }, { wch: 24 }, { wch: 20 },
    { wch: 4 },
    { wch: 30 }, { wch: 36 }, { wch: 24 }, { wch: 10 }
  ];
  XLSX.utils.book_append_sheet(wb, wsRef, 'Referensi_Master');

  // Sheet 3: Panduan_Input
  const guideRows: any[][] = isEn
    ? [
        ['DABACO UNIFIED EXCEL UPDATE FORM — QUICK INPUT GUIDE'],
        ['Fill data inside the "Update_Terpadu" sheet, save as .xlsx, and upload back to the DABACO system.'],
        [''],
        ['Column Name', 'Required?', 'Format / Accepted Values', 'How It Works'],
        ['Tahun', 'Yes', '4-digit calendar year (e.g. 2026, 2027)', 'Calendar year of the record (Fiscal Year Apr-Mar is computed automatically).'],
        ['Bulan', 'Yes', 'Jan..Dec, Mei/Agu/Des, or 1..12', 'Automatically standardized by the system.'],
        ['Cost_Center', 'Yes', 'Exact Cost Center code (see Referensi_Master)', 'New codes are automatically registered in Master Cost Centers.'],
        ['Kode_Item', 'Yes', 'Account/Item code (see Referensi_Master)', 'New item codes are automatically registered in Master Items.'],
        ['Nama_Item_Opsional', 'Optional', 'Free text item label', 'Used as display name if Kode_Item is new.'],
        ['Nominal_Budget', 'At least 1 nominal', 'Plain number e.g. 150000000 (leave blank to skip)', 'Updates/adds Budget Plan only when filled.'],
        ['Nominal_Forecast', 'At least 1 nominal', 'Plain number e.g. 148000000 (leave blank to skip)', 'Updates/adds Forecast only when filled.'],
        ['Nominal_Realisasi', 'At least 1 nominal', 'Plain number e.g. 146500000 (leave blank to skip)', 'Updates/adds Actual Realization only when filled.'],
        ['Tanggal_Realisasi', 'Optional', 'YYYY-MM-DD or DD/MM/YYYY', 'If left blank, defaults to the 1st day of the period month.'],
        ['Keterangan', 'Optional', 'Transaction memo / update notes', 'Stored as remarks on Realization records.']
      ]
    : [
        ['PANDUAN PENGISIAN FORM EXCEL UPDATE TERPADU DABACO'],
        ['Isi atau perbarui angka pada sheet "Update_Terpadu", simpan file (.xlsx), lalu unggah kembali ke sistem DABACO.'],
        [''],
        ['Nama Kolom', 'Status', 'Format / Nilai yang Diterima', 'Penjelasan & Aturan Update'],
        ['Tahun', 'Wajib', '4 digit tahun kalender (contoh: 2026, 2027)', 'Tahun transaksi/periode (Tahun Fiskal Apr-Mar dihitung otomatis oleh sistem).'],
        ['Bulan', 'Wajib', 'Jan..Dec, Mei/Agu/Des, atau angka 1..12', 'Otomatis dinormalisasi ke format sistem.'],
        ['Cost_Center', 'Wajib', 'Kode Cost Center (lihat sheet Referensi_Master)', 'Jika kode baru belum ada di master, sistem otomatis mendaftarkannya.'],
        ['Kode_Item', 'Wajib', 'Kode Item pengeluaran (lihat Referensi_Master)', 'Jika kode item baru belum ada, sistem otomatis mendaftarkannya.'],
        ['Nama_Item_Opsional', 'Opsional', 'Nama uraian item bebas', 'Dipakai sebagai nama item bila Anda menambahkan Kode_Item baru.'],
        ['Nominal_Budget', 'Isi min. 1 nominal', 'Angka murni misal 150000000 (atau kosongkan)', 'Kosongkan jika baris ini tidak ingin mengubah Budget.'],
        ['Nominal_Forecast', 'Isi min. 1 nominal', 'Angka murni misal 148000000 (atau kosongkan)', 'Kosongkan jika baris ini tidak ingin mengubah Forecast.'],
        ['Nominal_Realisasi', 'Isi min. 1 nominal', 'Angka murni misal 146500000 (atau kosongkan)', 'Kosongkan jika belum ada transaksi realisasi pada bulan tersebut.'],
        ['Tanggal_Realisasi', 'Opsional', 'YYYY-MM-DD atau DD/MM/YYYY', 'Jika dikosongkan, sistem otomatis mengisi tanggal 1 pada bulan & tahun terkait.'],
        ['Keterangan', 'Opsional', 'Catatan transaksi / alasan revisi', 'Disimpan sebagai keterangan pada data Realisasi.']
      ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 44 }, { wch: 58 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Input');

  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName =
    mode === 'prefilled'
      ? `DABACO_Update_Terpadu_Live_${dateStamp}.xlsx`
      : `DABACO_Form_Update_Terpadu_Template.xlsx`;

  XLSX.writeFile(wb, fileName);
  return fileName;
}
