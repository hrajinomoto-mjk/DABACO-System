import { MasterItem, MasterCostCenter, BudgetRecord, ForecastRecord, RealizationRecord } from '../types';

export const STANDARD_CATEGORIES = [
  'Training & Development',
  'IT & Digital Systems',
  'Facility & Operations',
  'Employee Welfare',
  'Recruitment & Assessment',
  'Legal & Compliance',
  'General & Other'
] as const;

export type StandardCategory = typeof STANDARD_CATEGORIES[number];

/**
 * Intelligent categorization logic that examines the item name, code,
 * and cost center to determine the proper corporate category.
 */
export function autoDetectCategory(itemCodeOrName: string, costCenter: string = ''): string {
  if (!itemCodeOrName) return 'General & Other';
  const text = `${itemCodeOrName} ${costCenter}`.toLowerCase();

  // 1. Recruitment & Assessment
  if (
    text.includes('recruitment') ||
    text.includes('rekrutmen') ||
    text.includes('talent acquisition') ||
    text.includes('psychotest') ||
    text.includes('psikotes') ||
    text.includes('seleksi')
  ) {
    return 'Recruitment & Assessment';
  }

  // 2. Employee Welfare & Health
  if (
    text.includes('health') ||
    text.includes('mcu') ||
    text.includes('kesehatan') ||
    text.includes('jantung') ||
    text.includes('ginjal') ||
    text.includes('obesitas') ||
    text.includes('hiperglikemia') ||
    text.includes('mental health') ||
    text.includes('medical') ||
    text.includes('welfare') ||
    text.includes('wellness') ||
    text.includes('screening')
  ) {
    return 'Employee Welfare';
  }

  // 3. IT & Digital Systems
  if (
    text.includes('power bi') ||
    text.includes('power apps') ||
    text.includes('automate') ||
    text.includes('data science') ||
    text.includes('data analis') ||
    text.includes('data analysis') ||
    text.includes('ai for') ||
    text.includes('ai beginner') ||
    text.includes('training ai') ||
    text.includes('digital transformation') ||
    text.includes('ms office') ||
    text.includes('office expert') ||
    text.includes('supabase') ||
    text.includes('looker') ||
    text.includes('security') ||
    text.includes('encryption') ||
    text.includes('cloud') ||
    text.includes('software') ||
    text.includes('database') ||
    text.includes('dx improvement')
  ) {
    return 'IT & Digital Systems';
  }

  // 4. Legal & Compliance
  if (
    text.includes('legal') ||
    text.includes('cblo') ||
    text.includes('contract drafter') ||
    text.includes('regulasi') ||
    text.includes('formalities') ||
    text.includes('expatriate') ||
    text.includes('hukum') ||
    text.includes('perizinan') ||
    text.includes('ketenagakerjaan')
  ) {
    return 'Legal & Compliance';
  }

  // 5. Facility & Plant Operations
  if (
    text.includes('crane') ||
    text.includes('hoist') ||
    text.includes('wwtp') ||
    text.includes('k3 kimia') ||
    text.includes('dcs') ||
    text.includes('plc') ||
    text.includes('sensor') ||
    text.includes('nir') ||
    text.includes('s-jar') ||
    text.includes('food safety') ||
    text.includes('food loos') ||
    text.includes('food waste') ||
    text.includes('pest') ||
    text.includes('packaging') ||
    text.includes('tinta') ||
    text.includes('cylinder') ||
    text.includes('mr-configurator') ||
    text.includes('kelistrikan') ||
    text.includes('building') ||
    text.includes('facility') ||
    text.includes('warehouse') ||
    text.includes('asset management') ||
    text.includes('office expense') ||
    text.includes('consumables') ||
    text.includes('pppu') ||
    text.includes('smk2') ||
    text.includes('plant')
  ) {
    return 'Facility & Operations';
  }

  // 6. Training & Competency Development
  if (
    text.includes('training') ||
    text.includes('pelatihan') ||
    text.includes('sertifikasi') ||
    text.includes('learning') ||
    text.includes('competency') ||
    text.includes('leadership') ||
    text.includes('communication') ||
    text.includes('english') ||
    text.includes('procurement') ||
    text.includes('purchasing') ||
    text.includes('supply chain') ||
    text.includes('project management') ||
    text.includes('soft skill') ||
    text.includes('talent management') ||
    text.includes('presentation') ||
    text.includes('story telling') ||
    text.includes('sibi') ||
    text.includes('puk') ||
    text.includes('seminar') ||
    text.includes('workshop') ||
    text.includes('education') ||
    text.includes('trainer')
  ) {
    return 'Training & Development';
  }

  // Cost center fallbacks
  if (costCenter.toLowerCase().includes('recruitment')) return 'Recruitment & Assessment';
  if (costCenter.toLowerCase().includes('training')) return 'Training & Development';
  if (costCenter.toLowerCase().includes('general') || costCenter.toLowerCase().includes('ga')) return 'Facility & Operations';
  if (costCenter.toLowerCase().includes('it')) return 'IT & Digital Systems';

  return 'Training & Development';
}

/**
 * Infer Department from Cost Center string
 */
export function inferDepartmentFromCC(costCenter: string): { department: string; headOfDept: string } {
  const ccUpper = costCenter.toUpperCase();
  if (ccUpper.includes('HRX')) {
    return {
      department: 'PT Ajinex International (HR)',
      headOfDept: ccUpper.includes('RECRUIT') ? 'R. Kusumo' : 'H. Sugiharto'
    };
  }
  if (ccUpper.includes('HR001')) {
    return { department: 'Human Resources (Training & Dev)', headOfDept: 'S. Wardhana' };
  }
  if (ccUpper.includes('HR002') || ccUpper.includes('RECRUIT')) {
    return { department: 'Human Resources (Talent Acquisition)', headOfDept: 'D. Prasetyo' };
  }
  if (ccUpper.includes('GA')) {
    return { department: 'General Affairs & Operations', headOfDept: 'B. Santoso' };
  }
  if (ccUpper.includes('IT')) {
    return { department: 'Information Technology', headOfDept: 'A. Rahman' };
  }
  return { department: 'Operational Division', headOfDept: 'PIC Mojokerto Factory' };
}

/**
 * Extracts and synchronizes unique items and cost centers from all current transactions
 * into master data without losing user customizations.
 */
export function extractAndSyncMasterData(
  budget: BudgetRecord[],
  forecast: ForecastRecord[],
  realization: RealizationRecord[],
  currentMasterItems: MasterItem[],
  currentCostCenters: MasterCostCenter[]
): {
  updatedMasterItems: MasterItem[];
  updatedCostCenters: MasterCostCenter[];
  newItemsCount: number;
  newCostCentersCount: number;
} {
  const itemMap = new Map<string, MasterItem>();
  const uniqueItemsByCodeKey = new Map<string, MasterItem>();

  currentMasterItems.forEach(item => {
    const codeKey = normalizeCostCenterKey(item.code);
    if (!codeKey) return;
    if (!uniqueItemsByCodeKey.has(codeKey)) {
      uniqueItemsByCodeKey.set(codeKey, item);
    }
    itemMap.set(codeKey, uniqueItemsByCodeKey.get(codeKey)!);
    if (item.name && normalizeCostCenterKey(item.name) !== codeKey) {
      itemMap.set(normalizeCostCenterKey(item.name), uniqueItemsByCodeKey.get(codeKey)!);
    }
  });

  const ccMap = new Map<string, MasterCostCenter>();
  const uniqueCCsByCodeKey = new Map<string, MasterCostCenter>();

  currentCostCenters.forEach(cc => {
    const codeKey = normalizeCostCenterKey(cc.code);
    if (!codeKey) return;
    if (!uniqueCCsByCodeKey.has(codeKey)) {
      uniqueCCsByCodeKey.set(codeKey, cc);
    }
    ccMap.set(codeKey, uniqueCCsByCodeKey.get(codeKey)!);
    if (cc.name && normalizeCostCenterKey(cc.name) !== codeKey) {
      ccMap.set(normalizeCostCenterKey(cc.name), uniqueCCsByCodeKey.get(codeKey)!);
    }
  });

  let newItemsCount = 0;
  let newCostCentersCount = 0;

  // Process all records
  const allRecords: { item: string; costCenter: string }[] = [
    ...budget.map(b => ({ item: b.item, costCenter: b.costCenter })),
    ...forecast.map(f => ({ item: f.item, costCenter: f.costCenter })),
    ...realization.map(r => ({ item: r.item, costCenter: r.costCenter }))
  ];

  allRecords.forEach(({ item, costCenter }) => {
    const cleanItem = (item || '').trim();
    const cleanItemKey = normalizeCostCenterKey(cleanItem);
    const cleanCC = (costCenter || '').trim();
    const cleanCCKey = normalizeCostCenterKey(cleanCC);

    if (cleanItemKey && !itemMap.has(cleanItemKey)) {
      const category = autoDetectCategory(cleanItem, cleanCC);
      const newItem: MasterItem = {
        code: cleanItem,
        name: cleanItem,
        category,
        status: 'Active'
      };
      itemMap.set(cleanItemKey, newItem);
      uniqueItemsByCodeKey.set(cleanItemKey, newItem);
      newItemsCount++;
    }

    if (cleanCCKey && !ccMap.has(cleanCCKey)) {
      const { department, headOfDept } = inferDepartmentFromCC(cleanCC);
      const newCC: MasterCostCenter = {
        code: cleanCC,
        name: cleanCC,
        department,
        headOfDept
      };
      ccMap.set(cleanCCKey, newCC);
      uniqueCCsByCodeKey.set(cleanCCKey, newCC);
      newCostCentersCount++;
    }
  });

  return {
    updatedMasterItems: Array.from(uniqueItemsByCodeKey.values()),
    updatedCostCenters: Array.from(uniqueCCsByCodeKey.values()),
    newItemsCount,
    newCostCentersCount
  };
}

export interface ActiveCostCenterOption extends MasterCostCenter {
  label: string;
  matchKeys: string[];
}

export function normalizeCostCenterKey(raw: string): string {
  return (raw || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

export function isGeneratedSlugCode(code: string): boolean {
  return /^[A-Z0-9]{2,6}-[A-Z0-9]+-[A-Z0-9]{4,5}$/.test((code || '').trim());
}

/**
 * Formats a Cost Center cleanly without duplicating identical code/name
 * or showing artificial "Cost Center ..." / truncated hash-slug prefixes.
 */
export function formatCostCenterLabel(ccOrCode: string | { code: string; name?: string }): string {
  const rawCode = typeof ccOrCode === 'string' ? ccOrCode : ccOrCode?.code || '';
  const rawName = typeof ccOrCode === 'string' ? '' : ccOrCode?.name || '';
  const code = rawCode.trim();
  const name = rawName.trim();

  if (!code && !name) return '-';
  if (!name) return code;

  const codeKey = normalizeCostCenterKey(code);
  const nameKey = normalizeCostCenterKey(name);

  if (nameKey === codeKey || nameKey === `COST CENTER ${codeKey}`) {
    return code;
  }

  // Handle cases where code was truncated to 32 chars (e.g. "HR002 - Education Fee Recruitmen")
  // while name holds the full string ("HR002 - Education Fee Recruitment")
  if (codeKey.length >= 16 && nameKey.startsWith(codeKey)) {
    return name;
  }

  // Handle auto-generated hash slugs like "HEFR-HRX002EDUCATION-69V70"
  if (isGeneratedSlugCode(code) && name.length > 0) {
    return name;
  }

  return `${code} - ${name}`;
}

/**
 * Builds deduplicated Cost Center filter options strictly aligned with
 * the Cost Centers actually present in the active database transactions.
 * Falls back to masterCostCenters only when all transaction tables are empty.
 */
export function getActiveCostCentersForFilter(
  budget: BudgetRecord[],
  forecast: ForecastRecord[],
  realization: RealizationRecord[],
  masterCostCenters: MasterCostCenter[]
): ActiveCostCenterOption[] {
  const masterByKey = new Map<string, MasterCostCenter>();
  masterCostCenters.forEach(cc => {
    const key = normalizeCostCenterKey(cc.code);
    if (key && !masterByKey.has(key)) {
      masterByKey.set(key, cc);
    }
  });

  const rawTransactionCCs: string[] = [];
  const seenRawKeys = new Set<string>();
  const collect = (rawCC?: string) => {
    const trimmed = (rawCC || '').trim();
    if (!trimmed) return;
    const key = normalizeCostCenterKey(trimmed);
    if (!seenRawKeys.has(key)) {
      seenRawKeys.add(key);
      rawTransactionCCs.push(trimmed);
    }
  };

  budget.forEach(b => collect(b.costCenter));
  forecast.forEach(f => collect(f.costCenter));
  realization.forEach(r => collect(r.costCenter));

  // If no transaction rows exist yet, fall back to deduplicated master list
  if (rawTransactionCCs.length === 0) {
    const fallbackGroups = new Map<string, ActiveCostCenterOption>();
    masterCostCenters.forEach(cc => {
      const code = (cc.code || '').trim();
      if (!code) return;
      const label = formatCostCenterLabel(cc);
      const groupKey = normalizeCostCenterKey(label);
      const rawKey = normalizeCostCenterKey(code);
      const existing = fallbackGroups.get(groupKey);
      if (existing) {
        if (!existing.matchKeys.includes(rawKey)) {
          existing.matchKeys.push(rawKey);
        }
      } else {
        fallbackGroups.set(groupKey, {
          ...cc,
          label,
          matchKeys: [rawKey]
        });
      }
    });
    return Array.from(fallbackGroups.values()).sort((a, b) => a.label.localeCompare(b.label));
  }

  // Group active transaction Cost Centers by normalized display label so case variants
  // or legacy truncated/slugged duplicates collapse into one clean option while matching all rows.
  const activeGroups = new Map<string, ActiveCostCenterOption>();

  rawTransactionCCs.forEach(rawCC => {
    const rawKey = normalizeCostCenterKey(rawCC);
    const meta = masterByKey.get(rawKey);
    const { department: inferredDept, headOfDept: inferredHead } = inferDepartmentFromCC(meta?.name || rawCC);
    const cleanName =
      meta?.name && normalizeCostCenterKey(meta.name) !== `COST CENTER ${rawKey}`
        ? meta.name.trim()
        : rawCC;

    const candidate: MasterCostCenter = {
      code: rawCC,
      name: cleanName,
      department: meta?.department || inferredDept,
      headOfDept: meta?.headOfDept || inferredHead
    };

    const label = formatCostCenterLabel(candidate);
    const groupKey = normalizeCostCenterKey(label);
    const existing = activeGroups.get(groupKey);

    if (existing) {
      if (!existing.matchKeys.includes(rawKey)) {
        existing.matchKeys.push(rawKey);
      }
      // Prefer a non-slug, non-truncated code as the canonical primary value when available
      const existingIsSlugOrShort = isGeneratedSlugCode(existing.code) || existing.code.length < candidate.code.length;
      const currentIsClean = !isGeneratedSlugCode(candidate.code);
      if (existingIsSlugOrShort && currentIsClean) {
        existing.code = candidate.code;
        existing.name = candidate.name;
        existing.label = label;
      }
    } else {
      activeGroups.set(groupKey, {
        ...candidate,
        label,
        matchKeys: [rawKey]
      });
    }
  });

  return Array.from(activeGroups.values()).sort((a, b) => a.label.localeCompare(b.label));
}

export function matchesCostCenterSelection(
  recordCostCenter: string,
  selectedCode: string,
  activeOptions: ActiveCostCenterOption[]
): boolean {
  if (!selectedCode || selectedCode === 'ALL' || selectedCode === 'all') return true;
  const recordKey = normalizeCostCenterKey(recordCostCenter);
  const selectedKey = normalizeCostCenterKey(selectedCode);
  const matchedOption = activeOptions.find(
    opt => normalizeCostCenterKey(opt.code) === selectedKey || opt.matchKeys.includes(selectedKey)
  );
  if (matchedOption) {
    return matchedOption.matchKeys.includes(recordKey);
  }
  return recordKey === selectedKey;
}

/**
 * Reconciles Master Cost Centers and Master Items with database records after loading
 * from Supabase or overwriting local storage: cleans up "Cost Center ..." labels,
 * ensures all transaction keys exist in master data, and prunes unused mock/legacy entries
 * whenever real database transactions are present.
 */
export function reconcileMastersWithDatabase(
  budget: BudgetRecord[],
  forecast: ForecastRecord[],
  realization: RealizationRecord[],
  dbMasterItems: MasterItem[],
  dbCostCenters: MasterCostCenter[],
  legacyDefaultCostCenterCodes: string[] = [],
  legacyDefaultItemCodes: string[] = []
): {
  reconciledCostCenters: MasterCostCenter[];
  reconciledMasterItems: MasterItem[];
} {
  const hasTransactions = budget.length > 0 || forecast.length > 0 || realization.length > 0;
  const usedCCKeys = new Set<string>();
  const usedItemKeys = new Set<string>();

  [...budget, ...forecast, ...realization].forEach(row => {
    if (row.costCenter) usedCCKeys.add(normalizeCostCenterKey(row.costCenter));
    if (row.item) usedItemKeys.add(normalizeCostCenterKey(row.item));
  });

  const legacyCCSet = new Set(legacyDefaultCostCenterCodes.map(normalizeCostCenterKey));
  const legacyItemSet = new Set(legacyDefaultItemCodes.map(normalizeCostCenterKey));

  const cleanedSeedCCs = dbCostCenters
    .filter(cc => {
      const key = normalizeCostCenterKey(cc.code);
      if (!key) return false;
      if (!hasTransactions) return true;
      if (usedCCKeys.has(key)) return true;
      // Remove unused mock defaults or unused auto-generated hash slugs so dropdowns stay synced with DB
      if (legacyCCSet.has(key) || isGeneratedSlugCode(cc.code)) return false;
      return false;
    })
    .map(cc => {
      const key = normalizeCostCenterKey(cc.code);
      const nameKey = normalizeCostCenterKey(cc.name);
      return {
        ...cc,
        name: !cc.name || nameKey === `COST CENTER ${key}` ? cc.code : cc.name
      };
    });

  const cleanedSeedItems = dbMasterItems.filter(it => {
    const key = normalizeCostCenterKey(it.code);
    if (!key) return false;
    if (!hasTransactions) return true;
    if (usedItemKeys.has(key)) return true;
    if (legacyItemSet.has(key)) return false;
    return false;
  });

  const { updatedMasterItems, updatedCostCenters } = extractAndSyncMasterData(
    budget,
    forecast,
    realization,
    cleanedSeedItems,
    cleanedSeedCCs
  );

  return {
    reconciledCostCenters: updatedCostCenters,
    reconciledMasterItems: updatedMasterItems
  };
}
