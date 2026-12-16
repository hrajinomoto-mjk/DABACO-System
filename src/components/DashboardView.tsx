import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet,
  TrendingUp,
  ReceiptText,
  Building,
  BarChart3,
  AlertTriangle,
  FileDown,
  Mail,
  RefreshCw,
  Eye,
  CheckCircle2,
  X,
  FileSpreadsheet,
  TrendingDown,
  ShieldAlert,
  Upload,
  Award,
  Sparkles,
  ShieldCheck,
  FileText,
  Check,
  Layers,
  Clock,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip
} from 'recharts';
import {
  BudgetRecord,
  ForecastRecord,
  RealizationRecord,
  MasterItem,
  MasterCostCenter,
  ItemSummary,
  MonthlyComparison
} from '../types';
import { formatIDR, exportCSV, generateExecutivePDF } from '../utils/pdfGenerator';
import { FY_MONTH_NAMES, FY_MONTH_DETAILS, getRecordFY } from '../mockData';
import { AjinomotoLogo } from './AjinomotoLogo';
import { DownloadConfirmModal } from './DownloadConfirmModal';
import { useLanguage } from '../contexts/LanguageContext';
import { motion } from 'motion/react';
import {
  formatCostCenterLabel,
  getActiveCostCentersForFilter,
  matchesCostCenterSelection,
  normalizeCostCenterKey
} from '../utils/categoryDetector';

const formatCompactIDR = (val: number) => {
  if (Math.abs(val) >= 1000000000) {
    return `Rp ${(val / 1000000000).toFixed(1)} M`;
  }
  if (Math.abs(val) >= 1000000) {
    return `Rp ${(val / 1000000).toFixed(0)} Jt`;
  }
  if (Math.abs(val) >= 1000) {
    return `Rp ${(val / 1000).toFixed(0)} Rb`;
  }
  return `Rp ${val}`;
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  darkMode?: boolean;
  tr: (idText: string, enText: string) => string;
}

const CustomTrendTooltip: React.FC<CustomTooltipProps> = ({ active, payload, darkMode, tr }) => {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0]?.payload;
  if (!data) return null;

  const isOver = data.actualSpending > data.forecastedBudget;
  const varianceAmt = Math.abs(data.variance);

  return (
    <div
      className={`p-3.5 rounded-2xl shadow-xl border backdrop-blur-md transition-all ${
        darkMode
          ? 'bg-slate-900/95 border-slate-700 text-slate-100 shadow-black/60'
          : 'bg-white/98 border-slate-300 text-slate-900 shadow-slate-400/30'
      }`}
      style={{ minWidth: 260 }}
    >
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
          <span>{data.fullName || `${tr('Bulan', 'Month')} ${data.month}`}</span>
        </div>
        <span
          className={`text-[10.5px] font-bold ${
            data.actualSpending === 0
              ? 'text-slate-500 dark:text-slate-400'
              : isOver
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {data.actualSpending === 0
            ? tr('Belum Ada Pengeluaran', 'No Spending Yet')
            : isOver
            ? `${tr('Melebihi', 'Over')} (+${formatIDR(varianceAmt)})`
            : `${tr('Hemat', 'Saved')} (-${formatIDR(varianceAmt)})`}
        </span>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {tr('Pengeluaran Aktual', 'Actual Spending')}
          </span>
          <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
            {formatIDR(data.actualSpending)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            {tr('Proyeksi Anggaran', 'Forecast')}
          </span>
          <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
            {formatIDR(data.forecastedBudget)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            {tr('Rencana Anggaran', 'Budget Plan')}
          </span>
          <span className="font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400">
            {formatIDR(data.plannedBudget)}
          </span>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px]">
          <span className="text-slate-500 dark:text-slate-400 font-medium">{tr('Tingkat Pemakaian', 'Usage Rate')}</span>
          <span
            className={`font-mono tabular-nums font-bold ${
              data.absorptionRate > 100
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {data.absorptionRate.toFixed(1)}% {tr('dari proyeksi', 'of forecast')}
          </span>
        </div>
      </div>
    </div>
  );
};

interface DashboardViewProps {
  budget: BudgetRecord[];
  forecast: ForecastRecord[];
  realization: RealizationRecord[];
  costCenters: MasterCostCenter[];
  masterItems: MasterItem[];
  onManualRefresh: () => void;
  onOpenSendEmailModal: () => void;
  onOpenBulkUpload?: () => void;
  onGoToExecutiveReport?: () => void;
  darkMode: boolean;
  isAltPressed?: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  budget,
  forecast,
  realization,
  costCenters,
  masterItems,
  onManualRefresh,
  onOpenSendEmailModal,
  onOpenBulkUpload,
  onGoToExecutiveReport,
  darkMode,
  isAltPressed = false
}) => {
  const { tr } = useLanguage();
  const [selectedCostCenter, setSelectedCostCenter] = useState<string>('ALL');
  const [selectedFY, setSelectedFY] = useState<string>('2026');
  const [remarksModalData, setRemarksModalData] = useState<{ title: string; remarks: string[] } | null>(null);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [isPdfDark, setIsPdfDark] = useState<boolean>(false);
  const [trendRange, setTrendRange] = useState<'6M' | '12M'>('6M');
  const [confirmDownloadState, setConfirmDownloadState] = useState<{
    isOpen: boolean;
    type: 'pdf' | 'csv';
    fileName: string;
    description: string;
    count?: number;
  } | null>(null);

  // Pos Item Anggaran Table Pagination & Filter States
  const [tableCurrentPage, setTableCurrentPage] = useState<number>(1);
  const [tablePageSize, setTablePageSize] = useState<number>(10);
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');
  const [tableStatusFilter, setTableStatusFilter] = useState<'ALL' | 'OVER' | 'WARNING' | 'SAFE'>('ALL');
  const [tableSortColumn, setTableSortColumn] = useState<keyof ItemSummary>('realization');
  const [tableSortDirection, setTableSortDirection] = useState<'asc' | 'desc'>('desc');
  const [jumpPageInput, setJumpPageInput] = useState<string>('');

  // Listen to global open PDF event triggered by Ctrl+P
  useEffect(() => {
    const handleOpenPdf = () => setShowPdfModal(true);
    window.addEventListener('dabaco-open-pdf-modal', handleOpenPdf);
    return () => window.removeEventListener('dabaco-open-pdf-modal', handleOpenPdf);
  }, []);

  // Item code (normalized) to display name mapping
  const itemNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    masterItems.forEach(mi => {
      const key = normalizeCostCenterKey(mi.code);
      if (key && !map[key]) {
        map[key] = mi.name;
      }
    });
    return map;
  }, [masterItems]);

  // Available Fiscal Years derived directly from active database records
  const availableFYs = useMemo(() => {
    const years = new Set<number>();
    budget.forEach(b => years.add(getRecordFY(b.year, b.month)));
    forecast.forEach(f => years.add(getRecordFY(f.year, f.month)));
    realization.forEach(r => years.add(getRecordFY(r.year, r.month)));
    if (years.size === 0) years.add(2026);
    return Array.from(years).sort((a, b) => a - b);
  }, [budget, forecast, realization]);

  // Keep selectedFY aligned with available database FYs
  useEffect(() => {
    if (availableFYs.length > 0 && !availableFYs.includes(Number(selectedFY))) {
      setSelectedFY(String(availableFYs[availableFYs.length - 1]));
    }
  }, [availableFYs, selectedFY]);

  // Active Cost Centers synchronized strictly with loaded database records
  const activeCostCenters = useMemo(
    () => getActiveCostCentersForFilter(budget, forecast, realization, costCenters),
    [budget, forecast, realization, costCenters]
  );

  // Reset selected Cost Center if it no longer exists in the active database
  useEffect(() => {
    if (
      selectedCostCenter !== 'ALL' &&
      !activeCostCenters.some(
        cc =>
          cc.code === selectedCostCenter ||
          cc.matchKeys.includes(normalizeCostCenterKey(selectedCostCenter))
      )
    ) {
      setSelectedCostCenter('ALL');
    }
  }, [activeCostCenters, selectedCostCenter]);

  // Filtered Datasets based on Cost Center and strict Fiscal Year (Apr - Mar)
  const filteredBudget = useMemo(() => {
    return budget.filter(r => {
      const matchCC = matchesCostCenterSelection(r.costCenter, selectedCostCenter, activeCostCenters);
      const matchFY = !selectedFY || String(getRecordFY(r.year, r.month)) === selectedFY;
      return matchCC && matchFY;
    });
  }, [budget, selectedCostCenter, selectedFY, activeCostCenters]);

  const filteredForecast = useMemo(() => {
    return forecast.filter(r => {
      const matchCC = matchesCostCenterSelection(r.costCenter, selectedCostCenter, activeCostCenters);
      const matchFY = !selectedFY || String(getRecordFY(r.year, r.month)) === selectedFY;
      return matchCC && matchFY;
    });
  }, [forecast, selectedCostCenter, selectedFY, activeCostCenters]);

  const filteredRealization = useMemo(() => {
    return realization.filter(r => {
      const matchCC = matchesCostCenterSelection(r.costCenter, selectedCostCenter, activeCostCenters);
      const matchFY = !selectedFY || String(getRecordFY(r.year, r.month)) === selectedFY;
      return matchCC && matchFY;
    });
  }, [realization, selectedCostCenter, selectedFY, activeCostCenters]);

  // KPIs
  const totalBudget = useMemo(() => filteredBudget.reduce((s, r) => s + (r.amount || 0), 0), [filteredBudget]);
  const totalForecast = useMemo(() => filteredForecast.reduce((s, r) => s + (r.amount || 0), 0), [filteredForecast]);
  const totalActual = useMemo(() => filteredRealization.reduce((s, r) => s + (r.amount || 0), 0), [filteredRealization]);

  const forecastBalance = totalForecast - totalActual;
  const usagePct = totalForecast > 0 ? (totalActual / totalForecast) * 100 : 0;
  const forecastRatioToBudget = totalBudget > 0 ? (totalForecast / totalBudget) * 100 : 0;
  const actualRatioToBudget = totalBudget > 0 ? (totalActual / totalBudget) * 100 : 0;

  // Monthly Comparison ordered by Fiscal Year Timeline (April to March)
  const monthlyComparison: MonthlyComparison[] = useMemo(() => {
    return FY_MONTH_NAMES.map(m => {
      const bAmt = filteredBudget.filter(r => r.month.toLowerCase().startsWith(m.toLowerCase())).reduce((s, r) => s + r.amount, 0);
      const fAmt = filteredForecast.filter(r => r.month.toLowerCase().startsWith(m.toLowerCase())).reduce((s, r) => s + r.amount, 0);
      const aAmt = filteredRealization.filter(r => r.month.toLowerCase().startsWith(m.toLowerCase())).reduce((s, r) => s + r.amount, 0);
      const detail = FY_MONTH_DETAILS.find(d => d.code === m);
      return {
        month: m,
        monthLabel: detail?.shortName || m,
        fullName: detail?.fullName || m,
        budget: bAmt,
        forecast: fAmt,
        realization: aAmt,
        variance: aAmt - fAmt
      };
    });
  }, [filteredBudget, filteredForecast, filteredRealization]);

  // 6-Month Budget Realization Trends (Actual Spending vs Forecasted Budget)
  const sixMonthsTrendData = useMemo(() => {
    let latestIdx = -1;
    for (let i = monthlyComparison.length - 1; i >= 0; i--) {
      if (monthlyComparison[i].realization > 0 || monthlyComparison[i].forecast > 0) {
        latestIdx = i;
        break;
      }
    }
    if (latestIdx < 5) latestIdx = 5;
    const startIdx = Math.max(0, latestIdx - 5);
    const slice = monthlyComparison.slice(startIdx, startIdx + 6);

    return slice.map(item => {
      const variance = item.realization - item.forecast;
      const absorptionRate = item.forecast > 0 ? (item.realization / item.forecast) * 100 : 0;
      return {
        month: item.month,
        monthLabel: item.monthLabel || item.month,
        fullName: item.fullName || item.month,
        actualSpending: item.realization,
        forecastedBudget: item.forecast,
        plannedBudget: item.budget,
        variance,
        absorptionRate
      };
    });
  }, [monthlyComparison]);

  const fullYearTrendData = useMemo(() => {
    return monthlyComparison.map(item => {
      const variance = item.realization - item.forecast;
      const absorptionRate = item.forecast > 0 ? (item.realization / item.forecast) * 100 : 0;
      return {
        month: item.month,
        monthLabel: item.monthLabel || item.month,
        fullName: item.fullName || item.month,
        actualSpending: item.realization,
        forecastedBudget: item.forecast,
        plannedBudget: item.budget,
        variance,
        absorptionRate
      };
    });
  }, [monthlyComparison]);

  const activeTrendData = trendRange === '6M' ? sixMonthsTrendData : fullYearTrendData;

  const trendStats = useMemo(() => {
    const tActual = activeTrendData.reduce((acc, d) => acc + d.actualSpending, 0);
    const tForecast = activeTrendData.reduce((acc, d) => acc + d.forecastedBudget, 0);
    const tBudget = activeTrendData.reduce((acc, d) => acc + d.plannedBudget, 0);
    const netVariance = tActual - tForecast;
    const avgAbsorption = tForecast > 0 ? (tActual / tForecast) * 100 : 0;

    return {
      totalActual: tActual,
      totalForecast: tForecast,
      totalBudget: tBudget,
      netVariance,
      avgAbsorption,
      periodLabel: `${activeTrendData[0]?.month || ''} – ${activeTrendData[activeTrendData.length - 1]?.month || ''}`
    };
  }, [activeTrendData]);

  // Cost Center breakdown (grouped canonically with clean labels)
  const costCenterBreakdown = useMemo(() => {
    const resolveCanonical = (rawCC: string) => {
      const key = normalizeCostCenterKey(rawCC);
      const matched = activeCostCenters.find(
        opt => normalizeCostCenterKey(opt.code) === key || opt.matchKeys.includes(key)
      );
      return matched
        ? { code: matched.code, label: matched.label, matchKeys: matched.matchKeys }
        : { code: rawCC, label: formatCostCenterLabel(rawCC), matchKeys: [key] };
    };

    const grouped: Record<string, { code: string; label: string; matchKeys: string[]; amount: number }> = {};
    filteredRealization.forEach(r => {
      const canonical = resolveCanonical(r.costCenter);
      if (!grouped[canonical.code]) {
        grouped[canonical.code] = { ...canonical, amount: 0 };
      }
      grouped[canonical.code].amount += r.amount;
    });

    let topCC = '-';
    let topCCCode = '';
    let topCCMatchKeys: string[] = [];
    let maxVal = 0;
    Object.values(grouped).forEach(entry => {
      if (entry.amount > maxVal) {
        maxVal = entry.amount;
        topCCCode = entry.code;
        topCCMatchKeys = entry.matchKeys;
        topCC = entry.label;
      }
    });

    const entries = Object.values(grouped)
      .map(entry => ({
        code: entry.code,
        name: entry.label,
        amount: entry.amount
      }))
      .sort((a, b) => b.amount - a.amount);

    const topCCBudget = filteredBudget
      .filter(b => topCCMatchKeys.includes(normalizeCostCenterKey(b.costCenter)))
      .reduce((sum, b) => sum + (b.amount || 0), 0);

    const topCCMonthly = FY_MONTH_NAMES.map(m => {
      const amt = filteredRealization
        .filter(
          r =>
            topCCMatchKeys.includes(normalizeCostCenterKey(r.costCenter)) &&
            r.month.toLowerCase().startsWith(m.toLowerCase())
        )
        .reduce((sum, r) => sum + (r.amount || 0), 0);
      const detail = FY_MONTH_DETAILS.find(d => d.code === m);
      return {
        month: m,
        fullName: detail?.fullName || m,
        isNextYear: detail?.isNextYear || false,
        amount: amt
      };
    });

    const maxMonthlyAmt = Math.max(...topCCMonthly.map(item => item.amount), 1);

    return {
      entries,
      topCC,
      topCCCode,
      topCCAmount: maxVal,
      topCCBudget,
      topCCMonthly,
      maxMonthlyAmt
    };
  }, [filteredRealization, filteredBudget, activeCostCenters]);

  // Departmental Efficiency Ranking
  const departmentalEfficiency = useMemo(() => {
    const targetBudget = budget.filter(r => {
      return !selectedFY || String(getRecordFY(r.year, r.month)) === selectedFY;
    });

    const targetRealization = realization.filter(r => {
      return !selectedFY || String(getRecordFY(r.year, r.month)) === selectedFY;
    });

    const list = activeCostCenters
      .map(cc => {
        const bAmt = targetBudget
          .filter(r => cc.matchKeys.includes(normalizeCostCenterKey(r.costCenter)))
          .reduce((s, r) => s + (r.amount || 0), 0);
        const rAmt = targetRealization
          .filter(r => cc.matchKeys.includes(normalizeCostCenterKey(r.costCenter)))
          .reduce((s, r) => s + (r.amount || 0), 0);
        const savings = bAmt - rAmt;
        const utilizationPct = bAmt > 0 ? (rAmt / bAmt) * 100 : (rAmt === 0 ? 0 : 999);
        const savingsPct = bAmt > 0 ? ((bAmt - rAmt) / bAmt) * 100 : 0;

        return {
          code: cc.code,
          name: cc.label,
          department: cc.department || '',
          budget: bAmt,
          realization: rAmt,
          savings,
          utilizationPct,
          savingsPct
        };
      })
      .filter(item => item.budget > 0)
      .sort((a, b) => {
        const aWithin = a.realization <= a.budget;
        const bWithin = b.realization <= b.budget;
        if (aWithin && !bWithin) return -1;
        if (!aWithin && bWithin) return 1;
        if (Math.abs(a.utilizationPct - b.utilizationPct) > 0.01) {
          return a.utilizationPct - b.utilizationPct;
        }
        return b.savings - a.savings;
      });

    const top3 = list.slice(0, 3);
    const totalSavingsTop3 = top3.reduce((sum, item) => sum + Math.max(0, item.savings), 0);

    return {
      ranking: list,
      top3,
      totalSavingsTop3
    };
  }, [budget, realization, activeCostCenters, selectedFY]);

  // Item Summaries (case-insensitive grouping with resolved display names)
  const itemSummaries: ItemSummary[] = useMemo(() => {
    const iMap: Record<string, { rawLabel: string; budget: number; forecast: number; realization: number }> = {};

    const ensureBucket = (rawItem: string) => {
      const key = normalizeCostCenterKey(rawItem) || 'UMUM';
      if (!iMap[key]) {
        iMap[key] = { rawLabel: (rawItem || '').trim() || 'Umum', budget: 0, forecast: 0, realization: 0 };
      }
      return key;
    };

    filteredBudget.forEach(r => {
      const key = ensureBucket(r.item);
      iMap[key].budget += r.amount;
    });

    filteredForecast.forEach(r => {
      const key = ensureBucket(r.item);
      iMap[key].forecast += r.amount;
    });

    filteredRealization.forEach(r => {
      const key = ensureBucket(r.item);
      iMap[key].realization += r.amount;
    });

    return Object.entries(iMap)
      .map(([key, vals]) => {
        const diffBF = vals.budget - vals.forecast;
        const diffFA = vals.forecast - vals.realization;
        const usage = vals.forecast > 0 ? (vals.realization / vals.forecast) * 100 : 0;
        return {
          item: itemNameMap[key] || vals.rawLabel,
          budget: vals.budget,
          forecast: vals.forecast,
          realization: vals.realization,
          diffBF,
          diffFA,
          usage
        };
      })
      .sort((a, b) => b.realization - a.realization);
  }, [filteredBudget, filteredForecast, filteredRealization, itemNameMap]);

  const overBudgetItems = itemSummaries.filter(i => i.usage > 100);
  const warningItems = itemSummaries.filter(i => i.usage > 85 && i.usage <= 100);
  const safeItems = itemSummaries.filter(i => i.usage <= 85);

  useEffect(() => {
    setTableCurrentPage(1);
  }, [selectedCostCenter, selectedFY, tableSearchQuery, tableStatusFilter, tablePageSize]);

  const handleTableSort = (column: keyof ItemSummary) => {
    if (tableSortColumn === column) {
      setTableSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setTableSortColumn(column);
      setTableSortDirection('desc');
    }
    setTableCurrentPage(1);
  };

  const filteredAndSortedItems = useMemo(() => {
    let list = [...itemSummaries];

    if (tableSearchQuery.trim()) {
      const q = tableSearchQuery.toLowerCase().trim();
      list = list.filter(item => item.item.toLowerCase().includes(q));
    }

    if (tableStatusFilter === 'OVER') {
      list = list.filter(item => item.usage > 100);
    } else if (tableStatusFilter === 'WARNING') {
      list = list.filter(item => item.usage > 85 && item.usage <= 100);
    } else if (tableStatusFilter === 'SAFE') {
      list = list.filter(item => item.usage <= 85);
    }

    list.sort((a, b) => {
      const aVal = a[tableSortColumn];
      const bVal = b[tableSortColumn];
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return tableSortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      const numA = typeof aVal === 'number' ? aVal : 0;
      const numB = typeof bVal === 'number' ? bVal : 0;
      return tableSortDirection === 'asc' ? numA - numB : numB - numA;
    });

    return list;
  }, [itemSummaries, tableSearchQuery, tableStatusFilter, tableSortColumn, tableSortDirection]);

  const totalTableItems = filteredAndSortedItems.length;
  const totalPages = tablePageSize === -1 ? 1 : Math.max(1, Math.ceil(totalTableItems / tablePageSize));
  const currentSafePage = Math.min(Math.max(1, tableCurrentPage), totalPages);

  const paginatedTableItems = useMemo(() => {
    if (tablePageSize === -1) return filteredAndSortedItems;
    const startIndex = (currentSafePage - 1) * tablePageSize;
    return filteredAndSortedItems.slice(startIndex, startIndex + tablePageSize);
  }, [filteredAndSortedItems, currentSafePage, tablePageSize]);

  const startRowIndex = totalTableItems === 0 ? 0 : tablePageSize === -1 ? 1 : (currentSafePage - 1) * tablePageSize + 1;
  const endRowIndex = tablePageSize === -1 ? totalTableItems : Math.min(currentSafePage * tablePageSize, totalTableItems);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentSafePage > 3) pages.push('...');
      const start = Math.max(2, currentSafePage - 1);
      const end = Math.min(totalPages - 1, currentSafePage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentSafePage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const pageNum = parseInt(jumpPageInput, 10);
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      setTableCurrentPage(pageNum);
      setJumpPageInput('');
    }
  };

  const handleExportPDF = () => {
    const filterLabel =
      selectedCostCenter === 'ALL'
        ? 'All Cost Center'
        : activeCostCenters.find(cc => cc.code === selectedCostCenter)?.label || formatCostCenterLabel(selectedCostCenter);

    const categoriesPayload =
      selectedCostCenter === 'ALL'
        ? activeCostCenters
            .map(cc => {
              const bAmt = filteredBudget
                .filter(r => cc.matchKeys.includes(normalizeCostCenterKey(r.costCenter)))
                .reduce((s, r) => s + (r.amount || 0), 0);
              const fAmt = filteredForecast
                .filter(r => cc.matchKeys.includes(normalizeCostCenterKey(r.costCenter)))
                .reduce((s, r) => s + (r.amount || 0), 0);
              const rAmt = filteredRealization
                .filter(r => cc.matchKeys.includes(normalizeCostCenterKey(r.costCenter)))
                .reduce((s, r) => s + (r.amount || 0), 0);
              return {
                category: cc.label,
                budget: bAmt,
                forecast: fAmt,
                realization: rAmt,
                diffFB: bAmt - fAmt,
                diffFR: fAmt - rAmt,
                usage: fAmt > 0 ? (rAmt / fAmt) * 100 : 0,
                remarks: []
              };
            })
            .filter(c => c.budget > 0 || c.forecast > 0 || c.realization > 0)
            .sort((a, b) => b.realization - a.realization || b.forecast - a.forecast)
        : [];

    generateExecutivePDF({
      periodLabel: `FY ${selectedFY}`,
      filterLabel,
      totalBudget,
      totalForecast,
      totalActual,
      categories: categoriesPayload,
      items: itemSummaries,
      monthlyData: monthlyComparison.map(m => ({
        month: m.month,
        budget: m.budget,
        forecast: m.forecast,
        actual: m.realization
      })),
      darkTheme: isPdfDark
    });
  };

  const requestExportPDF = () => {
    const filterLabel =
      selectedCostCenter === 'ALL'
        ? tr('Semua Bagian Pabrik', 'All Factory Departments')
        : activeCostCenters.find(cc => cc.code === selectedCostCenter)?.label || formatCostCenterLabel(selectedCostCenter);

    setConfirmDownloadState({
      isOpen: true,
      type: 'pdf',
      fileName: `Laporan_Anggaran_DABACO_FY${selectedFY}_${selectedCostCenter}.pdf`,
      description: tr(
        `Laporan Ringkasan Anggaran PT Ajinomoto Indonesia untuk Tahun Fiskal ${selectedFY} (${filterLabel}).`,
        `PT Ajinomoto Indonesia Budget Summary Report for Fiscal Year ${selectedFY} (${filterLabel}).`
      ),
      count: itemSummaries.length
    });
  };

  const requestExportCSV = () => {
    setConfirmDownloadState({
      isOpen: true,
      type: 'csv',
      fileName: `dabaco_data_export_${new Date().toISOString().slice(0, 10)}.csv`,
      description: tr(
        'Ekspor seluruh data anggaran (Rencana, Proyeksi, dan Pengeluaran) ke dalam format file CSV.',
        'Export all budget records (Budget Plan, Forecast, and Actual Spending) to a CSV spreadsheet file.'
      ),
      count: budget.length + forecast.length + realization.length
    });
  };

  const getItemRemarks = (itemNameOrCode: string) => {
    const targetKey = normalizeCostCenterKey(itemNameOrCode);
    const matchingRealizations = filteredRealization.filter(r => {
      const itemKey = normalizeCostCenterKey(r.item);
      const displayName = itemNameMap[itemKey] || r.item;
      return normalizeCostCenterKey(displayName) === targetKey || itemKey === targetKey;
    });
    return matchingRealizations.map(r => `${r.tanggal} (${formatIDR(r.amount)}): ${r.keterangan}`);
  };

  // Radial gauge arc math
  const gaugeRadius = 46;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const clampedGaugePct = Math.min(Math.max(usagePct, 0), 100);
  const gaugeStrokeDashoffset = gaugeCircumference - (clampedGaugePct / 100) * gaugeCircumference;
  const gaugeStrokeColor = usagePct > 100 ? '#e11d48' : usagePct > 85 ? '#d97706' : '#10b981';

  return (
    <>
    <div data-i18n-native="true" className="space-y-5 pb-12">
      {/* 1. ARCHITECTURAL COMMAND & FILTER RIBBON */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className={`p-3.5 sm:px-5 sm:py-3.5 rounded-2xl border dabaco-surface flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 ${
          darkMode ? 'shadow-sm' : 'shadow-2xs'
        }`}
      >
        {/* Left: Scope Filters & Period Info */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="dashboardCostCenterFilter" className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              {tr('Bagian', 'Department')}
            </label>
            <select
              id="dashboardCostCenterFilter"
              value={selectedCostCenter}
              onChange={(e) => setSelectedCostCenter(e.target.value)}
              className={`max-w-[230px] truncate px-3 py-1.5 text-xs rounded-xl border font-semibold outline-none transition-colors cursor-pointer dabaco-input-focus ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <option value="ALL">{tr('Semua Bagian (Gabungan)', 'All Departments (Combined)')}</option>
              {activeCostCenters.map(cc => (
                <option key={cc.code} value={cc.code}>
                  {cc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="dashboardFYFilter" className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              {tr('Tahun Fiskal', 'Fiscal Year')}
            </label>
            <select
              id="dashboardFYFilter"
              value={selectedFY}
              onChange={(e) => setSelectedFY(e.target.value)}
              className={`px-3 py-1.5 text-xs rounded-xl border font-semibold outline-none transition-colors cursor-pointer dabaco-input-focus ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              {availableFYs.map(fy => (
                <option key={fy} value={String(fy)}>
                  FY {fy} (Apr {fy} – Mar {fy + 1})
                </option>
              ))}
            </select>
          </div>

          <span className="hidden 2xl:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium pl-1">
            <span>{tr('Periode Apr – Mar (+1)', 'Cycle Apr – Mar (+1)')}</span>
            <span aria-hidden="true">&middot;</span>
            <span>{itemSummaries.length} {tr('Item Aktif', 'Active Items')}</span>
          </span>
        </div>

        {/* Right: Segmented Action Bar + Single Primary CTA */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onManualRefresh}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              darkMode
                ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title={tr('Muat Ulang & Sinkronisasi (Ctrl+S)', 'Refresh & Sync (Ctrl+S)')}
          >
            <RefreshCw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{tr('Muat Ulang', 'Refresh')}</span>
            {isAltPressed && (
              <span className="px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[9px]">^S</span>
            )}
          </button>

          {onOpenBulkUpload && (
            <button
              type="button"
              onClick={onOpenBulkUpload}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'border-slate-700 hover:bg-slate-800 text-indigo-300'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-indigo-700'
              }`}
              title={tr('Unggah file Excel Anggaran, Proyeksi & Realisasi (.xlsx / .csv) (Ctrl+U)', 'Upload Excel Budget, Forecast & Actuals (.xlsx / .csv) (Ctrl+U)')}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{tr('Unggah Excel', 'Upload Excel')}</span>
              {isAltPressed && (
                <span className="px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[9px]">^U</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={requestExportCSV}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              darkMode
                ? 'border-slate-700 hover:bg-slate-800 text-emerald-400'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-emerald-700'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{tr('Ekspor CSV', 'Export CSV')}</span>
          </button>

          {onGoToExecutiveReport && (
            <button
              type="button"
              onClick={onGoToExecutiveReport}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'border-slate-700 hover:bg-slate-800 text-amber-300'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
              }`}
              title={tr('Buka Halaman Ringkasan & Laporan (Alt+2)', 'Open Overview & Reports (Alt+2)')}
            >
              <Award className="w-3.5 h-3.5 text-amber-500" />
              <span>{tr('Laporan Direksi', 'Executive Report')}</span>
              {isAltPressed && (
                <span className="px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[9px]">Alt+2</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPdfModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-xl dabaco-nav-active text-white border transition-all cursor-pointer whitespace-nowrap shrink-0 hover:brightness-110"
            title={tr('Buat Laporan PDF (Ctrl+P)', 'Export PDF Report (Ctrl+P)')}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{tr('Cetak PDF', 'Export PDF')}</span>
            {isAltPressed && (
              <span className="px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[9px]">^P</span>
            )}
          </button>
        </div>
      </motion.div>

      {/* Automated Threshold Warning Banner (Single-Elevation Clean Alert) */}
      {(overBudgetItems.length > 0 || warningItems.length > 0) && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className={`p-4 sm:px-5 rounded-2xl border text-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            darkMode
              ? 'bg-rose-950/30 border-rose-500/40'
              : 'bg-rose-50/70 border-rose-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4.5 h-4.5" />
            </div>
            <div>
              <p className="font-bold text-sm text-rose-700 dark:text-rose-400">
                {tr('Peringatan Batas Anggaran Terdeteksi', 'Budget Limit Warning Detected')}
              </p>
              <p className="text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed text-xs">
                {overBudgetItems.length > 0 && (
                  <span className="mr-2">
                    <b className="text-rose-700 dark:text-rose-300 font-bold">
                      {overBudgetItems.length} {tr('Item Melebihi Anggaran', 'Items Over Budget')}
                    </b>: {overBudgetItems.map(i => i.item).join(', ')}.
                  </span>
                )}
                {warningItems.length > 0 && (
                  <span>
                    <b className="text-amber-700 dark:text-amber-300 font-bold">
                      {warningItems.length} {tr('Item Mendekati Batas (>85%)', 'Items Near Limit (>85%)')}
                    </b>: {warningItems.map(i => i.item).join(', ')}.
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSendEmailModal}
            className="self-start md:self-center shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{tr('Kirim Peringatan via Email', 'Send Email Alert')}</span>
          </button>
        </motion.div>
      )}

      {/* 2. ROW 1: ASYMMETRIC BENTO SUMMARY (5 COLS) + EFFICIENCY LEADERBOARD (7 COLS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* LEFT 5 COLS: Budget Usage & Balance Summary */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className={`xl:col-span-5 p-5 sm:p-6 rounded-3xl border dabaco-surface flex flex-col justify-between ${
            darkMode ? 'shadow-sm' : 'shadow-2xs'
          }`}
        >
          {/* Top Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {tr('Ringkasan Tahun Fiskal', 'Fiscal Year Overview')} {selectedFY} &middot;{' '}
                {selectedCostCenter === 'ALL' ? tr('Semua Bagian', 'All Departments') : selectedCostCenter}
              </p>
              <h2 className={`font-display text-lg font-bold mt-0.5 ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                {tr('Pemakaian & Sisa Anggaran', 'Budget Usage & Balance')}
              </h2>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-bold shrink-0">
              {usagePct > 100 ? (
                <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {tr('Melebihi Batas', 'Over Budget')}
                </span>
              ) : usagePct > 85 ? (
                <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {tr('Mendekati Batas', 'Near Limit')}
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {tr('Terkendali', 'On Track')}
                </span>
              )}
            </div>
          </div>

          {/* Center Focal Metric + Radial Absorption Gauge SVG */}
          <div className="my-5 flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                <ReceiptText className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{tr('Total Pengeluaran Aktual', 'Total Actual Spending')}</span>
              </div>
              <div
                className={`font-display font-extrabold tracking-tight tabular-nums leading-tight truncate ${
                  darkMode ? 'text-white' : 'text-slate-950'
                }`}
                style={{ fontSize: 'clamp(1.55rem, 2.3vw, 2.15rem)' }}
                title={formatIDR(totalActual)}
              >
                {formatIDR(totalActual)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-200">
                  {actualRatioToBudget.toFixed(1)}%
                </span>{' '}
                {tr('dari total anggaran tahunan', 'of total annual budget')}
              </p>
            </div>

            {/* Custom Radial Arc Gauge */}
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 112 112">
                <circle
                  cx="56"
                  cy="56"
                  r={gaugeRadius}
                  fill="none"
                  stroke={darkMode ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)'}
                  strokeWidth="10"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={gaugeRadius}
                  fill="none"
                  stroke={gaugeStrokeColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCircumference}
                  strokeDashoffset={gaugeStrokeDashoffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className={`font-mono tabular-nums text-base font-extrabold leading-none ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                  {usagePct.toFixed(1)}%
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                  {tr('dari Proyeksi', 'of Forecast')}
                </span>
              </div>
            </div>
          </div>

          {/* Segmented Proportionality Strip */}
          <div className="space-y-1.5 mb-5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>{tr('Pemakaian Dana vs Proyeksi', 'Spending vs Forecast')}</span>
              <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                {formatCompactIDR(totalActual)} / {formatCompactIDR(totalForecast)}
              </span>
            </div>
            <div className={`w-full h-2.5 rounded-full overflow-hidden flex ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, usagePct)}%`,
                  backgroundColor: gaugeStrokeColor
                }}
              />
            </div>
          </div>

          {/* Bottom Triad: Budget Plan | Forecast | Remaining Budget */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
            <div className="sm:pr-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Wallet className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>{tr('Total Anggaran', 'Total Budget')}</span>
              </div>
              <div className={`font-mono tabular-nums font-bold text-sm mt-1 truncate ${darkMode ? 'text-white' : 'text-slate-950'}`} title={formatIDR(totalBudget)}>
                {formatIDR(totalBudget)}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{tr('100% Batas Awal', '100% Annual Limit')}</p>
            </div>

            <div className="sm:px-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <TrendingUp className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{tr('Total Proyeksi', 'Total Forecast')}</span>
              </div>
              <div className={`font-mono tabular-nums font-bold text-sm mt-1 truncate ${darkMode ? 'text-white' : 'text-slate-950'}`} title={formatIDR(totalForecast)}>
                {formatIDR(totalForecast)}
              </div>
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold font-mono tabular-nums mt-0.5">
                {forecastRatioToBudget.toFixed(1)}% {tr('dari Anggaran', 'of Budget')}
              </p>
            </div>

            <div className="sm:pl-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {forecastBalance >= 0 ? (
                  <TrendingDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                )}
                <span>{forecastBalance >= 0 ? tr('Sisa Anggaran', 'Remaining Budget') : tr('Kekurangan Dana', 'Budget Deficit')}</span>
              </div>
              <div
                className={`font-mono tabular-nums font-bold text-sm mt-1 truncate ${
                  forecastBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
                title={formatIDR(Math.abs(forecastBalance))}
              >
                {forecastBalance >= 0 ? '+' : '-'}{formatIDR(Math.abs(forecastBalance))}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {forecastBalance >= 0 ? tr('Masih Tersedia', 'Available Balance') : tr('Melebihi Proyeksi', 'Over Forecast')}
              </p>
            </div>
          </div>
        </motion.div>

        {/* RIGHT 7 COLS: Department Efficiency Ranking (Clean Hairline Leaderboard) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1], delay: 0.06 }}
          className={`xl:col-span-7 p-5 sm:p-6 rounded-3xl border dabaco-surface flex flex-col justify-between ${
            darkMode ? 'shadow-sm' : 'shadow-2xs'
          }`}
        >
          <div>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Award className="w-4.5 h-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className={`font-display text-lg font-bold ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                      {tr('Efisiensi Antar Bagian', 'Department Efficiency')}
                    </h2>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      &middot; {tr('3 Bagian Paling Hemat', 'Top 3 Most Efficient')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr('Bagian dengan penggunaan dana paling hemat terhadap batas anggaran', 'Departments with the best savings against their budget limits')}
                  </p>
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tr('Total Penghematan (3 Teratas)', 'Total Savings (Top 3)')}</p>
                <p className="font-mono tabular-nums text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  +{formatIDR(departmentalEfficiency.totalSavingsTop3)}
                </p>
              </div>
            </div>

            {/* Clean Hairline-Separated Rows (No nested boxes!) */}
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {departmentalEfficiency.top3.length > 0 ? (
                departmentalEfficiency.top3.map((item, idx) => {
                  const barGradients = [
                    'from-emerald-500 to-teal-400',
                    'from-teal-500 to-cyan-400',
                    'from-cyan-500 to-blue-400'
                  ];
                  const barGrad = barGradients[idx] || 'from-emerald-500 to-teal-400';

                  return (
                    <div key={item.code} className="py-3.5 first:pt-4 last:pb-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0 ${
                              idx === 0
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                : darkMode
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-1.5 truncate">
                              <span className={`text-xs font-bold truncate ${darkMode ? 'text-white' : 'text-slate-950'}`} title={item.name}>
                                {item.name}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto text-xs">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 font-medium">
                            {formatIDR(item.realization)}{' '}
                            <span className="text-slate-400">/ {formatIDR(item.budget)}</span>
                          </span>
                          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                            +{formatIDR(item.savings)} ({item.savingsPct.toFixed(1)}%)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className={`flex-1 h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, Math.max(2, item.utilizationPct))}%` }}
                            transition={{ duration: 0.6, delay: 0.15 + idx * 0.08, ease: 'easeOut' }}
                            className={`h-full rounded-full bg-gradient-to-r ${barGrad}`}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-[11px] font-bold text-slate-600 dark:text-slate-300 w-24 text-right shrink-0">
                          {item.utilizationPct.toFixed(1)}% {tr('terpakai', 'used')}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  {tr('Belum ada data bagian yang memiliki anggaran di periode ini.', 'No departments with a budget found for this period.')}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            <span>{tr(`Perbandingan pengeluaran aktual terhadap batas anggaran FY ${selectedFY}`, `Actual spending compared against FY ${selectedFY} budget limits`)}</span>
            <span className="font-mono tabular-nums">{departmentalEfficiency.ranking.length} {tr('Bagian Terdata', 'Departments Tracked')}</span>
          </div>
        </motion.div>
      </div>

      {/* 3. ROW 2: TREND VISUALIZATION (7 COLS) + TOP COST CENTER & DISTRIBUTION (5 COLS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* LEFT 7 COLS: Monthly Performance Trend Composed Area + Line Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          className={`xl:col-span-7 p-5 sm:p-6 rounded-3xl border dabaco-surface flex flex-col justify-between ${
            darkMode ? 'shadow-sm' : 'shadow-2xs'
          }`}
        >
          <div>
            {/* Header + Segmented Time Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className={`font-display font-bold text-base sm:text-lg ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                  {tr('Grafik Pengeluaran Bulanan', 'Monthly Spending Trend')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('Perbandingan Pengeluaran Aktual dan Proyeksi', 'Actual Spending vs Forecast Comparison')} &middot; {tr('Periode', 'Period')}{' '}
                  <span className={`font-semibold ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                    {trendStats.periodLabel}
                  </span>
                </p>
              </div>

              <div
                className={`inline-flex items-center p-1 rounded-xl border self-start sm:self-auto shrink-0 ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setTrendRange('6M')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    trendRange === '6M'
                      ? 'dabaco-nav-active text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {tr('6 Bulan Terakhir', 'Last 6 Months')}
                </button>
                <button
                  type="button"
                  onClick={() => setTrendRange('12M')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    trendRange === '12M'
                      ? 'dabaco-nav-active text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {tr('12 Bulan (1 Tahun)', '12 Months (Full Year)')}
                </button>
              </div>
            </div>

            {/* Clean Hairline KPI Strip (Zero Nested Boxes) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 mb-4 border-y border-slate-200/80 dark:border-slate-800 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
              <div className="sm:pr-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {tr('Pengeluaran', 'Actual')} ({trendRange})
                </p>
                <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
                  {formatIDR(trendStats.totalActual)}
                </p>
              </div>
              <div className="sm:px-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {tr('Proyeksi', 'Forecast')} ({trendRange})
                </p>
                <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400 truncate mt-0.5">
                  {formatIDR(trendStats.totalForecast)}
                </p>
              </div>
              <div className="sm:px-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {tr('Selisih Biaya', 'Cost Variance')}
                </p>
                <p
                  className={`font-mono tabular-nums text-xs sm:text-sm font-bold truncate mt-0.5 ${
                    trendStats.netVariance <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {trendStats.netVariance <= 0 ? '-' : '+'}{formatIDR(Math.abs(trendStats.netVariance))}
                </p>
              </div>
              <div className="sm:pl-3">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {tr('Rata-Rata Pemakaian', 'Average Usage')}
                </p>
                <p className={`font-mono tabular-nums text-xs sm:text-sm font-bold truncate mt-0.5 ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                  {trendStats.avgAbsorption.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* Recharts Composed Chart */}
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={activeTrendData} margin={{ top: 10, right: 12, left: -6, bottom: 5 }}>
                  <defs>
                    <linearGradient id="dabacoActualGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: darkMode ? '#94a3b8' : '#475569', fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: darkMode ? '#334155' : '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactIDR}
                    tick={{ fill: darkMode ? '#94a3b8' : '#475569', fontSize: 10, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                  />
                  <RechartsTooltip content={<CustomTrendTooltip darkMode={darkMode} tr={tr} />} />
                  <Area
                    type="monotone"
                    dataKey="actualSpending"
                    name={tr('Pengeluaran Aktual', 'Actual Spending')}
                    stroke="#10b981"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#dabacoActualGradient)"
                    dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: darkMode ? '#0f172a' : '#ffffff' }}
                    activeDot={{ r: 6.5, stroke: '#10b981', strokeWidth: 2, fill: '#ffffff' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="forecastedBudget"
                    name={tr('Proyeksi Anggaran', 'Forecast')}
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 2, stroke: darkMode ? '#0f172a' : '#ffffff' }}
                    activeDot={{ r: 6, stroke: '#f59e0b', strokeWidth: 2, fill: '#ffffff' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="plannedBudget"
                    name={tr('Rencana Anggaran', 'Budget Plan')}
                    stroke="#3b82f6"
                    strokeWidth={2}
                    strokeDasharray="3 3"
                    dot={{ r: 2.5, fill: '#3b82f6', strokeWidth: 1.5, stroke: darkMode ? '#0f172a' : '#ffffff' }}
                    activeDot={{ r: 5, stroke: '#3b82f6', strokeWidth: 2, fill: '#ffffff' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Clean Legend */}
          <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4 flex-wrap">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <span className="w-3 h-1 rounded-full bg-emerald-500" /> {tr('Pengeluaran Aktual', 'Actual Spending')}
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <span className="w-3 h-1 rounded-full bg-amber-500" /> {tr('Proyeksi Anggaran', 'Forecast')}
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-500 dark:text-slate-400">
                <span className="w-3 h-1 rounded-full bg-blue-500" /> {tr('Rencana Anggaran', 'Budget Plan')}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {tr('Arahkan kursor ke titik grafik untuk melihat detail', 'Hover over chart points for details')}
            </span>
          </div>
        </motion.div>

        {/* RIGHT 5 COLS: Top Department Pulse + Spending Distribution */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: 0.14 }}
          className={`xl:col-span-5 p-5 sm:p-6 rounded-3xl border dabaco-surface flex flex-col justify-between ${
            darkMode ? 'shadow-sm' : 'shadow-2xs'
          }`}
        >
          {/* Top Half: Top Spending Department Monthly Activity */}
          <div>
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 dabaco-accent-text" />
                  <span>{tr('Pengeluaran Terbesar', 'Highest Spending Department')}</span>
                </p>
                <h3 className={`font-display text-base font-bold truncate mt-0.5 ${darkMode ? 'text-white' : 'text-slate-950'}`} title={costCenterBreakdown.topCC}>
                  {costCenterBreakdown.topCC}
                </h3>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono tabular-nums text-sm font-extrabold dabaco-accent-text">
                  {formatIDR(costCenterBreakdown.topCCAmount || 0)}
                </p>
                <p className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {totalActual > 0
                    ? `${(((costCenterBreakdown.topCCAmount || 0) / totalActual) * 100).toFixed(1)}% ${tr('dari total', 'of total')}`
                    : '0%'}
                </p>
              </div>
            </div>

            {/* 12-Month Micro Bar Chart */}
            <div className="pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                <span className="flex items-center gap-1">
                  <BarChart3 className="w-3 h-3 dabaco-accent-text" />
                  {tr('Grafik Bulanan (Apr – Mar)', 'Monthly Activity (Apr – Mar)')}
                </span>
                {costCenterBreakdown.topCCBudget > 0 && (
                  <span className="font-mono tabular-nums">
                    {((costCenterBreakdown.topCCAmount / costCenterBreakdown.topCCBudget) * 100).toFixed(1)}% {tr('dari', 'of')} {formatCompactIDR(costCenterBreakdown.topCCBudget)}
                  </span>
                )}
              </div>

              <div className="h-14 flex items-end gap-1.5">
                {costCenterBreakdown.topCCMonthly.map((m) => {
                  const heightPct = costCenterBreakdown.maxMonthlyAmt > 0
                    ? Math.max(Math.round((m.amount / costCenterBreakdown.maxMonthlyAmt) * 100), 10)
                    : 10;
                  return (
                    <div
                      key={m.month}
                      className="flex-1 flex flex-col items-center gap-1 group/bar relative h-full justify-end cursor-pointer"
                    >
                      <div className="absolute -top-7 left-1/2 -translate-x-1/2 hidden group-hover/bar:flex items-center px-2 py-0.5 rounded bg-slate-950 text-white text-[9.5px] font-mono font-bold whitespace-nowrap shadow-lg z-20 pointer-events-none">
                        {m.fullName}: {formatIDR(m.amount)}
                      </div>
                      <div
                        className={`w-full rounded-t transition-all duration-200 ${
                          m.amount > 0
                            ? 'dabaco-nav-active opacity-90 group-hover/bar:opacity-100'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400">
                        {m.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Half: Spending Distribution by Department */}
            <div className="pt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className={`font-display text-sm font-bold ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                  {tr('Sebaran Biaya per Bagian', 'Spending by Department')}
                </h4>
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                  {costCenterBreakdown.entries.length} {tr('Bagian', 'Departments')}
                </span>
              </div>

              <div className="space-y-3 max-h-[196px] overflow-y-auto pr-1 scrollbar-thin">
                {costCenterBreakdown.entries.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    {tr('Belum ada pengeluaran yang tercatat pada periode ini.', 'No actual spending recorded for this period.')}
                  </p>
                ) : (
                  costCenterBreakdown.entries.map((item, idx) => {
                    const pct = totalActual > 0 ? (item.amount / totalActual) * 100 : 0;
                    const barColors = [
                      'bg-rose-500',
                      'bg-blue-500',
                      'bg-amber-500',
                      'bg-emerald-500',
                      'bg-violet-500'
                    ];
                    const barColor = barColors[idx % barColors.length];

                    return (
                      <div key={item.code} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`font-semibold truncate ${darkMode ? 'text-slate-200' : 'text-slate-800'}`} title={item.name}>
                            {item.name}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                            {formatCompactIDR(item.amount)} &middot; {pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className={`w-full h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.65, delay: 0.15 + idx * 0.05 }}
                            className={`h-full rounded-full ${barColor}`}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">{tr('Total Keseluruhan', 'Total Spending')}</span>
            <span className={`font-mono tabular-nums font-extrabold ${darkMode ? 'text-white' : 'text-slate-950'}`}>
              {formatIDR(totalActual)}
            </span>
          </div>
        </motion.div>
      </div>

      {/* 4. ROW 3: BUDGET ITEM BREAKDOWN TABLE */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.18 }}
        className={`p-5 sm:p-6 rounded-3xl border dabaco-surface overflow-hidden ${
          darkMode ? 'shadow-sm' : 'shadow-2xs'
        }`}
      >
        {/* Header & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className={`font-display font-bold text-base sm:text-lg ${darkMode ? 'text-white' : 'text-slate-950'}`}>
              {tr('Daftar Rincian Item Anggaran', 'Budget Line Item Breakdown')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                'Pantau pemakaian dana, selisih rencana dengan proyeksi (B-F), sisa dana (F-R), dan catatan transaksi',
                'Review fund usage, plan-to-forecast difference (B-F), remaining savings (F-R), and transaction notes'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={tableSearchQuery}
                onChange={(e) => setTableSearchQuery(e.target.value)}
                placeholder={tr('Cari nama item biaya...', 'Search item name...')}
                className={`w-full pl-8.5 pr-8 py-1.5 text-xs rounded-xl border transition-colors focus:outline-hidden dabaco-input-focus ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white'
                }`}
              />
              {tableSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTableSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  title={tr('Hapus pencarian', 'Clear search')}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              {filteredAndSortedItems.length !== itemSummaries.length
                ? `${filteredAndSortedItems.length} / ${itemSummaries.length} ${tr('Item', 'Items')}`
                : `${itemSummaries.length} ${tr('Item', 'Items')}`}
            </span>
          </div>
        </div>

        {/* Segmented Status Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 mb-4 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTableStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tableStatusFilter === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {tr('Semua', 'All')} ({itemSummaries.length})
          </button>
          <button
            type="button"
            onClick={() => setTableStatusFilter('OVER')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tableStatusFilter === 'OVER'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
            }`}
          >
            {tr('Melebihi Batas', 'Over Budget')} ({overBudgetItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTableStatusFilter('WARNING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tableStatusFilter === 'WARNING'
                ? 'bg-amber-500 text-white'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20'
            }`}
          >
            {tr('Mendekati Batas', 'Near Limit')} ({warningItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTableStatusFilter('SAFE')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tableStatusFilter === 'SAFE'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
            }`}
          >
            {tr('Aman', 'On Track')} ({safeItems.length})
          </button>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto -mx-2 px-2 scrollbar-thin">
          <table className="w-full text-xs text-left min-w-[820px]">
            <thead>
              <tr
                className={`border-b text-[11px] font-bold select-none ${
                  darkMode
                    ? 'border-slate-800 text-slate-400 bg-slate-900/50'
                    : 'border-slate-200 text-slate-600 bg-slate-50/90'
                }`}
              >
                <th onClick={() => handleTableSort('item')} className="py-2.5 px-3 rounded-l-xl cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center gap-1.5">
                    <span>{tr('Nama Item Biaya', 'Expense Item')}</span>
                    {tableSortColumn === 'item' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th onClick={() => handleTableSort('budget')} className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{tr('Rencana Anggaran', 'Budget Plan')}</span>
                    {tableSortColumn === 'budget' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th onClick={() => handleTableSort('forecast')} className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{tr('Proyeksi', 'Forecast')}</span>
                    {tableSortColumn === 'forecast' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th onClick={() => handleTableSort('realization')} className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{tr('Pengeluaran', 'Actual')}</span>
                    {tableSortColumn === 'realization' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th onClick={() => handleTableSort('diffBF')} className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{tr('Selisih (B - F)', 'Diff (B - F)')}</span>
                    {tableSortColumn === 'diffBF' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th onClick={() => handleTableSort('diffFA')} className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{tr('Sisa (F - R)', 'Savings (F - R)')}</span>
                    {tableSortColumn === 'diffFA' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th onClick={() => handleTableSort('usage')} className="py-2.5 px-3 text-right cursor-pointer hover:text-slate-950 dark:hover:text-white transition-colors group">
                  <div className="flex items-center justify-end gap-1.5">
                    <span>{tr('Pemakaian', 'Usage')}</span>
                    {tableSortColumn === 'usage' ? (
                      tableSortDirection === 'asc' ? <ArrowUp className="w-3 h-3 dabaco-accent-text" /> : <ArrowDown className="w-3 h-3 dabaco-accent-text" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-30 group-hover:opacity-100" />
                    )}
                  </div>
                </th>
                <th className="py-2.5 px-3 text-center rounded-r-xl">{tr('Catatan', 'Notes')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {paginatedTableItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                        <Search className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        {tr('Item biaya tidak ditemukan', 'No matching budget items found')}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                        {tr('Coba ganti kata kunci pencarian atau pilih filter status lainnya.', 'Try changing your search keyword or adjusting the status filter.')}
                      </p>
                      {(tableSearchQuery || tableStatusFilter !== 'ALL') && (
                        <button
                          type="button"
                          onClick={() => {
                            setTableSearchQuery('');
                            setTableStatusFilter('ALL');
                          }}
                          className="mt-2 px-3.5 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition-colors cursor-pointer"
                        >
                          {tr('Tampilkan Semua Data', 'Reset Filter & Search')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTableItems.map((item) => {
                  const isDanger = item.usage > 100;
                  const isWarning = item.usage > 85 && item.usage <= 100;
                  const isSaving = item.diffFA >= 0;

                  return (
                    <tr
                      key={item.item}
                      className={`transition-colors ${
                        darkMode ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50/90'
                      }`}
                    >
                      <td className={`py-3 px-3 font-semibold ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                        <span className="truncate block max-w-[260px]" title={item.item}>
                          {item.item}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatIDR(item.budget)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatIDR(item.forecast)}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                        {formatIDR(item.realization)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatIDR(item.diffBF)}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${isSaving ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {isSaving ? `+${formatIDR(item.diffFA)}` : formatIDR(item.diffFA)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className={`w-14 h-1.5 rounded-full overflow-hidden hidden sm:block ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
                            <div
                              className={`h-full rounded-full ${
                                isDanger ? 'bg-rose-500' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, item.usage)}%` }}
                            />
                          </div>
                          <span
                            className={`font-mono tabular-nums text-xs font-bold ${
                              isDanger
                                ? 'text-rose-600 dark:text-rose-400'
                                : isWarning
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {item.usage.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setRemarksModalData({ title: item.item, remarks: getItemRemarks(item.item) })}
                          className={`w-8 h-8 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                            darkMode
                              ? 'border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white'
                              : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-950'
                          }`}
                          title={tr('Lihat catatan transaksi item', 'View item transaction notes')}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls Bar */}
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-xs">
            <div className="text-slate-600 dark:text-slate-400 font-medium font-mono tabular-nums">
              {totalTableItems === 0 ? (
                <span>0 {tr('item', 'items')}</span>
              ) : tablePageSize === -1 ? (
                <span>
                  {tr('Menampilkan seluruh', 'Showing all')} <b className="text-slate-900 dark:text-white font-bold">{totalTableItems}</b> {tr('item', 'items')}
                </span>
              ) : (
                <span>
                  {tr('Menampilkan', 'Showing')} <b className="text-slate-900 dark:text-white font-bold">{startRowIndex}</b> - <b className="text-slate-900 dark:text-white font-bold">{endRowIndex}</b> {tr('dari', 'of')} <b className="text-slate-900 dark:text-white font-bold">{totalTableItems}</b> {tr('item', 'items')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
                {tr('Tampilkan:', 'Show:')}
              </span>
              <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                {[5, 10, 15, 25, -1].map((size) => {
                  const isSelected = tablePageSize === size;
                  const label = size === -1 ? tr('Semua', 'All') : size.toString();
                  return (
                    <button
                      type="button"
                      key={size}
                      onClick={() => {
                        setTablePageSize(size);
                        setTableCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer font-mono tabular-nums ${
                        isSelected
                          ? 'dabaco-nav-active text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {tablePageSize !== -1 && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setTableCurrentPage(1)}
                disabled={currentSafePage <= 1}
                className="p-2 rounded-xl border transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                title={tr('Halaman Pertama', 'First Page')}
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setTableCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentSafePage <= 1}
                className="px-2.5 py-2 rounded-xl border transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 flex items-center gap-1 text-xs font-bold"
                title={tr('Halaman Sebelumnya', 'Previous Page')}
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">{tr('Sebelumnya', 'Prev')}</span>
              </button>

              <div className="flex items-center gap-1">
                {getPageNumbers().map((page, pIdx) => {
                  if (page === '...') {
                    return (
                      <span key={`ellipsis-${pIdx}`} className="w-7 text-center text-xs font-bold text-slate-400">
                        &bull;&bull;&bull;
                      </span>
                    );
                  }
                  const isCurrent = page === currentSafePage;
                  return (
                    <button
                      type="button"
                      key={`page-${page}`}
                      onClick={() => setTableCurrentPage(page as number)}
                      className={`min-w-[34px] h-[34px] px-2 rounded-xl text-xs font-mono tabular-nums font-bold transition-all cursor-pointer ${
                        isCurrent
                          ? 'dabaco-nav-active text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {page}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setTableCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentSafePage >= totalPages}
                className="px-2.5 py-2 rounded-xl border transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 flex items-center gap-1 text-xs font-bold"
                title={tr('Halaman Berikutnya', 'Next Page')}
              >
                <span className="hidden sm:inline">{tr('Berikutnya', 'Next')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setTableCurrentPage(totalPages)}
                disabled={currentSafePage >= totalPages}
                className="p-2 rounded-xl border transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                title={tr('Halaman Terakhir', 'Last Page')}
              >
                <ChevronsRight className="w-4 h-4" />
              </button>

              <form
                onSubmit={handleJumpPage}
                className="hidden md:flex items-center gap-1.5 ml-2 pl-2 border-l border-slate-200 dark:border-slate-700 text-xs"
              >
                <span className="text-slate-500 dark:text-slate-400 text-[11px] font-semibold">{tr('Ke:', 'Go to:')}</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={jumpPageInput}
                  onChange={(e) => setJumpPageInput(e.target.value)}
                  placeholder={String(currentSafePage)}
                  className={`w-12 px-1.5 py-1 text-center font-mono tabular-nums font-bold text-xs rounded-lg border transition-all focus:outline-hidden dabaco-input-focus ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
                <span className="text-slate-500 dark:text-slate-400 text-[11px] font-mono tabular-nums">/{totalPages}</span>
              </form>
            </div>
          )}
        </div>
      </motion.div>

      {/* Remarks Popup Modal */}
      {remarksModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-[#0f1422] border border-slate-700 shadow-2xl overflow-hidden">
            <div className="p-5 dabaco-nav-active text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center">
                  <AjinomotoLogo variant="symbol" className="h-6 w-auto" withOutline />
                </div>
                <div>
                  <h4 className="font-bold text-sm tracking-tight">{remarksModalData.title}</h4>
                  <p className="text-[11px] text-white/80">{tr('Catatan Transaksi & Keterangan', 'Transaction Notes & Details')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRemarksModalData(null)}
                className="p-1.5 rounded-xl hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 max-h-[60vh] overflow-y-auto space-y-3">
              {remarksModalData.remarks.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs italic">
                  {tr('Belum ada catatan transaksi untuk item ini.', 'No transaction notes recorded for this item yet.')}
                </div>
              ) : (
                remarksModalData.remarks.map((remark, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 leading-relaxed">
                    {remark}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-800 text-right">
              <button
                type="button"
                onClick={() => setRemarksModalData(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
              >
                {tr('Tutup', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF Export Preview Modal */}
      {showPdfModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-4xl rounded-3xl bg-[#0b101c] border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto">
            <div className="p-5 sm:p-6 border-b border-slate-800 flex items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900/90 via-[#0b101c] to-slate-900/90">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="h-12 px-3 py-1 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-center shrink-0">
                  <AjinomotoLogo variant="full" className="h-7 w-auto" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1 text-[10px] font-mono text-slate-400">
                    <span className="font-bold text-rose-400">{tr('LAPORAN RINGKASAN MANAJEMEN', 'MANAGEMENT SUMMARY REPORT')}</span>
                    <span>&middot;</span>
                    <span>REF: AJN-FIN-BOD/2026/PDF</span>
                    <span>&middot;</span>
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <ShieldCheck className="w-3 h-3" /> {tr('TERENKRIPSI AMAN', 'SECURE DOCUMENT')}
                    </span>
                  </div>
                  <h4 className="font-display font-bold text-white text-lg sm:text-xl tracking-tight">
                    {tr('Buat Laporan Anggaran (PDF)', 'Create Budget Report (PDF)')}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5 font-medium">
                    {tr(
                      'Laporan Resmi Manajemen PT Ajinomoto Indonesia · PT Ajinex International, Pabrik Mojokerto',
                      'Official Management Report PT Ajinomoto Indonesia · PT Ajinex International, Mojokerto Factory'
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer shrink-0"
                title={tr('Tutup (ESC)', 'Close (ESC)')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-6 overflow-y-auto text-xs text-slate-300 scrollbar-thin">
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Building className="w-4 h-4 text-red-500 shrink-0" />
                  <div>
                    <span className="text-[11px] font-medium text-slate-400">{tr('Cakupan Bagian & Periode', 'Department & Period Scope')}</span>
                    <p className="font-bold text-white text-xs sm:text-sm">
                      {selectedCostCenter === 'ALL'
                        ? tr('Semua Bagian (Pabrik Mojokerto)', 'All Departments (Mojokerto Factory)')
                        : `${tr('Bagian', 'Department')}: ${selectedCostCenter}`}{' '}
                      &middot; FY {selectedFY}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="text-slate-400 font-medium">{tr('Status Anggaran:', 'Budget Status:')}</span>
                  <span
                    className={
                      usagePct > 100
                        ? 'text-red-400'
                        : usagePct > 85
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }
                  >
                    {usagePct > 100
                      ? tr('MELEBIHI BATAS', 'OVER BUDGET')
                      : usagePct > 85
                      ? tr('MENDEKATI BATAS', 'NEAR LIMIT')
                      : tr('SESUAI RENCANA (AMAN)', 'ON TRACK (SAFE)')}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" /> {tr('Ringkasan Anggaran & Pengeluaran', 'Budget & Spending Summary')}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {itemSummaries.length} {tr('Item Anggaran', 'Budget Items')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/80">
                    <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                      <span>{tr('Rencana Anggaran', 'Budget Plan')}</span>
                      <Wallet className="w-3.5 h-3.5 text-blue-400" />
                    </div>
                    <div className="font-mono tabular-nums text-base font-bold text-white mt-1.5 truncate" title={formatIDR(totalBudget)}>
                      {formatIDR(totalBudget)}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{tr('Batas Anggaran', 'Annual Budget')} FY {selectedFY}</p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/80">
                    <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                      <span>{tr('Proyeksi Biaya', 'Forecast')}</span>
                      <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />
                    </div>
                    <div className="font-mono tabular-nums text-base font-bold text-indigo-300 mt-1.5 truncate" title={formatIDR(totalForecast)}>
                      {formatIDR(totalForecast)}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{tr('Perkiraan Kebutuhan Dana', 'Estimated Spending Need')}</p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/80">
                    <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                      <span>{tr('Pengeluaran Aktual', 'Actual Spending')}</span>
                      <ReceiptText className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <div className="font-mono tabular-nums text-base font-bold text-emerald-400 mt-1.5 truncate" title={formatIDR(totalActual)}>
                      {formatIDR(totalActual)}
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          usagePct > 100 ? 'bg-red-500' : usagePct > 85 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, usagePct)}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[10.5px] text-slate-400 mt-1">
                      <span>{tr('Pemakaian', 'Used')}</span>
                      <span className="font-mono tabular-nums font-bold text-white">{usagePct.toFixed(1)}%</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/80">
                    <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                      <span>{tr('Sisa Anggaran', 'Remaining Budget')}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                    </div>
                    <div className="font-mono tabular-nums text-base font-bold text-purple-300 mt-1.5 truncate" title={formatIDR(Math.max(0, totalBudget - totalActual))}>
                      {formatIDR(Math.max(0, totalBudget - totalActual))}
                    </div>
                    <p className="text-[10.5px] text-emerald-400 mt-1 flex items-center gap-1 font-mono tabular-nums">
                      <Check className="w-3 h-3" /> +{formatIDR(Math.max(0, totalForecast - totalActual))} {tr('penghematan', 'saved')}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-2.5">
                  {tr('Pilihan Tampilan Sampul Laporan (PDF)', 'Report Cover Theme (PDF)')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div
                    onClick={() => setIsPdfDark(true)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start gap-3.5 ${
                      isPdfDark
                        ? 'bg-slate-900 border-red-500 ring-2 ring-red-500/20'
                        : 'bg-slate-900/40 border-slate-800 hover:border-slate-700 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="w-14 h-18 rounded-lg bg-[#0b1b36] border border-slate-700 flex flex-col p-1 shrink-0 overflow-hidden">
                      <div className="h-1.5 w-full bg-red-600 rounded-xs mb-1" />
                      <div className="w-3 h-3 rounded-full bg-red-500/20 border border-red-500/40 mx-auto my-0.5" />
                      <div className="h-1 w-8 bg-white/40 rounded-xs mx-auto my-0.5" />
                      <div className="mt-auto h-2 w-full bg-slate-900 rounded-xs flex items-center justify-center">
                        <span className="text-[5px] text-amber-400 font-bold">A4</span>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-white text-xs">{tr('Tema Gelap (Modern Dark)', 'Modern Dark Theme')}</p>
                        {isPdfDark && (
                          <span className="w-4 h-4 rounded-full bg-red-600 flex items-center justify-center text-white">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {tr(
                          'Sampul gelap dengan aksen merah & emas. Cocok untuk dibaca di layar atau presentasi.',
                          'Dark cover with red & gold accents. Ideal for screen viewing and presentations.'
                        )}
                      </p>
                    </div>
                  </div>

                  <div
                    onClick={() => setIsPdfDark(false)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start gap-3.5 ${
                      !isPdfDark
                        ? 'bg-slate-900 border-red-500 ring-2 ring-red-500/20'
                        : 'bg-slate-900/40 border-slate-800 hover:border-slate-700 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="w-14 h-18 rounded-lg bg-slate-100 border border-slate-300 flex flex-col p-1 shrink-0 overflow-hidden">
                      <div className="h-1.5 w-full bg-red-600 rounded-xs mb-1" />
                      <div className="w-3 h-3 rounded-full bg-red-600/20 border border-red-600/40 mx-auto my-0.5" />
                      <div className="h-1 w-8 bg-slate-800 rounded-xs mx-auto my-0.5" />
                      <div className="mt-auto h-2 w-full bg-slate-200 rounded-xs flex items-center justify-center">
                        <span className="text-[5px] text-slate-700 font-bold">A4</span>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-white text-xs">{tr('Tema Terang (Siap Cetak)', 'Clean Light Theme (Print Friendly)')}</p>
                        {!isPdfDark && (
                          <span className="w-4 h-4 rounded-full bg-red-600 flex items-center justify-center text-white">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {tr(
                          'Sampul putih formal standar perusahaan. Hemat tinta dan optimal untuk dicetak.',
                          'Formal clean white corporate cover. Saves ink and prints crisply on paper.'
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5 mb-2.5">
                  <Layers className="w-3.5 h-3.5 text-blue-400" /> {tr('Isi Dokumen Laporan PDF (3 Halaman A4)', 'PDF Report Structure (3 A4 Pages)')}
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800">
                    <p className="font-bold text-xs text-white">{tr('Halaman 1 · Sampul & Ringkasan', 'Page 1 · Cover & Summary')}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{tr('Kop Surat Resmi, Ringkasan Biaya & Status Anggaran', 'Official Header, Cost Overview & Budget Status')}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800">
                    <p className="font-bold text-xs text-white">{tr('Halaman 2 · Rincian Item Biaya', 'Page 2 · Expense Breakdown')}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{tr('Tabel Perbandingan Anggaran, Proyeksi & Realisasi', 'Budget vs Forecast vs Actual Spending Table')}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800">
                    <p className="font-bold text-xs text-white">{tr('Halaman 3 · Rekap & Pengesahan', 'Page 3 · Monthly & Sign-off')}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{tr('Rekap 12 Bulan & Kolom Tanda Tangan Pejabat', '12-Month Summary & Management Signature Block')}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/80">
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> {tr('Ukuran Kertas A4', 'A4 Portrait Format')}
                </span>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {tr('Ukuran ~220 KB', 'Est. ~220 KB')}
                </span>
                <span>&middot;</span>
                <span className="text-emerald-400 font-semibold">{tr('Siap Dicetak', 'Ready to Print')}</span>
              </div>

              <div className="flex items-center gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-white/5 hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {tr('Batal', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPdfModal(false);
                    requestExportPDF();
                  }}
                  className="px-5 py-2 rounded-xl dabaco-nav-active text-white font-bold text-xs flex items-center gap-2 cursor-pointer hover:brightness-110 transition-all"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{tr('Unduh PDF Sekarang', 'Download PDF Now')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

    {/* Confirmation Modal for Downloads (CSV & Executive PDF) */}
    <DownloadConfirmModal
      isOpen={!!confirmDownloadState?.isOpen}
      onClose={() => setConfirmDownloadState(null)}
      onConfirm={() => {
        if (confirmDownloadState?.type === 'pdf') {
          handleExportPDF();
        } else if (confirmDownloadState?.type === 'csv') {
          exportCSV(budget, forecast, realization);
        }
        setConfirmDownloadState(null);
      }}
      downloadType={confirmDownloadState?.type || 'csv'}
      fileName={confirmDownloadState?.fileName || 'dabaco_export.csv'}
      description={confirmDownloadState?.description}
      itemCount={confirmDownloadState?.count}
      darkMode={darkMode}
    />
    </>
  );
};
