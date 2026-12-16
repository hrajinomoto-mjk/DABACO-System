import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  ArrowLeft,
  Download,
  Check,
  X,
  FileText,
  Layers,
  Database,
  RefreshCw,
  AlertCircle,
  Table2
} from 'lucide-react';
import {
  BulkUploadTarget,
  ImportWriteMode,
  BudgetRecord,
  ForecastRecord,
  RealizationRecord,
  MasterCostCenter,
  MasterItem,
  ValidatedRow,
  PreValidationSummary,
  UnifiedParsedRow,
  UnifiedImportPayload
} from '../types';
import { SystemAlertModal, AlertType } from './SystemAlertModal';
import {
  SCHEMA_DEFINITIONS,
  parseCSV,
  autoMapHeaders,
  preValidateRows,
  generateSampleCSV
} from '../utils/csvParser';
import {
  parseSpreadsheetFile,
  preValidateUnifiedRows,
  buildUnifiedPayload,
  downloadUnifiedExcelTemplate
} from '../utils/excelUnified';
import { formatIDR } from '../utils/pdfGenerator';
import { useLanguage } from '../contexts/LanguageContext';

interface BulkUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTarget?: BulkUploadTarget;
  costCenters: MasterCostCenter[];
  masterItems: MasterItem[];
  budget?: BudgetRecord[];
  forecast?: ForecastRecord[];
  realization?: RealizationRecord[];
  onBatchAddBudget: (records: Omit<BudgetRecord, 'id'>[], mode?: ImportWriteMode) => void;
  onBatchAddForecast: (records: Omit<ForecastRecord, 'id'>[], mode?: ImportWriteMode) => void;
  onBatchAddRealization: (records: Omit<RealizationRecord, 'id'>[], mode?: ImportWriteMode) => void;
  onUnifiedBatchImport?: (payload: UnifiedImportPayload, mode: ImportWriteMode) => void;
  darkMode: boolean;
}

type Step = 'upload' | 'mapping' | 'validation' | 'completed';

export const BulkUploadModal: React.FC<BulkUploadModalProps> = ({
  isOpen,
  onClose,
  defaultTarget = 'unified',
  costCenters,
  masterItems,
  budget = [],
  forecast = [],
  realization = [],
  onBatchAddBudget,
  onBatchAddForecast,
  onBatchAddRealization,
  onUnifiedBatchImport,
  darkMode
}) => {
  const { language, tr } = useLanguage();
  const [step, setStep] = useState<Step>('upload');
  const [target, setTarget] = useState<BulkUploadTarget>(defaultTarget);
  const [fileName, setFileName] = useState<string>('');
  const [sheetSourceInfo, setSheetSourceInfo] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isPasting, setIsPasting] = useState<boolean>(false);
  const [pastedText, setPastedText] = useState<string>('');
  const [isReadingFile, setIsReadingFile] = useState<boolean>(false);

  // Parsing & Mapping State
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [headerMapping, setHeaderMapping] = useState<Record<string, string>>({});

  // Validation State
  const [validatedRows, setValidatedRows] = useState<ValidatedRow[]>([]);
  const [validationSummary, setValidationSummary] = useState<PreValidationSummary | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'valid' | 'issues'>('all');
  const [skipInvalidRows, setSkipInvalidRows] = useState<boolean>(true);
  const [importMode, setImportMode] = useState<ImportWriteMode>('upsert');

  // Batch Processing Result State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [importedResult, setImportedResult] = useState<{
    totalRows: number;
    budget: number;
    forecast: number;
    realization: number;
  }>({ totalRows: 0, budget: 0, forecast: 0, realization: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [systemAlert, setSystemAlert] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type?: AlertType;
    detail?: string;
  }>({
    isOpen: false,
    title: '',
    message: ''
  });

  useEffect(() => {
    if (isOpen) {
      setTarget(defaultTarget);
      setImportMode(defaultTarget === 'unified' ? 'upsert' : 'append');
      resetState();
    }
  }, [isOpen, defaultTarget]);

  const resetState = () => {
    setStep('upload');
    setFileName('');
    setSheetSourceInfo('');
    setCsvHeaders([]);
    setRawRows([]);
    setHeaderMapping({});
    setValidatedRows([]);
    setValidationSummary(null);
    setFilterMode('all');
    setIsProcessing(false);
    setIsReadingFile(false);
    setImportedResult({ totalRows: 0, budget: 0, forecast: 0, realization: 0 });
    setIsPasting(false);
    setPastedText('');
  };

  const handleTargetChange = (newTarget: BulkUploadTarget) => {
    setTarget(newTarget);
    if (newTarget === 'unified') {
      setImportMode('upsert');
    } else if (importMode === 'upsert') {
      setImportMode('upsert');
    }
    if (csvHeaders.length > 0) {
      const autoMapped = autoMapHeaders(csvHeaders, newTarget);
      setHeaderMapping(autoMapped);
    }
  };

  const applyParsedTable = (
    headers: string[],
    rows: Record<string, string>[],
    sourceName: string,
    sourceMeta = ''
  ) => {
    if (headers.length === 0 || rows.length === 0) {
      setSystemAlert({
        isOpen: true,
        title: tr('File Kosong / Format Tidak Terbaca', 'Empty File / Unrecognized Format'),
        message: tr(
          'Dokumen yang Anda unggah tidak memiliki baris data atau header kolom tidak dapat dibaca.',
          'The uploaded document has no data rows or the column headers could not be detected.'
        ),
        type: 'warning',
        detail: tr(
          'Pastikan sheet utama memiliki baris header (Tahun, Bulan, Cost_Center, Kode_Item, Nominal_*) dan minimal 1 baris data.',
          'Ensure the main sheet contains column headers (Tahun, Bulan, Cost_Center, Kode_Item, Nominal_*) and at least 1 data row.'
        )
      });
      return;
    }

    setFileName(sourceName);
    setSheetSourceInfo(sourceMeta);
    setCsvHeaders(headers);
    setRawRows(rows);
    setHeaderMapping(autoMapHeaders(headers, target));
    setStep('mapping');
  };

  const processSelectedFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const isSupported =
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.csv') ||
      lower.endsWith('.tsv') ||
      lower.endsWith('.txt') ||
      file.type === 'text/csv';

    if (!isSupported) {
      setSystemAlert({
        isOpen: true,
        title: tr('Format File Tidak Didukung', 'Unsupported File Format'),
        message: tr(
          'Gunakan file Excel (.xlsx / .xls) atau CSV (.csv) untuk mengunggah pembaruan data.',
          'Please upload an Excel (.xlsx / .xls) or CSV (.csv) file.'
        ),
        type: 'error',
        detail: tr(
          'Anda dapat mengunduh Form Excel Terpadu (.xlsx) langsung di langkah ini.',
          'You can download the Unified Excel Form (.xlsx) directly from this screen.'
        )
      });
      return;
    }

    setIsReadingFile(true);
    try {
      const parsed = await parseSpreadsheetFile(file, target);
      const sourceLabel =
        parsed.detectedSource === 'multi_sheet_merged'
          ? tr(
              `Auto-gabung multi-sheet Excel: ${parsed.activeSheetName}`,
              `Auto-merged Excel tabs: ${parsed.activeSheetName}`
            )
          : parsed.detectedSource !== 'csv'
          ? `Sheet: ${parsed.activeSheetName}`
          : 'CSV';
      applyParsedTable(parsed.headers, parsed.rows, file.name, sourceLabel);
    } catch (err: any) {
      setSystemAlert({
        isOpen: true,
        title: tr('Gagal Membaca File Excel', 'Failed to Read Excel File'),
        message: err?.message || tr('Berkas spreadsheet rusak atau terproteksi password.', 'Spreadsheet appears corrupted or password-protected.'),
        type: 'error'
      });
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleDownloadTemplate = (excelMode: 'blank' | 'prefilled') => {
    if (target === 'unified') {
      downloadUnifiedExcelTemplate({
        mode: excelMode,
        costCenters,
        masterItems,
        budget,
        forecast,
        realization,
        lang: language
      });
      return;
    }
    const sample = generateSampleCSV(target);
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `template_${target}_dabaco.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleApplyPastedText = () => {
    if (!pastedText.trim()) {
      setSystemAlert({
        isOpen: true,
        title: tr('Konten Teks Kosong', 'Pasted Content Empty'),
        message: tr(
          'Silakan salin tabel dari Excel lalu tempelkan ke area teks yang tersedia.',
          'Please copy cells from Excel and paste them into the text area first.'
        ),
        type: 'warning'
      });
      return;
    }
    const parsed = parseCSV(pastedText);
    applyParsedTable(parsed.headers, parsed.rows, 'excel_clipboard_paste.tsv', 'Clipboard');
    setIsPasting(false);
  };

  const handleProceedToValidation = () => {
    if (target === 'unified') {
      const result = preValidateUnifiedRows(rawRows, headerMapping, costCenters, masterItems, language);
      setValidatedRows(result.validatedRows);
      setValidationSummary(result.summary);
    } else {
      const result = preValidateRows(rawRows, headerMapping, target, costCenters, masterItems);
      setValidatedRows(result.validatedRows);
      setValidationSummary(result.summary);
    }
    setStep('validation');
  };

  const getHeaderSampleValue = (userCol: string): string => {
    if (!userCol || rawRows.length === 0) return '-';
    const sample = rawRows[0][userCol];
    return sample !== undefined && sample !== '' ? sample : tr('(kosong)', '(empty)');
  };

  const handleExecuteBatchImport = () => {
    const rowsToImport = skipInvalidRows
      ? validatedRows.filter(r => r.isValid && r.parsedData !== null)
      : validatedRows.filter(r => r.parsedData !== null);

    if (rowsToImport.length === 0) {
      setSystemAlert({
        isOpen: true,
        title: tr('Tidak Ada Data Valid', 'No Valid Data Found'),
        message: tr(
          'Tidak ditemukan baris valid untuk disimpan ke database.',
          'No valid rows were found to import into the database.'
        ),
        type: 'error',
        detail: tr(
          'Periksa kembali pemetaan kolom dan perbaiki baris bertanda error pada tabel validasi.',
          'Verify column mappings and fix error rows in the validation preview.'
        )
      });
      return;
    }

    setIsProcessing(true);

    setTimeout(() => {
      if (target === 'unified') {
        const payload = buildUnifiedPayload(
          validatedRows as ValidatedRow<UnifiedParsedRow>[],
          skipInvalidRows
        );
        if (onUnifiedBatchImport) {
          onUnifiedBatchImport(payload, importMode);
        } else {
          if (payload.budget.length > 0) onBatchAddBudget(payload.budget, importMode);
          if (payload.forecast.length > 0) onBatchAddForecast(payload.forecast, importMode);
          if (payload.realization.length > 0) onBatchAddRealization(payload.realization, importMode);
        }
        setImportedResult({
          totalRows: rowsToImport.length,
          budget: payload.budget.length,
          forecast: payload.forecast.length,
          realization: payload.realization.length
        });
      } else if (target === 'budget') {
        const records = rowsToImport.map(r => r.parsedData as Omit<BudgetRecord, 'id'>);
        onBatchAddBudget(records, importMode);
        setImportedResult({ totalRows: records.length, budget: records.length, forecast: 0, realization: 0 });
      } else if (target === 'forecast') {
        const records = rowsToImport.map(r => r.parsedData as Omit<ForecastRecord, 'id'>);
        onBatchAddForecast(records, importMode);
        setImportedResult({ totalRows: records.length, budget: 0, forecast: records.length, realization: 0 });
      } else {
        const records = rowsToImport.map(r => r.parsedData as Omit<RealizationRecord, 'id'>);
        onBatchAddRealization(records, importMode);
        setImportedResult({ totalRows: records.length, budget: 0, forecast: 0, realization: records.length });
      }

      setIsProcessing(false);
      setStep('completed');
    }, 450);
  };

  const displayedRows = useMemo(() => {
    if (filterMode === 'valid') return validatedRows.filter(r => r.isValid);
    if (filterMode === 'issues') return validatedRows.filter(r => !r.isValid || r.hasWarnings);
    return validatedRows;
  }, [validatedRows, filterMode]);

  const currentSchemaFields = SCHEMA_DEFINITIONS[target];
  const requiredFields = currentSchemaFields.filter(f => f.required);
  const mappedRequiredCount = requiredFields.filter(f => Boolean(headerMapping[f.key])).length;
  const hasUnifiedNominalMapped =
    target !== 'unified' ||
    Boolean(headerMapping.budgetAmount) ||
    Boolean(headerMapping.forecastAmount) ||
    Boolean(headerMapping.realizationAmount);
  const isMappingComplete = mappedRequiredCount === requiredFields.length && hasUnifiedNominalMapped;

  const hasExistingData = budget.length > 0 || forecast.length > 0 || realization.length > 0;

  if (!isOpen) return null;

  return (
    <div
      data-i18n-native="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        className={`relative w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${
          darkMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 ${
            darkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-600/10 text-red-600 dark:text-red-400 flex items-center justify-center border border-red-500/20 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold tracking-tight flex flex-wrap items-center gap-2">
                <span>
                  {target === 'unified'
                    ? tr('Form Upload Excel Update Terpadu', 'Unified Excel Document Update')
                    : tr('Bulk Upload Data Keuangan', 'Bulk Upload Financial Data')}
                </span>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  · {tr('Tersambung ke Database', 'Connected to Database')}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {target === 'unified'
                  ? tr(
                      'Satu lembar Excel (.xlsx) untuk update Budget, Forecast, dan Realisasi sekaligus',
                      'One Excel workbook (.xlsx) to update Budget, Forecast, and Realization together'
                    )
                  : tr(
                      'Pra-validasi & pemetaan kolom otomatis ke database DABACO',
                      'Pre-validation & automatic column mapping into the DABACO database'
                    )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Tutup modal', 'Close modal')}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div
          className={`px-6 py-3 border-b flex items-center justify-between text-xs font-semibold ${
            darkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-4 sm:gap-6 overflow-x-auto py-0.5">
            {[
              { id: 'upload', num: '1', label: tr('1. Unduh / Unggah Excel', '1. Form & Upload') },
              { id: 'mapping', num: '2', label: tr('2. Pemetaan Kolom', '2. Column Mapping') },
              { id: 'validation', num: '3', label: tr('3. Validasi & Update', '3. Validate & Sync') },
              { id: 'completed', num: '4', label: tr('4. Selesai', '4. Completed') }
            ].map((s, idx, arr) => {
              const stepOrder: Step[] = ['upload', 'mapping', 'validation', 'completed'];
              const currentIdx = stepOrder.indexOf(step);
              const isDone = idx < currentIdx || (step === 'completed' && idx === 3);
              const isCurrent = s.id === step && step !== 'completed';
              return (
                <React.Fragment key={s.id}>
                  <div
                    className={`flex items-center gap-2 whitespace-nowrap ${
                      isCurrent
                        ? 'text-red-600 dark:text-red-400 font-bold'
                        : isDone
                        ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                        : 'text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                        isCurrent
                          ? 'bg-red-600 text-white'
                          : isDone
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {isDone ? <Check className="w-3 h-3" /> : s.num}
                    </span>
                    <span>{s.label}</span>
                  </div>
                  {idx < arr.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-700 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            <span>{tr('Mode:', 'Mode:')}</span>
            <span className="font-bold text-slate-900 dark:text-white uppercase">
              {target === 'unified'
                ? 'UNIFIED_XLSX'
                : target === 'budget'
                ? 'BUDGET'
                : target === 'forecast'
                ? 'FORECAST'
                : 'REALIZATION'}
            </span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* STEP 1: UPLOAD & DOWNLOAD TEMPLATE */}
          {step === 'upload' && (
            <div className="space-y-5">
              {/* Target Selector: Unified Featured + Single-Table Options */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {tr('Pilih Format Dokumen Unggahan:', 'Select Document Upload Format:')}
                </label>

                <button
                  type="button"
                  onClick={() => handleTargetChange('unified')}
                  className={`w-full p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    target === 'unified'
                      ? 'border-red-500 bg-red-500/5 dark:bg-red-500/10 ring-1 ring-red-500/50'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                        target === 'unified'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                        <span>
                          {tr(
                            'Form Excel Terpadu (Budget + Forecast + Realisasi)',
                            'Unified Excel Form (Budget + Forecast + Realization)'
                          )}
                        </span>
                        <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                          · {tr('Rekomendasi', 'Recommended')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr(
                          '1 file .xlsx untuk update ketiga data sekaligus per bulan, Cost Center, dan Kode Item. Kolom nominal yang dikosongkan tidak akan mengubah data lama.',
                          '1 .xlsx workbook to update all 3 datasets together by month, Cost Center, and Item Code. Blank nominal cells safely preserve existing records.'
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    .XLSX · .XLS · .CSV
                  </div>
                </button>

                {/* Single-schema secondary tabs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'budget' as const,
                      title: tr('Budget Plan Saja', 'Budget Plan Only'),
                      desc: tr('Impor satu tabel plafon anggaran', 'Single-table budget allocation CSV/XLSX')
                    },
                    {
                      id: 'forecast' as const,
                      title: tr('Forecast Saja', 'Forecast Only'),
                      desc: tr('Impor satu tabel estimasi forecast', 'Single-table forecast projection CSV/XLSX')
                    },
                    {
                      id: 'realization' as const,
                      title: tr('Realisasi Saja', 'Realization Only'),
                      desc: tr('Impor satu tabel transaksi aktual', 'Single-table actual realization CSV/XLSX')
                    }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleTargetChange(opt.id)}
                      className={`px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        target === opt.id
                          ? 'border-slate-900 dark:border-slate-200 bg-slate-100/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <div className="font-bold text-xs">{opt.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Format Guide & Excel Download Buttons for Unified Mode */}
              {target === 'unified' && (
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Table2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                        <span>
                          {tr(
                            '1. Unduh Form Excel (.xlsx) yang Mudah Diisi',
                            '1. Download Easy-to-Fill Excel Form (.xlsx)'
                          )}
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr(
                          'Workbook berisi 3 tab: Update_Terpadu (tabel input utama), Referensi_Master (daftar Cost Center & Item), dan Panduan_Input.',
                          'Workbook includes 3 tabs: Update_Terpadu (main input sheet), Referensi_Master (live Cost Centers & Items), and Panduan_Input.'
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadTemplate('blank')}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                        <span>{tr('Unduh Template Kosong (.xlsx)', 'Download Blank Form (.xlsx)')}</span>
                      </button>

                      {hasExistingData && (
                        <button
                          type="button"
                          onClick={() => handleDownloadTemplate('prefilled')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {tr('Unduh Data Live untuk Diedit (.xlsx)', 'Download Live Data to Edit (.xlsx)')}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Compact Visual Column Strip */}
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <table className="w-full text-[11px] text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-800">
                          <th className="px-2.5 py-1.5">Tahun</th>
                          <th className="px-2.5 py-1.5">Bulan</th>
                          <th className="px-2.5 py-1.5">Cost_Center</th>
                          <th className="px-2.5 py-1.5">Kode_Item</th>
                          <th className="px-2.5 py-1.5 text-blue-700 dark:text-blue-300">Nominal_Budget</th>
                          <th className="px-2.5 py-1.5 text-amber-700 dark:text-amber-300">Nominal_Forecast</th>
                          <th className="px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">Nominal_Realisasi</th>
                          <th className="px-2.5 py-1.5">Tanggal_Realisasi</th>
                          <th className="px-2.5 py-1.5">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono text-slate-600 dark:text-slate-300">
                        <tr>
                          <td className="px-2.5 py-1.5">2026</td>
                          <td className="px-2.5 py-1.5">Apr</td>
                          <td className="px-2.5 py-1.5">HR001</td>
                          <td className="px-2.5 py-1.5">HR001SALARY</td>
                          <td className="px-2.5 py-1.5 tabular-nums">150000000</td>
                          <td className="px-2.5 py-1.5 tabular-nums">148000000</td>
                          <td className="px-2.5 py-1.5 tabular-nums">146500000</td>
                          <td className="px-2.5 py-1.5">2026-04-25</td>
                          <td className="px-2.5 py-1.5 font-sans">Payroll Apr 2026</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Drag & Drop / Paste Upload Area */}
              {!isPasting ? (
                <div
                  onDragOver={e => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => !isReadingFile && fileInputRef.current?.click()}
                  className={`p-8 sm:p-10 border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
                    isDragging
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-slate-700 hover:border-red-400 dark:hover:border-red-500 bg-slate-50/50 dark:bg-slate-800/30'
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".xlsx,.xls,.csv,.tsv"
                    className="hidden"
                  />
                  <div className="w-14 h-14 rounded-2xl bg-red-600/10 text-red-600 dark:text-red-400 flex items-center justify-center border border-red-500/20">
                    {isReadingFile ? (
                      <RefreshCw className="w-7 h-7 animate-spin" />
                    ) : (
                      <Upload className="w-7 h-7" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm sm:text-base text-slate-800 dark:text-slate-100">
                      {isReadingFile
                        ? tr('Membaca dokumen Excel...', 'Reading Excel workbook...')
                        : tr(
                            '2. Tarik & Letakkan File Excel (.xlsx / .csv) di sini, atau Klik untuk Memilih',
                            '2. Drag & Drop Excel (.xlsx / .csv) File Here, or Click to Browse'
                          )}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg mx-auto">
                      {tr(
                        'Mendukung sheet gabungan (Update_Terpadu) maupun workbook 3-sheet terpisah (Budget, Forecast, Realisasi).',
                        'Supports both unified sheets (Update_Terpadu) and multi-tab workbooks (Budget, Forecast, Realization).'
                      )}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {tr(
                        'Tempelkan Data Langsung dari Excel (Ctrl+C -> Ctrl+V):',
                        'Paste Rows Directly from Excel (Ctrl+C -> Ctrl+V):'
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsPasting(false)}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      {tr('Beralih ke Upload File', 'Switch to File Upload')}
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={pastedText}
                    onChange={e => setPastedText(e.target.value)}
                    placeholder={`Tahun\tBulan\tCost_Center\tKode_Item\tNominal_Budget\tNominal_Forecast\tNominal_Realisasi\n2026\tApr\tHR001\tHR001SALARY\t150000000\t148000000\t146500000`}
                    className="w-full font-mono text-xs p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPastedText}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold shadow cursor-pointer"
                  >
                    {tr('Proses Data Tempelan', 'Parse Pasted Data')}
                  </button>
                </div>
              )}

              {/* Quick Helper Tools */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {target !== 'unified' && (
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate('blank')}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-slate-500" />
                      <span>{tr('Unduh Template CSV', 'Download CSV Template')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsPasting(!isPasting)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span>
                      {isPasting
                        ? tr('Upload File Excel/CSV', 'Upload Excel/CSV File')
                        : tr('Copy-Paste dari Excel', 'Paste from Excel')}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  <Database className="w-3.5 h-3.5" />
                  <span>{tr('Tersinkron otomatis ke database & Supabase', 'Automatically synced to database & Supabase')}</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: COLUMN MAPPING */}
          {step === 'mapping' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 flex items-start gap-3 text-xs text-blue-900 dark:text-blue-200">
                <AlertCircle className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <div className="font-bold flex flex-wrap items-center gap-2">
                    <span>
                      {tr('Dokumen Terbaca:', 'Document Loaded:')} <span className="underline">{fileName}</span>
                    </span>
                    {sheetSourceInfo && (
                      <span className="font-mono text-[11px] text-blue-700 dark:text-blue-300">
                        · {sheetSourceInfo}
                      </span>
                    )}
                    <span className="font-mono text-[11px]">
                      · {rawRows.length} {tr('baris', 'rows')} · {csvHeaders.length} {tr('kolom', 'columns')}
                    </span>
                  </div>
                  <p className="leading-relaxed text-blue-800 dark:text-blue-300">
                    {target === 'unified'
                      ? tr(
                          'Kolom telah dipetakan otomatis. Pastikan Tahun, Bulan, Cost Center, Kode Item, serta minimal 1 kolom nominal (Budget, Forecast, atau Realisasi) terhubung sebelum lanjut.',
                          'Columns were auto-mapped. Ensure Year, Month, Cost Center, Item Code, and at least 1 nominal column (Budget, Forecast, or Realization) are mapped.'
                        )
                      : tr(
                          'Pastikan seluruh kolom wajib telah terpetakan dengan kolom pada file Anda.',
                          'Verify all required schema fields are mapped to your file columns.'
                        )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {tr('Status Pemetaan:', 'Mapping Status:')}{' '}
                  <span className={isMappingComplete ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-500 font-bold'}>
                    {mappedRequiredCount}/{requiredFields.length} {tr('kolom wajib', 'required fields')}
                    {target === 'unified' && (
                      <>
                        {' · '}
                        {hasUnifiedNominalMapped
                          ? tr('Kolom nominal aktif', 'Nominal column mapped')
                          : tr('Pilih min. 1 nominal (Budget/Forecast/Realisasi)', 'Map min. 1 nominal (Budget/Forecast/Realization)')}
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHeaderMapping(autoMapHeaders(csvHeaders, target))}
                  className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{tr('Reset Auto-Mapping', 'Reset Auto-Mapping')}</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3.5 w-1/3">{tr('Kolom Sistem DABACO', 'DABACO System Field')}</th>
                      <th className="p-3.5 w-1/3">{tr('Kolom pada File Excel/CSV', 'Uploaded File Column')}</th>
                      <th className="p-3.5 w-1/3">{tr('Contoh Data (Baris 1)', 'Sample Value (Row 1)')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {currentSchemaFields.map(field => {
                      const selectedCol = headerMapping[field.key] || '';
                      const isMapped = Boolean(selectedCol);
                      const sampleVal = getHeaderSampleValue(selectedCol);
                      const isNominalKey =
                        field.key === 'budgetAmount' ||
                        field.key === 'forecastAmount' ||
                        field.key === 'realizationAmount';

                      return (
                        <tr key={field.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-slate-100">{field.label}</span>
                              {field.required ? (
                                <span className="text-[10px] font-bold text-red-600 dark:text-red-400">
                                  · {tr('Wajib', 'Required')}
                                </span>
                              ) : isNominalKey ? (
                                <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                  · {tr('Isi min. 1 nominal', 'At least 1')}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">
                                  · {tr('Opsional', 'Optional')}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {field.description}
                            </div>
                          </td>

                          <td className="p-3.5">
                            <select
                              value={selectedCol}
                              onChange={e => {
                                const val = e.target.value;
                                setHeaderMapping(prev => ({ ...prev, [field.key]: val }));
                              }}
                              className={`w-full px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                                isMapped
                                  ? 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                                  : field.required
                                  ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-600'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400'
                              }`}
                            >
                              <option value="">{tr('-- Tidak Dipetakan (Lewati) --', '-- Unmapped (Skip) --')}</option>
                              {csvHeaders.map(header => (
                                <option key={header} value={header}>
                                  {header}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="p-3.5 font-mono text-slate-600 dark:text-slate-400">
                            {isMapped ? (
                              <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]">
                                {sampleVal}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 3: PRE-VALIDATION & WRITE MODE */}
          {step === 'validation' && validationSummary && (
            <div className="space-y-5">
              {/* KPI Metrics Strip */}
              {target === 'unified' ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {tr('Baris Siap Diproses', 'Valid Rows')}
                    </span>
                    <div className="text-xl font-black mt-1 text-slate-900 dark:text-white tabular-nums">
                      {validationSummary.validCount} / {validationSummary.totalRows}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {validationSummary.errorCount > 0
                        ? `${validationSummary.errorCount} error`
                        : tr('0 error validasi', '0 validation errors')}
                      {validationSummary.warningCount > 0
                        ? ` · ${validationSummary.warningCount} ${tr('master baru', 'new master')}`
                        : ''}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50">
                    <span className="text-xs text-blue-700 dark:text-blue-400 font-medium">
                      {tr('Data Budget Plan', 'Budget Plan')} ({validationSummary.budgetCount || 0})
                    </span>
                    <div className="text-base sm:text-lg font-black mt-1 text-blue-900 dark:text-blue-200 font-mono tabular-nums truncate">
                      {formatIDR(validationSummary.totalBudgetAmount || 0)}
                    </div>
                    <div className="text-[11px] text-blue-700/80 dark:text-blue-300/80 mt-0.5">
                      {tr('Total nominal update', 'Total update amount')}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
                    <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                      {tr('Data Forecast', 'Forecast')} ({validationSummary.forecastCount || 0})
                    </span>
                    <div className="text-base sm:text-lg font-black mt-1 text-amber-900 dark:text-amber-200 font-mono tabular-nums truncate">
                      {formatIDR(validationSummary.totalForecastAmount || 0)}
                    </div>
                    <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                      {tr('Total nominal update', 'Total update amount')}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50">
                    <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      {tr('Data Realisasi', 'Realization')} ({validationSummary.realizationCount || 0})
                    </span>
                    <div className="text-base sm:text-lg font-black mt-1 text-emerald-900 dark:text-emerald-200 font-mono tabular-nums truncate">
                      {formatIDR(validationSummary.totalRealizationAmount || 0)}
                    </div>
                    <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
                      {tr('Total nominal update', 'Total update amount')}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {tr('Total Baris', 'Total Rows')}
                    </span>
                    <div className="text-2xl font-black mt-1 text-slate-800 dark:text-slate-100 tabular-nums">
                      {validationSummary.totalRows}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60">
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      {tr('Baris Valid', 'Valid Rows')}
                    </span>
                    <div className="text-2xl font-black mt-1 text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {validationSummary.validCount}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60">
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                      {tr('Master Baru', 'New Masters')}
                    </span>
                    <div className="text-2xl font-black mt-1 text-amber-700 dark:text-amber-400 tabular-nums">
                      {validationSummary.warningCount}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60">
                    <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                      {tr('Error Kritis', 'Errors')}
                    </span>
                    <div className="text-2xl font-black mt-1 text-rose-700 dark:text-rose-400 tabular-nums">
                      {validationSummary.errorCount}
                    </div>
                  </div>
                </div>
              )}

              {/* Filter Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterMode === 'all'
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tr('Semua', 'All')} ({validatedRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('valid')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterMode === 'valid'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {tr('Valid', 'Valid')} ({validationSummary.validCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('issues')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterMode === 'issues'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {tr('Perlu Dicek', 'Issues')} ({validationSummary.errorCount + validationSummary.warningCount})
                  </button>
                </div>

                {validationSummary.errorCount > 0 && (
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={skipInvalidRows}
                      onChange={e => setSkipInvalidRows(e.target.checked)}
                      className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                    />
                    <span>
                      {tr(
                        `Lewati baris error dan proses ${validationSummary.validCount} baris valid`,
                        `Skip error rows and process ${validationSummary.validCount} valid rows`
                      )}
                    </span>
                  </label>
                )}
              </div>

              {/* Preview Table */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800 z-10">
                    {target === 'unified' ? (
                      <tr>
                        <th className="p-2.5 w-12">#</th>
                        <th className="p-2.5">{tr('Periode', 'Period')}</th>
                        <th className="p-2.5">{tr('Cost Center & Item', 'Cost Center & Item')}</th>
                        <th className="p-2.5 text-right">{tr('Budget', 'Budget')}</th>
                        <th className="p-2.5 text-right">{tr('Forecast', 'Forecast')}</th>
                        <th className="p-2.5 text-right">{tr('Realisasi', 'Realization')}</th>
                        <th className="p-2.5">{tr('Status & Catatan', 'Status & Notes')}</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="p-3 w-16">{tr('Baris', 'Row')}</th>
                        <th className="p-3">{tr('Data Ternormalisasi', 'Normalized Data')}</th>
                        <th className="p-3 w-32">{tr('Status', 'Status')}</th>
                        <th className="p-3">{tr('Catatan Validasi', 'Validation Notes')}</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {displayedRows.map(row => {
                      if (target === 'unified') {
                        const d = row.parsedData as UnifiedParsedRow | null;
                        return (
                          <tr
                            key={row.rowIndex}
                            className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                              !row.isValid
                                ? 'bg-rose-50/40 dark:bg-rose-950/15'
                                : row.hasWarnings
                                ? 'bg-amber-50/40 dark:bg-amber-950/10'
                                : ''
                            }`}
                          >
                            <td className="p-2.5 font-mono text-slate-500 tabular-nums">#{row.rowIndex}</td>
                            <td className="p-2.5 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                              {d ? `${d.month} ${d.year}` : '-'}
                            </td>
                            <td className="p-2.5">
                              {d ? (
                                <div>
                                  <span className="font-bold text-slate-900 dark:text-white">{d.costCenter}</span>
                                  <span className="text-slate-400 mx-1">·</span>
                                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                    {d.item}
                                  </span>
                                  {d.realizationDate && d.realizationAmount !== null && (
                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                      {d.realizationDate}
                                      {d.keterangan ? ` · ${d.keterangan}` : ''}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">{tr('Baris tidak valid', 'Invalid row')}</span>
                              )}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-300 whitespace-nowrap">
                              {d && d.budgetAmount !== null ? formatIDR(d.budgetAmount) : <span className="text-slate-400">—</span>}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                              {d && d.forecastAmount !== null ? formatIDR(d.forecastAmount) : <span className="text-slate-400">—</span>}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                              {d && d.realizationAmount !== null ? formatIDR(d.realizationAmount) : <span className="text-slate-400">—</span>}
                            </td>
                            <td className="p-2.5 text-[11px]">
                              {!row.isValid ? (
                                <div className="space-y-0.5 text-rose-600 dark:text-rose-400 font-medium">
                                  {row.errors
                                    .filter(e => e.severity === 'error')
                                    .map((err, i) => (
                                      <div key={i}>• {err.message}</div>
                                    ))}
                                </div>
                              ) : row.hasWarnings ? (
                                <div className="space-y-0.5 text-amber-600 dark:text-amber-400">
                                  {row.errors.map((err, i) => (
                                    <div key={i}>• {err.message}</div>
                                  ))}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{tr('Siap Update', 'Ready')}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr
                          key={row.rowIndex}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                            !row.isValid
                              ? 'bg-rose-50/40 dark:bg-rose-950/10'
                              : row.hasWarnings
                              ? 'bg-amber-50/40 dark:bg-amber-950/10'
                              : ''
                          }`}
                        >
                          <td className="p-3 font-mono text-slate-500 dark:text-slate-400 font-medium">#{row.rowIndex}</td>
                          <td className="p-3">
                            {row.parsedData ? (
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                {target === 'realization' && (
                                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                                    {row.parsedData.tanggal}
                                  </span>
                                )}
                                <span className="font-bold text-slate-700 dark:text-slate-300">
                                  {row.parsedData.year} {row.parsedData.month}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {row.parsedData.costCenter}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-700 dark:text-slate-300 font-mono">{row.parsedData.item}</span>
                                <span className="text-slate-400">·</span>
                                <span className="font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {formatIDR(row.parsedData.amount)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">{tr('Data gagal dinormalisasi', 'Invalid row')}</span>
                            )}
                          </td>
                          <td className="p-3">
                            {!row.isValid ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Error</span>
                              </span>
                            ) : row.hasWarnings ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>{tr('Peringatan', 'Warning')}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Valid</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-[11px]">
                            {row.errors.length > 0 ? (
                              <ul className="space-y-0.5">
                                {row.errors.map((err, i) => (
                                  <li
                                    key={i}
                                    className={
                                      err.severity === 'error'
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }
                                  >
                                    • {err.message}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {tr('Sesuai skema internal', 'Matches internal schema')}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Write Mode Selector (Replace Total vs Replace Table vs Smart Sync vs Append) */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                <div>
                  <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                    {tr('Metode Penyimpanan ke Database:', 'Database Write Method:')}
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr(
                      'Pilih "Replace Total Dataset" jika ingin menghapus seluruh data sebelumnya agar tidak ikut terhitung bersama unggahan baru.',
                      'Choose "Replace Full Dataset" to clear all previous data so old records are excluded from calculations.'
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      id: 'replace_all' as ImportWriteMode,
                      title: tr('Replace Total Dataset (Ganti Semua Data Lama)', 'Replace Full Dataset (Clear All Old Data)'),
                      tag: tr('Bersih · Anti Gabung', 'Clean Replace'),
                      tagClass: 'text-rose-600 dark:text-rose-400',
                      desc: tr(
                        'Menghapus seluruh Budget, Forecast & Realisasi sebelumnya (lokal & cloud), lalu menggantinya hanya dengan file unggahan baru ini agar data lama tidak ikut perhitungan.',
                        'Clears all previous Budget, Forecast & Realization data (local & cloud) and replaces them exclusively with this upload.'
                      ),
                      activeClass: 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500/50'
                    },
                    {
                      id: 'overwrite' as ImportWriteMode,
                      title: tr('Replace Tabel Terisi (Ganti Tabel yang Diunggah)', 'Replace Populated Tables Only'),
                      tag: tr('Per-Tabel', 'Per-Table'),
                      tagClass: 'text-amber-600 dark:text-amber-400',
                      desc: tr(
                        'Mengganti total hanya pada tabel yang memiliki data di file ini (misal Budget saja), tanpa menghapus tabel lain yang kolomnya dikosongkan.',
                        'Replaces existing records only for tables populated in this uploaded file, leaving untouched tables intact.'
                      ),
                      activeClass: 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/50'
                    },
                    {
                      id: 'upsert' as ImportWriteMode,
                      title: tr('Update & Tambah (Smart Sync)', 'Update & Insert (Smart Sync)'),
                      tag: tr('Gabung Cerdas', 'Merge Keys'),
                      tagClass: 'text-emerald-600 dark:text-emerald-400',
                      desc: tr(
                        'Memperbarui nominal baris yang Periode + Cost Center + Item-nya cocok dan menambah baris baru tanpa menghapus data lama.',
                        'Updates matching Year + Month + Cost Center + Item rows and inserts new rows while keeping existing records.'
                      ),
                      activeClass: 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/50'
                    },
                    {
                      id: 'append' as ImportWriteMode,
                      title: tr('Tambahkan Baru (Append)', 'Append New Only'),
                      tag: '',
                      tagClass: '',
                      desc: tr(
                        'Menambahkan semua baris valid sebagai entri baru di atas data sebelumnya tanpa menimpa baris lama.',
                        'Appends all valid rows as new records alongside existing records.'
                      ),
                      activeClass: 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500/50'
                    }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setImportMode(m.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                        importMode === m.id
                          ? m.activeClass
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                          importMode === m.id
                            ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {importMode === m.id && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white dark:bg-slate-900" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1">
                          <span>{m.title}</span>
                          {m.tag && (
                            <span className={`text-[10px] font-semibold ${m.tagClass}`}>
                              · {m.tag}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{m.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>

                {(importMode === 'replace_all' || importMode === 'overwrite') && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      importMode === 'replace_all'
                        ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
                        : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      {importMode === 'replace_all' ? (
                        <span>
                          <strong>{tr('Mode Replace Total Aktif:', 'Full Replace Mode Active:')}</strong>{' '}
                          {tr(
                            `Seluruh data sebelumnya (${budget.length} Budget, ${forecast.length} Forecast, ${realization.length} Realisasi) akan dihapus total dan TIDAK akan ikut dalam perhitungan Dashboard maupun Laporan.`,
                            `All existing records (${budget.length} Budget, ${forecast.length} Forecast, ${realization.length} Realization) will be completely deleted and excluded from all Dashboard & Report calculations.`
                          )}
                        </span>
                      ) : (
                        <span>
                          <strong>{tr('Mode Replace Tabel Terisi Aktif:', 'Table Overwrite Mode Active:')}</strong>{' '}
                          {tr(
                            'Data sebelumnya pada tabel yang terisi dalam unggahan ini akan digantikan penuh oleh data baru agar tidak terhitung ganda.',
                            'Existing records in the tables populated by this upload will be completely replaced so old rows are not double-counted.'
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: COMPLETED */}
          {step === 'completed' && (
            <div className="py-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center border-4 border-emerald-500/20">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xl font-bold text-slate-900 dark:text-white">
                  {importMode === 'replace_all'
                    ? tr('Replace Total Database Berhasil!', 'Full Database Replace Completed!')
                    : importMode === 'overwrite'
                    ? tr('Replace Data Tabel Berhasil!', 'Table Data Replace Completed!')
                    : tr('Update Dokumen Excel Berhasil Disimpan!', 'Excel Document Update Saved!')}
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                  {importMode === 'replace_all'
                    ? tr(
                        `Data sebelumnya telah dibersihkan dan digantikan total oleh ${importedResult.totalRows} baris unggahan baru ini (data lama tidak ikut perhitungan).`,
                        `Previous records were cleared and replaced exclusively by ${importedResult.totalRows} new rows (old data excluded from calculations).`
                      )
                    : importMode === 'overwrite'
                    ? tr(
                        `Tabel target berhasil direplace dengan ${importedResult.totalRows} baris baru ini.`,
                        `Target tables were cleanly replaced with ${importedResult.totalRows} new rows.`
                      )
                    : tr(
                        `Sebanyak ${importedResult.totalRows} baris berhasil divalidasi dan diterapkan ke database.`,
                        `${importedResult.totalRows} spreadsheet rows were validated and applied to the database.`
                      )}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
                {importedResult.budget > 0 && (
                  <div className="px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 tabular-nums">
                    Budget: {importedResult.budget} {tr('record', 'records')}
                  </div>
                )}
                {importedResult.forecast > 0 && (
                  <div className="px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 tabular-nums">
                    Forecast: {importedResult.forecast} {tr('record', 'records')}
                  </div>
                )}
                {importedResult.realization > 0 && (
                  <div className="px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {tr('Realisasi', 'Realization')}: {importedResult.realization} {tr('record', 'records')}
                  </div>
                )}
              </div>

              <div className="pt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs shadow-md cursor-pointer hover:opacity-90"
                >
                  {tr('Selesai & Lihat Data', 'Done & View Data')}
                </button>
                <button
                  type="button"
                  onClick={resetState}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {tr('Unggah Dokumen Lain', 'Upload Another File')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        {step !== 'completed' && (
          <div
            className={`px-6 py-4 border-t flex items-center justify-between gap-3 ${
              darkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div>
              {step === 'mapping' && (
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{tr('Ganti File', 'Change File')}</span>
                </button>
              )}

              {step === 'validation' && (
                <button
                  type="button"
                  onClick={() => setStep('mapping')}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{tr('Ubah Pemetaan Kolom', 'Edit Mapping')}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {tr('Batal', 'Cancel')}
              </button>

              {step === 'mapping' && (
                <button
                  type="button"
                  disabled={!isMappingComplete}
                  onClick={handleProceedToValidation}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition shadow-md cursor-pointer ${
                    isMappingComplete
                      ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span>{tr('Lanjut ke Pra-Validasi', 'Continue to Validation')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {step === 'validation' && validationSummary && (
                <button
                  type="button"
                  disabled={
                    isProcessing ||
                    (skipInvalidRows ? validationSummary.validCount === 0 : validationSummary.errorCount > 0)
                  }
                  onClick={handleExecuteBatchImport}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-xs shadow-lg shadow-red-600/25 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{tr('Menyimpan ke Database...', 'Saving to Database...')}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        {importMode === 'replace_all'
                          ? tr('Replace Total Database', 'Replace Full Database')
                          : importMode === 'overwrite'
                          ? tr('Replace Tabel & Simpan', 'Replace Tables & Save')
                          : importMode === 'upsert'
                          ? tr('Update & Sinkronkan', 'Update & Sync')
                          : tr('Tambahkan ke Database', 'Append to Database')}{' '}
                        ({skipInvalidRows ? validationSummary.validCount : validationSummary.totalRows}{' '}
                        {tr('Baris', 'Rows')})
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <SystemAlertModal
        isOpen={systemAlert.isOpen}
        onClose={() => setSystemAlert(prev => ({ ...prev, isOpen: false }))}
        title={systemAlert.title}
        message={systemAlert.message}
        type={systemAlert.type || 'warning'}
        detail={systemAlert.detail}
        darkMode={darkMode}
      />
    </div>
  );
};
