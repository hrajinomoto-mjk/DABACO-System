import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  BudgetRecord,
  ForecastRecord,
  RealizationRecord,
  MasterCostCenter,
  MasterItem,
  SupabaseConfig,
  UserAccount,
  UserRole
} from '../types';

let cachedClient: SupabaseClient | null = null;
let cachedUrl: string | null = null;
let cachedKey: string | null = null;

// Convert string ID (like 'b-01') into a deterministic valid RFC-4122 v4 UUID
export const SUPABASE_RLS_FIX_SQL = `-- ========================================================
-- PERBAIKAN ROW-LEVEL SECURITY (RLS) DI SUPABASE
-- Mengatasi error: "new row violates row-level security policy"
-- Jalankan skrip ini di SQL Editor dashboard Supabase Anda:
-- ========================================================

-- 1. Matikan pembatasan RLS pada seluruh tabel DABACO (Paling Praktis & Efektif)
ALTER TABLE public.master_cost_center DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_plan DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.forecast DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.realization DISABLE ROW LEVEL SECURITY;

-- 2. Berikan izin akses penuh ke role anon, authenticated, dan service_role
GRANT ALL ON TABLE public.master_cost_center TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.master_items TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.budget_plan TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.forecast TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.realization TO anon, authenticated, service_role;

-- 3. Bersihkan policy lama agar tidak terjadi konflik
DROP POLICY IF EXISTS "Allow all for master_cost_center" ON public.master_cost_center;
DROP POLICY IF EXISTS "Allow access to master cost center" ON public.master_cost_center;
DROP POLICY IF EXISTS "Allow all for master_items" ON public.master_items;
DROP POLICY IF EXISTS "Allow access to master items" ON public.master_items;
DROP POLICY IF EXISTS "Allow all for budget_plan" ON public.budget_plan;
DROP POLICY IF EXISTS "Allow access to budget plan" ON public.budget_plan;
DROP POLICY IF EXISTS "Allow all for forecast" ON public.forecast;
DROP POLICY IF EXISTS "Allow access to forecast" ON public.forecast;
DROP POLICY IF EXISTS "Allow all for realization" ON public.realization;
DROP POLICY IF EXISTS "Allow access to realization" ON public.realization;

-- 4. Kebijakan permisif cadangan (jika suatu saat RLS diaktifkan kembali)
CREATE POLICY "Allow all for master_cost_center" ON public.master_cost_center FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for master_items" ON public.master_items FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for budget_plan" ON public.budget_plan FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for forecast" ON public.forecast FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for realization" ON public.realization FOR ALL TO public USING (true) WITH CHECK (true);`;

export const SUPABASE_ALL_FIX_SQL = `-- ========================================================
-- MASTER ALL-IN-ONE FIX (KAPASITAS KOLOM & ROW-LEVEL SECURITY)
-- Mengatasi "value too long" DAN "violates row-level security policy"
-- Jalankan skrip ini di Supabase SQL Editor:
-- ========================================================

-- 1. Perbesar batas panjang kolom (VARCHAR 128 / 255)
ALTER TABLE public.master_cost_center ALTER COLUMN code TYPE VARCHAR(128);
ALTER TABLE public.master_cost_center ALTER COLUMN name TYPE VARCHAR(255);
ALTER TABLE public.master_cost_center ALTER COLUMN department TYPE VARCHAR(128);

ALTER TABLE public.master_items ALTER COLUMN code TYPE VARCHAR(128);
ALTER TABLE public.master_items ALTER COLUMN name TYPE VARCHAR(255);

ALTER TABLE public.budget_plan ALTER COLUMN cost_center TYPE VARCHAR(128);
ALTER TABLE public.budget_plan ALTER COLUMN item TYPE VARCHAR(128);
ALTER TABLE public.budget_plan ALTER COLUMN month TYPE VARCHAR(32);

ALTER TABLE public.forecast ALTER COLUMN cost_center TYPE VARCHAR(128);
ALTER TABLE public.forecast ALTER COLUMN item TYPE VARCHAR(128);
ALTER TABLE public.forecast ALTER COLUMN month TYPE VARCHAR(32);

ALTER TABLE public.realization ALTER COLUMN cost_center TYPE VARCHAR(128);
ALTER TABLE public.realization ALTER COLUMN item TYPE VARCHAR(128);
ALTER TABLE public.realization ALTER COLUMN month TYPE VARCHAR(32);
ALTER TABLE public.realization ALTER COLUMN banking_reference TYPE VARCHAR(128);

-- 2. Matikan pembatasan RLS & berikan izin simpan penuh
ALTER TABLE public.master_cost_center DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_plan DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.forecast DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.realization DISABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.master_cost_center TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.master_items TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.budget_plan TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.forecast TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.realization TO anon, authenticated, service_role;

-- 3. Bersihkan policy lama
DROP POLICY IF EXISTS "Allow all for master_cost_center" ON public.master_cost_center;
DROP POLICY IF EXISTS "Allow access to master cost center" ON public.master_cost_center;
DROP POLICY IF EXISTS "Allow all for master_items" ON public.master_items;
DROP POLICY IF EXISTS "Allow access to master items" ON public.master_items;
DROP POLICY IF EXISTS "Allow all for budget_plan" ON public.budget_plan;
DROP POLICY IF EXISTS "Allow access to budget plan" ON public.budget_plan;
DROP POLICY IF EXISTS "Allow all for forecast" ON public.forecast;
DROP POLICY IF EXISTS "Allow access to forecast" ON public.forecast;
DROP POLICY IF EXISTS "Allow all for realization" ON public.realization;
DROP POLICY IF EXISTS "Allow access to realization" ON public.realization;

-- 4. Kebijakan permisif cadangan
CREATE POLICY "Allow all for master_cost_center" ON public.master_cost_center FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for master_items" ON public.master_items FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for budget_plan" ON public.budget_plan FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for forecast" ON public.forecast FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for realization" ON public.realization FOR ALL TO public USING (true) WITH CHECK (true);

-- 5. Tabel Manajemen Pengguna Lintas Browser (Edge / Chrome / Semua Perangkat)
CREATE TABLE IF NOT EXISTS public.app_users (
    id VARCHAR(128) PRIMARY KEY,
    username VARCHAR(128) UNIQUE NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    department VARCHAR(128) NOT NULL,
    role VARCHAR(64) NOT NULL DEFAULT 'Staff',
    status VARCHAR(32) NOT NULL DEFAULT 'Active',
    created_at VARCHAR(64) NOT NULL,
    last_login VARCHAR(128),
    password VARCHAR(255),
    avatar_color VARCHAR(64)
);
ALTER TABLE public.app_users DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.app_users TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "Allow all for app_users" ON public.app_users;
CREATE POLICY "Allow all for app_users" ON public.app_users FOR ALL TO public USING (true) WITH CHECK (true);`;

export const SUPABASE_USERS_TABLE_SQL = `-- ========================================================
-- TABEL MANAJEMEN PENGGUNA DABACO (SINKRONISASI LINTAS BROWSER)
-- Jalankan 1x di Supabase SQL Editor agar edit pengguna di Edge
-- langsung otomatis sinkron saat dibuka di Chrome atau perangkat lain
-- ========================================================

CREATE TABLE IF NOT EXISTS public.app_users (
    id VARCHAR(128) PRIMARY KEY,
    username VARCHAR(128) UNIQUE NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    department VARCHAR(128) NOT NULL,
    role VARCHAR(64) NOT NULL DEFAULT 'Staff',
    status VARCHAR(32) NOT NULL DEFAULT 'Active',
    created_at VARCHAR(64) NOT NULL,
    last_login VARCHAR(128),
    password VARCHAR(255),
    avatar_color VARCHAR(64)
);

ALTER TABLE public.app_users DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.app_users TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "Allow all for app_users" ON public.app_users;
CREATE POLICY "Allow all for app_users" ON public.app_users FOR ALL TO public USING (true) WITH CHECK (true);`;

export function ensureUUID(id: string): string {
  if (!id) {
    return '00000000-0000-4000-8000-000000000001';
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return id.toLowerCase();
  }
  
  // Deterministic 32-hex hash based on string content
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < id.length; i++) {
    const ch = id.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const s1 = ((h1 ^ (h1 >>> 16)) >>> 0).toString(16).padStart(8, '0');
  const s2 = ((h2 ^ (h2 >>> 16)) >>> 0).toString(16).padStart(8, '0');
  const s3 = (Math.imul(id.length * 31, 0x1234567) >>> 0).toString(16).padStart(8, '0');
  const s4 = (Math.imul(id.length * 17 + 99, 0x7654321) >>> 0).toString(16).padStart(8, '0');
  const raw = (s1 + s2 + s3 + s4).slice(0, 32);

  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-4${raw.slice(13, 16)}-a${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
}

/**
 * Sanitize & normalize a Supabase Project URL:
 * - Strips accidental quotes/backticks/whitespace from .env copy-paste
 * - Auto-converts Supabase Dashboard URLs (https://supabase.com/dashboard/project/<ref>) to https://<ref>.supabase.co
 * - Auto-prepends https:// if missing
 * - Strips trailing slashes and accidental /rest/v1 suffixes
 */
export function normalizeSupabaseUrl(rawUrl?: string | null): string {
  if (!rawUrl) return '';
  let cleaned = String(rawUrl)
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\s+/g, '');

  if (!cleaned) return '';

  // Auto-convert Supabase Dashboard URL to API Project URL
  const dashboardMatch = cleaned.match(/supabase\.com\/dashboard\/project\/([a-z0-9-]+)/i);
  if (dashboardMatch && dashboardMatch[1]) {
    return `https://${dashboardMatch[1].toLowerCase()}.supabase.co`;
  }

  // Prepend https:// if user pasted bare host like "xyz.supabase.co"
  if (!/^https?:\/\//i.test(cleaned) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }

  try {
    const parsed = new URL(cleaned);
    // Keep only protocol + host (strip /rest/v1 or trailing slashes)
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return cleaned.replace(/\/+$/, '');
  }
}

/**
 * Sanitize a Supabase Public Anon Key:
 * - Removes surrounding quotes and ALL internal whitespace/line breaks
 *   (newlines inside <textarea> cause Chrome/Edge fetch() to fail with TypeError: Failed to fetch)
 */
export function normalizeSupabaseAnonKey(rawKey?: string | null): string {
  if (!rawKey) return '';
  return String(rawKey)
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\s+/g, '');
}

export function normalizeSupabaseConfig(config: SupabaseConfig): SupabaseConfig {
  return {
    ...config,
    projectUrl: normalizeSupabaseUrl(config.projectUrl),
    anonKey: normalizeSupabaseAnonKey(config.anonKey)
  };
}

export function extractSupabaseProjectRef(rawUrl?: string | null): string | null {
  const normalized = normalizeSupabaseUrl(rawUrl);
  const match = normalized.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.(co|in|net)$/i);
  return match ? match[1] : null;
}

export function diagnoseSupabaseConfigIssue(config?: SupabaseConfig | null): string | null {
  if (!config) return 'Kredensial Supabase belum dikonfigurasi.';
  const url = normalizeSupabaseUrl(config.projectUrl);
  const key = normalizeSupabaseAnonKey(config.anonKey);

  if (!url) return 'Project URL Supabase belum diisi.';
  if (!key) return 'Public Anon Key Supabase belum diisi.';

  if (
    url === 'https://your-project.supabase.co' ||
    url.includes('your-project') ||
    url.includes('dabaco-ajinomoto-prod') ||
    key.includes('dabaco_encrypted_signature_demo')
  ) {
    return 'Kredensial masih menggunakan contoh bawaan. Silakan masukkan Project URL & Anon Key asli dari Supabase.';
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'Project URL harus diawali dengan https://';
    }
    if (parsed.hostname.endsWith('.vercel.app') || parsed.hostname === 'vercel.com') {
      return 'URL yang dimasukkan adalah domain Vercel, bukan Project URL Supabase. Gunakan URL berakhiran .supabase.co dari Supabase → Project Settings → API.';
    }
    if (parsed.hostname === 'supabase.com' || parsed.hostname === 'app.supabase.com') {
      return 'URL yang dimasukkan adalah alamat Dashboard Supabase. Gunakan Project URL berformat https://[project-ref].supabase.co.';
    }
  } catch {
    return 'Format Project URL tidak valid. Pastikan berformat https://[project-ref].supabase.co.';
  }

  if (key.length < 30) {
    return 'Public Anon Key terlalu pendek atau terpotong. Salin ulang key lengkap dari Supabase → Project Settings → API.';
  }

  return null;
}

export function isConfigValid(config?: SupabaseConfig | null): boolean {
  return diagnoseSupabaseConfigIssue(config) === null;
}

export function isNetworkFetchError(errOrMsg: unknown): boolean {
  const msg = typeof errOrMsg === 'string'
    ? errOrMsg
    : String((errOrMsg as { message?: string })?.message || errOrMsg || '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('err_name_not_resolved') ||
    lower.includes('err_connection') ||
    lower.includes('fetch failed')
  );
}

export function getSupabaseClient(config?: SupabaseConfig | null): SupabaseClient | null {
  if (!isConfigValid(config)) {
    return null;
  }
  const url = normalizeSupabaseUrl(config!.projectUrl);
  const key = normalizeSupabaseAnonKey(config!.anonKey);

  if (cachedClient && cachedUrl === url && cachedKey === key) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      },
      db: { schema: 'public' }
    });
    cachedUrl = url;
    cachedKey = key;
    return cachedClient;
  } catch (err) {
    console.error('Error creating Supabase client:', err);
    return null;
  }
}

export interface FetchResult {
  success: boolean;
  isEmpty?: boolean;
  error?: string;
  usersTableMissing?: boolean;
  data?: {
    costCenters: MasterCostCenter[];
    masterItems: MasterItem[];
    budget: BudgetRecord[];
    forecast: ForecastRecord[];
    realization: RealizationRecord[];
    users?: UserAccount[];
  };
}

export function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

const mapDbRowToUserAccount = (row: any): UserAccount => ({
  id: String(row.id),
  username: String(row.username || ''),
  displayName: String(row.display_name || row.username || ''),
  email: String(row.email || ''),
  department: String(row.department || 'HR Development'),
  role: (row.role as UserRole) || 'Staff',
  status: row.status === 'Suspended' ? 'Suspended' : 'Active',
  createdAt: String(row.created_at || new Date().toISOString().slice(0, 10)),
  lastLogin: row.last_login ? String(row.last_login) : undefined,
  password: row.password ? String(row.password) : undefined,
  avatarColor: row.avatar_color ? String(row.avatar_color) : 'bg-blue-600'
});

const mapUserAccountToDbRow = (u: UserAccount) => ({
  id: String(u.id),
  username: String(u.username || '').trim().toLowerCase(),
  display_name: String(u.displayName || u.username || '').trim(),
  email: String(u.email || '').trim(),
  department: String(u.department || 'HR Development').trim(),
  role: String(u.role || 'Staff'),
  status: u.status === 'Suspended' ? 'Suspended' : 'Active',
  created_at: String(u.createdAt || new Date().toISOString().slice(0, 10)),
  last_login: u.lastLogin ? String(u.lastLogin) : null,
  password: u.password ? String(u.password) : null,
  avatar_color: u.avatarColor ? String(u.avatarColor) : 'bg-blue-600'
});

export async function fetchDatabaseFromSupabase(config: SupabaseConfig): Promise<FetchResult> {
  const client = getSupabaseClient(config);
  if (!client) {
    return {
      success: false,
      error: 'Konfigurasi Supabase belum valid (URL atau Anon Key tidak valid).'
    };
  }

  try {
    const fetchAllRows = async (
      table: string,
      orderColumn: string,
      ascending: boolean,
      optional = false
    ): Promise<{ data: any[]; error: any }> => {
      const pageSize = 1000;
      const allRows: any[] = [];
      let from = 0;

      while (true) {
        const { data, error } = await client
          .from(table)
          .select('*')
          .order(orderColumn, { ascending })
          .range(from, from + pageSize - 1);

        if (error) {
          if (optional) return { data: [], error };
          return { data: [], error };
        }

        const chunk = Array.isArray(data) ? data : [];
        allRows.push(...chunk);

        if (chunk.length < pageSize) {
          break;
        }
        from += pageSize;
      }

      return { data: allRows, error: null };
    };

    // Fetch all tables in parallel (paginated beyond 1,000 rows, including app_users with graceful fallback)
    const [
      costCentersRes,
      masterItemsRes,
      budgetRes,
      forecastRes,
      realizationRes,
      usersRes
    ] = await Promise.all([
      fetchAllRows('master_cost_center', 'code', true),
      fetchAllRows('master_items', 'code', true),
      fetchAllRows('budget_plan', 'created_at', true),
      fetchAllRows('forecast', 'created_at', true),
      fetchAllRows('realization', 'tanggal', false),
      fetchAllRows('app_users', 'created_at', true, true)
    ]);

    // Check for schema or connection errors on core financial tables
    if (costCentersRes.error) {
      throw new Error(`Tabel master_cost_center: ${costCentersRes.error.message}`);
    }
    if (masterItemsRes.error) {
      throw new Error(`Tabel master_items: ${masterItemsRes.error.message}`);
    }
    if (budgetRes.error) {
      throw new Error(`Tabel budget_plan: ${budgetRes.error.message}`);
    }
    if (forecastRes.error) {
      throw new Error(`Tabel forecast: ${forecastRes.error.message}`);
    }
    if (realizationRes.error) {
      throw new Error(`Tabel realization: ${realizationRes.error.message}`);
    }

    const usersTableMissing = isMissingTableError(usersRes.error);
    const rawUsers = !usersRes.error && Array.isArray(usersRes.data) ? usersRes.data : [];
    const users: UserAccount[] | undefined = usersTableMissing
      ? undefined
      : rawUsers.map(mapDbRowToUserAccount);

    const rawCostCenters = costCentersRes.data || [];
    const rawMasterItems = masterItemsRes.data || [];
    const rawBudget = budgetRes.data || [];
    const rawForecast = forecastRes.data || [];
    const rawRealization = realizationRes.data || [];

    const totalRows = rawCostCenters.length + rawMasterItems.length + rawBudget.length + rawForecast.length + rawRealization.length;
    if (totalRows === 0) {
      return {
        success: true,
        isEmpty: true,
        usersTableMissing,
        data: {
          costCenters: [],
          masterItems: [],
          budget: [],
          forecast: [],
          realization: [],
          users
        }
      };
    }

    // Map database snake_case columns back to application models
    const costCenters: MasterCostCenter[] = rawCostCenters.map(row => ({
      code: row.code,
      name: row.name,
      department: row.department,
      headOfDept: row.head_of_dept || ''
    }));

    const masterItems: MasterItem[] = rawMasterItems.map(row => ({
      code: row.code,
      name: row.name,
      category: row.category,
      status: (row.status === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive'
    }));

    const budget: BudgetRecord[] = rawBudget.map(row => ({
      id: String(row.id),
      year: Number(row.year),
      month: String(row.month),
      costCenter: String(row.cost_center),
      item: String(row.item),
      amount: Number(row.amount || 0),
      createdAt: row.created_at
    }));

    const forecast: ForecastRecord[] = rawForecast.map(row => ({
      id: String(row.id),
      year: Number(row.year),
      month: String(row.month),
      costCenter: String(row.cost_center),
      item: String(row.item),
      amount: Number(row.amount || 0),
      createdAt: row.created_at
    }));

    const realization: RealizationRecord[] = rawRealization.map(row => ({
      id: String(row.id),
      tanggal: String(row.tanggal),
      year: Number(row.year),
      month: String(row.month),
      costCenter: String(row.cost_center),
      item: String(row.item),
      amount: Number(row.amount || 0),
      keterangan: String(row.keterangan || ''),
      encryptedNote: row.encrypted_note || undefined,
      bankingReference: row.banking_reference || undefined,
      reconciled: Boolean(row.reconciled)
    }));

    return {
      success: true,
      isEmpty: false,
      usersTableMissing,
      data: {
        costCenters,
        masterItems,
        budget,
        forecast,
        realization,
        users
      }
    };
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    const isNetwork = errMsg.includes('Failed to fetch') || errMsg.includes('NetworkError') || errMsg.includes('TypeError');
    return {
      success: false,
      error: isNetwork
        ? 'Server Supabase tidak dapat dijangkau. Periksa kembali Project URL dan Anon Key di tab Supabase Backend.'
        : `Gagal memuat data dari Supabase: ${errMsg}`
    };
  }
}

export interface PushOptions {
  mode?: 'append' | 'overwrite'; // 'append' = upsert/add without deleting; 'overwrite' = clean tables first
  replaceMasters?: boolean; // Only delete master_items / master_cost_center when replacing full dataset
  tables?: {
    costCenters?: boolean;
    masterItems?: boolean;
    budget?: boolean;
    forecast?: boolean;
    realization?: boolean;
  };
}

export interface PushResult {
  success: boolean;
  error?: string;
  isRlsError?: boolean;
  isNetworkError?: boolean;
  usersTableMissing?: boolean;
  diagnosticType?: 'ok' | 'config_invalid' | 'network_or_paused' | 'auth_invalid' | 'rls_blocked' | 'unknown';
  modeUsed?: 'append' | 'overwrite';
  counts?: {
    costCenters: number;
    masterItems: number;
    budget: number;
    forecast: number;
    realization: number;
    users?: number;
  };
}

export interface SupabaseTableCounts {
  costCenters: number;
  masterItems: number;
  budget: number;
  forecast: number;
  realization: number;
}

export async function fetchDatabaseCountsFromSupabase(
  config: SupabaseConfig
): Promise<{ success: boolean; counts?: SupabaseTableCounts; error?: string }> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Koneksi Supabase belum dikonfigurasi.' };
  }

  try {
    const [ccRes, itRes, bRes, fRes, rRes] = await Promise.all([
      client.from('master_cost_center').select('*', { count: 'exact', head: true }),
      client.from('master_items').select('*', { count: 'exact', head: true }),
      client.from('budget_plan').select('*', { count: 'exact', head: true }),
      client.from('forecast').select('*', { count: 'exact', head: true }),
      client.from('realization').select('*', { count: 'exact', head: true })
    ]);

    return {
      success: true,
      counts: {
        costCenters: ccRes.count ?? 0,
        masterItems: itRes.count ?? 0,
        budget: bRes.count ?? 0,
        forecast: fRes.count ?? 0,
        realization: rRes.count ?? 0
      }
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Gagal mengambil jumlah data dari Supabase.'
    };
  }
}

export async function clearDatabaseTablesInSupabase(
  config: SupabaseConfig,
  tables: {
    realization?: boolean;
    forecast?: boolean;
    budget?: boolean;
    masterItems?: boolean;
    costCenters?: boolean;
  },
  onProgress?: (step: string) => void
): Promise<{ success: boolean; error?: string; cleared: string[] }> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Koneksi Supabase belum dikonfigurasi.', cleared: [] };
  }

  const cleared: string[] = [];
  try {
    // Foreign key safety: delete transactions first, then master tables
    if (tables.realization) {
      onProgress?.('Mengosongkan tabel Realization...');
      const { error } = await client
        .from('realization')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) throw new Error(`Gagal mengosongkan realization: ${error.message}`);
      cleared.push('Realization');
    }

    if (tables.forecast) {
      onProgress?.('Mengosongkan tabel Forecast...');
      const { error } = await client
        .from('forecast')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) throw new Error(`Gagal mengosongkan forecast: ${error.message}`);
      cleared.push('Forecast');
    }

    if (tables.budget) {
      onProgress?.('Mengosongkan tabel Budget Plan...');
      const { error } = await client
        .from('budget_plan')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) throw new Error(`Gagal mengosongkan budget_plan: ${error.message}`);
      cleared.push('Budget Plan');
    }

    if (tables.masterItems) {
      onProgress?.('Mengosongkan tabel Master Items...');
      const { error } = await client
        .from('master_items')
        .delete()
        .neq('code', '__NON_EXISTING_CODE__');
      if (error) throw new Error(`Gagal mengosongkan master_items: ${error.message}`);
      cleared.push('Master Items');
    }

    if (tables.costCenters) {
      onProgress?.('Mengosongkan tabel Master Cost Center...');
      const { error } = await client
        .from('master_cost_center')
        .delete()
        .neq('code', '__NON_EXISTING_CODE__');
      if (error) throw new Error(`Gagal mengosongkan master_cost_center: ${error.message}`);
      cleared.push('Master Cost Center');
    }

    onProgress?.('Tabel berhasil dikosongkan!');
    return { success: true, cleared };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Gagal mengosongkan tabel di Supabase.',
      cleared
    };
  }
}

export async function pushDatabaseToSupabase(
  data: {
    costCenters: MasterCostCenter[];
    masterItems: MasterItem[];
    budget: BudgetRecord[];
    forecast: ForecastRecord[];
    realization: RealizationRecord[];
    users?: UserAccount[];
  },
  config: SupabaseConfig,
  onProgress?: (step: string) => void,
  options?: PushOptions
): Promise<PushResult> {
  const configIssue = diagnoseSupabaseConfigIssue(config);
  const client = getSupabaseClient(config);
  if (!client || configIssue) {
    return {
      success: false,
      diagnosticType: 'config_invalid',
      error: configIssue || 'Koneksi Supabase belum dikonfigurasi atau URL/Key tidak valid.'
    };
  }

  try {
    // 1. Prepare cost centers with exact case-insensitive lookup (up to 128 chars for VARCHAR(128) schema)
    onProgress?.('Menyiapkan Master Cost Center...');
    const codeLookup = new Map<string, string>(); // normalized identifier -> canonical safeCode
    const resolvedCostCenterMap = new Map<string, MasterCostCenter>();
    const normalizeLookupKey = (val: string) => val.trim().replace(/\s+/g, ' ').toLowerCase();

    // Register known master cost centers first
    data.costCenters.forEach(cc => {
      const rawCode = (cc.code || '').trim();
      const safeCode = (rawCode.length > 128 ? rawCode.slice(0, 128) : rawCode) || 'CC001';
      const rawName = (cc.name || '').trim();
      const cleanName =
        !rawName || normalizeLookupKey(rawName) === `cost center ${normalizeLookupKey(safeCode)}`
          ? safeCode
          : rawName;
      const safeName = cleanName.slice(0, 255);
      const safeDept = (cc.department || 'HR & GA Department').trim().slice(0, 128);
      const safeHead = cc.headOfDept ? cc.headOfDept.trim().slice(0, 128) : null;

      codeLookup.set(normalizeLookupKey(rawCode), safeCode);
      if (cleanName && normalizeLookupKey(cleanName) !== normalizeLookupKey(rawCode)) {
        codeLookup.set(normalizeLookupKey(cleanName), safeCode);
      }

      if (!resolvedCostCenterMap.has(normalizeLookupKey(safeCode))) {
        resolvedCostCenterMap.set(normalizeLookupKey(safeCode), {
          code: safeCode,
          name: safeName,
          department: safeDept,
          headOfDept: safeHead || undefined
        });
      }
    });

    // Helper to resolve any cost center string into a valid <= 128 char code without artificial truncation
    const resolveSafeCostCenter = (rawCC: string): string => {
      if (!rawCC || !rawCC.trim()) return 'HR001';
      const trimmed = rawCC.trim();
      const lower = normalizeLookupKey(trimmed);

      // Check exact case-insensitive match
      if (codeLookup.has(lower)) {
        return codeLookup.get(lower)!;
      }

      // If code is within 128 chars, use it directly without "Cost Center " prefix fabrication
      if (trimmed.length <= 128) {
        codeLookup.set(lower, trimmed);
        if (!resolvedCostCenterMap.has(lower)) {
          resolvedCostCenterMap.set(lower, {
            code: trimmed,
            name: trimmed.slice(0, 255),
            department: 'HR & GA Department',
            headOfDept: 'Manager'
          });
        }
        return trimmed;
      }

      // Fallback only when exceeding 128 characters
      const safeCode = trimmed.slice(0, 128);
      codeLookup.set(lower, safeCode);
      if (!resolvedCostCenterMap.has(normalizeLookupKey(safeCode))) {
        resolvedCostCenterMap.set(normalizeLookupKey(safeCode), {
          code: safeCode,
          name: trimmed.slice(0, 255),
          department: 'HR & GA Department',
          headOfDept: 'Manager'
        });
      }
      return safeCode;
    };

    // 2. Prepare master items with exact case-insensitive lookup (max 128 chars for VARCHAR(128) schema)
    onProgress?.('Menyiapkan Master Items & Biaya...');
    const itemLookup = new Map<string, string>();
    const resolvedItemMap = new Map<string, MasterItem>();

    data.masterItems.forEach(it => {
      const rawCode = (it.code || '').trim();
      const safeCode = (rawCode.length > 128 ? rawCode.slice(0, 128) : rawCode) || 'ITEM001';
      const safeName = (it.name || safeCode).trim().slice(0, 255);
      const safeCategory = (it.category || 'Operasional').trim().slice(0, 128);
      const safeStatus = (it.status === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive';

      itemLookup.set(normalizeLookupKey(rawCode), safeCode);
      if (it.name) itemLookup.set(normalizeLookupKey(it.name), safeCode);

      if (!resolvedItemMap.has(normalizeLookupKey(safeCode))) {
        resolvedItemMap.set(normalizeLookupKey(safeCode), {
          code: safeCode,
          name: safeName,
          category: safeCategory,
          status: safeStatus
        });
      }
    });

    const resolveSafeItem = (rawItem: string): string => {
      if (!rawItem || !rawItem.trim()) return 'HR001EDUCATIONFEETRAINING';
      const trimmed = rawItem.trim();
      const lower = normalizeLookupKey(trimmed);

      if (itemLookup.has(lower)) {
        return itemLookup.get(lower)!;
      }

      const safeCode = trimmed.slice(0, 128);
      itemLookup.set(lower, safeCode);
      if (!resolvedItemMap.has(normalizeLookupKey(safeCode))) {
        resolvedItemMap.set(normalizeLookupKey(safeCode), {
          code: safeCode,
          name: trimmed.slice(0, 255),
          category: 'Operasional',
          status: 'Active'
        });
      }
      return safeCode;
    };

    // Helper for safe month string (max 8 characters, e.g. "Sep" instead of "September")
    const resolveSafeMonth = (rawMonth: string): string => {
      if (!rawMonth) return 'Jan';
      const m = String(rawMonth).trim().toLowerCase();
      if (m.startsWith('jan')) return 'Jan';
      if (m.startsWith('feb')) return 'Feb';
      if (m.startsWith('mar')) return 'Mar';
      if (m.startsWith('apr')) return 'Apr';
      if (m.startsWith('may') || m.startsWith('mei')) return 'May';
      if (m.startsWith('jun')) return 'Jun';
      if (m.startsWith('jul')) return 'Jul';
      if (m.startsWith('aug') || m.startsWith('agu')) return 'Aug';
      if (m.startsWith('sep')) return 'Sep';
      if (m.startsWith('oct') || m.startsWith('okt')) return 'Oct';
      if (m.startsWith('nov')) return 'Nov';
      if (m.startsWith('dec') || m.startsWith('des')) return 'Dec';
      return String(rawMonth).trim().slice(0, 8);
    };

    // Pre-resolve all foreign keys from dataset rows so missing master rows are created first
    data.budget.forEach(b => {
      resolveSafeCostCenter(b.costCenter);
      resolveSafeItem(b.item);
    });
    data.forecast.forEach(f => {
      resolveSafeCostCenter(f.costCenter);
      resolveSafeItem(f.item);
    });
    data.realization.forEach(r => {
      resolveSafeCostCenter(r.costCenter);
      resolveSafeItem(r.item);
    });

    const selectedTables = {
      costCenters: options?.tables?.costCenters !== false,
      masterItems: options?.tables?.masterItems !== false,
      budget: options?.tables?.budget !== false,
      forecast: options?.tables?.forecast !== false,
      realization: options?.tables?.realization !== false
    };

    const wrapTableError = (table: string, err: any): Error => {
      const rawMsg = err?.message || String(err);
      if (isNetworkFetchError(rawMsg)) {
        return new Error(`Gagal menghubungi server Supabase pada tabel ${table} (Failed to fetch). Pastikan proyek Supabase aktif (tidak Paused), Project URL benar, dan jaringan tidak memblokir *.supabase.co.`);
      }
      if (rawMsg.toLowerCase().includes('violates row-level security policy') || rawMsg.toLowerCase().includes('row-level security')) {
        return new Error(`Gagal push ${table}: new row violates row-level security policy for table "${table}". Database Supabase Anda memblokir izin simpan karena pembatasan Row-Level Security (RLS).`);
      }
      if (rawMsg.toLowerCase().includes('value too long for type character varying')) {
        return new Error(`Gagal push ${table}: Kolom di database Supabase masih menggunakan batas karakter lama (VARCHAR 32). Jalankan skrip Master All-In-One Fix di menu Database Supabase agar kapasitas kolom diperbesar ke VARCHAR(128).`);
      }
      return new Error(`Gagal push ${table}: ${rawMsg}`);
    };

    // Chunked upsert with 1 automatic retry for transient cold-start / network blips
    const upsertInChunks = async (
      table: string,
      rows: Record<string, any>[],
      onConflict: string,
      chunkSize = 200
    ) => {
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        let attempt = 0;
        while (attempt < 2) {
          const { error } = await client.from(table).upsert(chunk, { onConflict });
          if (!error) break;
          if (attempt === 0 && isNetworkFetchError(error.message)) {
            attempt++;
            await new Promise((resolve) => setTimeout(resolve, 600));
            continue;
          }
          throw wrapTableError(table, error);
        }
      }
    };

    // If Overwrite mode is chosen: delete existing records from chosen tables first (in reverse dependency order)
    if (options?.mode === 'overwrite') {
      onProgress?.('Membersihkan data lama di Supabase (Mode Replace / Menimpa)...');
      if (selectedTables.realization) {
        const { error } = await client
          .from('realization')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        if (error) throw wrapTableError('realization (delete)', error);
      }
      if (selectedTables.forecast) {
        const { error } = await client
          .from('forecast')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        if (error) throw wrapTableError('forecast (delete)', error);
      }
      if (selectedTables.budget) {
        const { error } = await client
          .from('budget_plan')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        if (error) throw wrapTableError('budget_plan (delete)', error);
      }
      // Only delete master tables if explicitly requested OR all 3 transaction tables are being replaced (prevents FK violation)
      const safeToDeleteMasters =
        options.replaceMasters === true ||
        (selectedTables.budget && selectedTables.forecast && selectedTables.realization && options.replaceMasters !== false);

      if (safeToDeleteMasters && selectedTables.masterItems) {
        const { error } = await client
          .from('master_items')
          .delete()
          .neq('code', '__NON_EXISTING_CODE__');
        if (error) throw wrapTableError('master_items (delete)', error);
      }
      if (safeToDeleteMasters && selectedTables.costCenters) {
        const { error } = await client
          .from('master_cost_center')
          .delete()
          .neq('code', '__NON_EXISTING_CODE__');
        if (error) throw wrapTableError('master_cost_center (delete)', error);
      }
    }

    // Upload cost centers
    const costCenterRows = Array.from(resolvedCostCenterMap.values()).map(cc => ({
      code: cc.code.slice(0, 128),
      name: cc.name.slice(0, 255),
      department: cc.department.slice(0, 128),
      head_of_dept: cc.headOfDept ? cc.headOfDept.slice(0, 128) : null
    }));

    if (selectedTables.costCenters && costCenterRows.length > 0) {
      onProgress?.('Mengunggah Master Cost Center...');
      await upsertInChunks('master_cost_center', costCenterRows, 'code');
    }

    // Upload master items
    const itemRows = Array.from(resolvedItemMap.values()).map(it => ({
      code: it.code.slice(0, 128),
      name: it.name.slice(0, 255),
      category: it.category.slice(0, 128),
      status: it.status || 'Active'
    }));

    if (selectedTables.masterItems && itemRows.length > 0) {
      onProgress?.('Mengunggah Master Items & Biaya...');
      await upsertInChunks('master_items', itemRows, 'code');
    }

    // 3. Push Budget Plan
    const budgetRows = data.budget.map(b => ({
      id: ensureUUID(b.id),
      year: Number(b.year) || 2026,
      month: resolveSafeMonth(b.month),
      cost_center: resolveSafeCostCenter(b.costCenter),
      item: resolveSafeItem(b.item),
      amount: Number(b.amount) || 0
    }));

    if (selectedTables.budget && budgetRows.length > 0) {
      onProgress?.('Mengunggah data Rencana Anggaran (Budget Plan)...');
      await upsertInChunks('budget_plan', budgetRows, 'id');
    }

    // 4. Push Forecast
    const forecastRows = data.forecast.map(f => ({
      id: ensureUUID(f.id),
      year: Number(f.year) || 2026,
      month: resolveSafeMonth(f.month),
      cost_center: resolveSafeCostCenter(f.costCenter),
      item: resolveSafeItem(f.item),
      amount: Number(f.amount) || 0
    }));

    if (selectedTables.forecast && forecastRows.length > 0) {
      onProgress?.('Mengunggah data Proyeksi Anggaran (Forecast)...');
      await upsertInChunks('forecast', forecastRows, 'id');
    }

    // 5. Push Realization
    const realizationRows = data.realization.map(r => ({
      id: ensureUUID(r.id),
      tanggal: (r.tanggal && r.tanggal.length >= 10) ? r.tanggal.slice(0, 10) : new Date().toISOString().slice(0, 10),
      year: Number(r.year) || 2026,
      month: resolveSafeMonth(r.month),
      cost_center: resolveSafeCostCenter(r.costCenter),
      item: resolveSafeItem(r.item),
      amount: Number(r.amount) || 0,
      keterangan: r.keterangan ? String(r.keterangan).trim() : '',
      encrypted_note: r.encryptedNote || null,
      banking_reference: r.bankingReference ? String(r.bankingReference).trim().slice(0, 64) : null,
      reconciled: Boolean(r.reconciled)
    }));

    if (selectedTables.realization && realizationRows.length > 0) {
      onProgress?.('Mengunggah data Realisasi Transaksi Kas...');
      await upsertInChunks('realization', realizationRows, 'id');
    }

    // 6. Push App Users (gracefully skips if app_users table hasn't been created yet)
    let usersSynced = 0;
    let usersTableMissing = false;
    if (Array.isArray(data.users) && data.users.length > 0) {
      onProgress?.('Menyinkronkan data Manajemen Pengguna...');
      const userRows = data.users.map(mapUserAccountToDbRow);
      const { error: usersErr } = await client.from('app_users').upsert(userRows, { onConflict: 'id' });
      if (usersErr) {
        if (isMissingTableError(usersErr)) {
          usersTableMissing = true;
        } else {
          console.warn('Warning syncing app_users during push:', usersErr.message);
        }
      } else {
        usersSynced = userRows.length;
      }
    }

    onProgress?.('Sinkronisasi Supabase selesai!');
    return {
      success: true,
      diagnosticType: 'ok',
      usersTableMissing,
      modeUsed: options?.mode || 'append',
      counts: {
        costCenters: selectedTables.costCenters ? costCenterRows.length : 0,
        masterItems: selectedTables.masterItems ? itemRows.length : 0,
        budget: selectedTables.budget ? budgetRows.length : 0,
        forecast: selectedTables.forecast ? forecastRows.length : 0,
        realization: selectedTables.realization ? realizationRows.length : 0,
        users: usersSynced
      }
    };
  } catch (err: any) {
    console.error('Failed to push to Supabase:', err);
    const rawMsg = err?.message || 'Terjadi kesalahan saat mengunggah data ke Supabase.';
    const lower = rawMsg.toLowerCase();
    const isRls = lower.includes('violates row-level security policy') || lower.includes('row-level security');
    const isNetwork = isNetworkFetchError(rawMsg);
    const isAuth = lower.includes('invalid api key') || lower.includes('jwt') || lower.includes('unauthorized');
    return {
      success: false,
      error: rawMsg,
      isRlsError: isRls,
      isNetworkError: isNetwork,
      diagnosticType: isRls
        ? 'rls_blocked'
        : isNetwork
        ? 'network_or_paused'
        : isAuth
        ? 'auth_invalid'
        : 'unknown'
    };
  }
}

export interface ConnectionTestResult {
  success: boolean;
  latencyMs?: number;
  message?: string;
  normalizedUrl?: string;
  diagnosticType?: 'ok' | 'schema_missing' | 'config_invalid' | 'network_or_paused' | 'auth_invalid' | 'rls_blocked' | 'unknown';
}

export async function testSupabaseConnection(config: SupabaseConfig): Promise<ConnectionTestResult> {
  const startTime = performance.now();
  const normalizedUrl = normalizeSupabaseUrl(config.projectUrl);
  const configIssue = diagnoseSupabaseConfigIssue(config);
  const client = getSupabaseClient(config);

  if (!client || configIssue) {
    return {
      success: false,
      normalizedUrl,
      diagnosticType: 'config_invalid',
      message: configIssue || 'Project URL atau Public Anon Key belum valid. Pastikan format URL https://[ref].supabase.co.'
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      success: false,
      normalizedUrl,
      diagnosticType: 'network_or_paused',
      message: 'Browser sedang offline. Periksa koneksi internet Anda lalu coba uji koneksi kembali.'
    };
  }

  try {
    const { error } = await client.from('master_cost_center').select('code').limit(1);
    const latencyMs = Math.round(performance.now() - startTime);

    if (error) {
      const errMsg = error.message || '';
      const lower = errMsg.toLowerCase();

      // Table doesn't exist yet, but server & API key are reachable and valid
      if (error.code === '42P01' || lower.includes('does not exist') || lower.includes('could not find the table')) {
        return {
          success: true,
          latencyMs,
          normalizedUrl,
          diagnosticType: 'schema_missing',
          message: 'Terhubung ke Supabase! Catatan: Tabel database belum dibuat. Silakan jalankan DABACO SQL Schema terlebih dahulu di SQL Editor Supabase.'
        };
      }

      // Network failure / Paused project / Firewall / DNS error (Supabase JS wraps Failed to fetch inside error.message)
      if (isNetworkFetchError(errMsg)) {
        return {
          success: false,
          latencyMs,
          normalizedUrl,
          diagnosticType: 'network_or_paused',
          message: `Server Supabase (${normalizedUrl}) tidak dapat dijangkau (Failed to fetch). Proyek Supabase kemungkinan sedang Paused (dijeda), Project URL salah ketik, atau jaringan/firewall memblokir *.supabase.co.`
        };
      }

      // Invalid API Key / JWT
      if (lower.includes('invalid api key') || lower.includes('jwt') || error.code === 'PGRST301') {
        return {
          success: false,
          latencyMs,
          normalizedUrl,
          diagnosticType: 'auth_invalid',
          message: `Public Anon Key ditolak oleh Supabase (${errMsg}). Salin ulang anon/public key dari Project Settings → API.`
        };
      }

      if (lower.includes('row-level security') || error.code === '42501') {
        return {
          success: false,
          latencyMs,
          normalizedUrl,
          diagnosticType: 'rls_blocked',
          message: `Akses tabel diblokir oleh Row-Level Security (RLS): ${errMsg}. Jalankan skrip perbaikan RLS di tab DABACO SQL Schema.`
        };
      }

      return {
        success: false,
        latencyMs,
        normalizedUrl,
        diagnosticType: 'unknown',
        message: `Koneksi ditolak: ${errMsg} (Code: ${error.code || 'UNKNOWN'})`
      };
    }

    return {
      success: true,
      latencyMs,
      normalizedUrl,
      diagnosticType: 'ok',
      message: `Koneksi Supabase Sukses! Latensi ${latencyMs}ms. Endpoint ${normalizedUrl} & otorisasi API terverifikasi aktif.`
    };
  } catch (err: any) {
    const errMsg = err?.message || 'Gagal menghubungi server Supabase.';
    const isNet = isNetworkFetchError(errMsg);
    return {
      success: false,
      normalizedUrl,
      diagnosticType: isNet ? 'network_or_paused' : 'unknown',
      message: isNet
        ? `Server Supabase (${normalizedUrl}) tidak dapat dijangkau (Failed to fetch). Proyek Supabase kemungkinan sedang Paused (dijeda), Project URL salah, atau jaringan memblokir *.supabase.co.`
        : errMsg
    };
  }
}

// ============================================================================
// REAL-TIME CROSS-BROWSER CLOUD SYNC HELPERS (USERS & SINGLE-RECORD CRUD)
// ============================================================================

export interface UsersSyncResult {
  success: boolean;
  users?: UserAccount[];
  tableMissing?: boolean;
  error?: string;
}

export async function fetchUsersFromSupabase(config: SupabaseConfig): Promise<UsersSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Koneksi Supabase belum dikonfigurasi.' };
  }
  try {
    const { data, error } = await client
      .from('app_users')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) {
      if (isMissingTableError(error)) {
        return { success: false, tableMissing: true, error: 'Tabel app_users belum dibuat di Supabase.' };
      }
      return { success: false, error: error.message };
    }
    return {
      success: true,
      users: (data || []).map(mapDbRowToUserAccount)
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal memuat data pengguna dari Supabase.' };
  }
}

export async function upsertUserToSupabase(
  userAccount: UserAccount,
  config: SupabaseConfig
): Promise<UsersSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Koneksi Supabase belum dikonfigurasi.' };
  }
  try {
    const { error } = await client
      .from('app_users')
      .upsert([mapUserAccountToDbRow(userAccount)], { onConflict: 'id' });
    if (error) {
      if (isMissingTableError(error)) {
        return { success: false, tableMissing: true, error: 'Tabel app_users belum dibuat di Supabase.' };
      }
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal menyimpan data pengguna ke Supabase.' };
  }
}

export async function deleteUserFromSupabase(
  userId: string,
  config: SupabaseConfig
): Promise<UsersSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Koneksi Supabase belum dikonfigurasi.' };
  }
  try {
    const { error } = await client.from('app_users').delete().eq('id', userId);
    if (error) {
      if (isMissingTableError(error)) {
        return { success: false, tableMissing: true, error: 'Tabel app_users belum dibuat di Supabase.' };
      }
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal menghapus data pengguna dari Supabase.' };
  }
}

export async function syncUsersToSupabase(
  users: UserAccount[],
  config: SupabaseConfig
): Promise<UsersSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Koneksi Supabase belum dikonfigurasi.' };
  }
  try {
    const rows = users.map(mapUserAccountToDbRow);
    if (rows.length > 0) {
      const { error } = await client.from('app_users').upsert(rows, { onConflict: 'id' });
      if (error) {
        if (isMissingTableError(error)) {
          return { success: false, tableMissing: true, error: 'Tabel app_users belum dibuat di Supabase.' };
        }
        return { success: false, error: error.message };
      }
    }
    // Fetch back authoritative cloud list so deletions/updates from other browsers are merged
    const { data, error: fetchErr } = await client
      .from('app_users')
      .select('*')
      .order('created_at', { ascending: true });
    if (fetchErr) {
      return { success: true, users };
    }
    return {
      success: true,
      users: (data || []).map(mapDbRowToUserAccount)
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal menyinkronkan pengguna ke Supabase.' };
  }
}

export interface RecordSyncResult {
  success: boolean;
  error?: string;
}

export async function upsertCostCenterToSupabase(
  cc: MasterCostCenter,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('master_cost_center').upsert(
      [
        {
          code: (cc.code || '').trim().slice(0, 128),
          name: (cc.name || cc.code || '').trim().slice(0, 255),
          department: (cc.department || 'HR Development').trim().slice(0, 128),
          head_of_dept: (cc.headOfDept || '').trim().slice(0, 128)
        }
      ],
      { onConflict: 'code' }
    );
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function deleteCostCenterFromSupabase(
  code: string,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('master_cost_center').delete().eq('code', code);
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function upsertMasterItemToSupabase(
  item: MasterItem,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('master_items').upsert(
      [
        {
          code: (item.code || '').trim().slice(0, 128),
          name: (item.name || item.code || '').trim().slice(0, 255),
          category: (item.category || 'Lainnya').trim().slice(0, 128),
          status: item.status === 'Inactive' ? 'Inactive' : 'Active'
        }
      ],
      { onConflict: 'code' }
    );
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function deleteMasterItemFromSupabase(
  code: string,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('master_items').delete().eq('code', code);
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function upsertBudgetToSupabase(
  record: BudgetRecord,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('budget_plan').upsert(
      [
        {
          id: ensureUUID(record.id),
          year: Number(record.year) || 2026,
          month: String(record.month || 'Apr').trim().slice(0, 32),
          cost_center: String(record.costCenter || '').trim().slice(0, 128),
          item: String(record.item || '').trim().slice(0, 128),
          amount: Number(record.amount) || 0
        }
      ],
      { onConflict: 'id' }
    );
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function deleteBudgetFromSupabase(
  id: string,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('budget_plan').delete().eq('id', ensureUUID(id));
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function upsertForecastToSupabase(
  record: ForecastRecord,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('forecast').upsert(
      [
        {
          id: ensureUUID(record.id),
          year: Number(record.year) || 2026,
          month: String(record.month || 'Apr').trim().slice(0, 32),
          cost_center: String(record.costCenter || '').trim().slice(0, 128),
          item: String(record.item || '').trim().slice(0, 128),
          amount: Number(record.amount) || 0
        }
      ],
      { onConflict: 'id' }
    );
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function deleteForecastFromSupabase(
  id: string,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('forecast').delete().eq('id', ensureUUID(id));
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function upsertRealizationToSupabase(
  record: RealizationRecord,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('realization').upsert(
      [
        {
          id: ensureUUID(record.id),
          tanggal:
            record.tanggal && record.tanggal.length >= 10
              ? record.tanggal.slice(0, 10)
              : new Date().toISOString().slice(0, 10),
          year: Number(record.year) || 2026,
          month: String(record.month || 'Apr').trim().slice(0, 32),
          cost_center: String(record.costCenter || '').trim().slice(0, 128),
          item: String(record.item || '').trim().slice(0, 128),
          amount: Number(record.amount) || 0,
          keterangan: record.keterangan ? String(record.keterangan).trim() : '',
          encrypted_note: record.encryptedNote || null,
          banking_reference: record.bankingReference ? String(record.bankingReference).trim().slice(0, 64) : null,
          reconciled: Boolean(record.reconciled)
        }
      ],
      { onConflict: 'id' }
    );
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}

export async function deleteRealizationFromSupabase(
  id: string,
  config: SupabaseConfig
): Promise<RecordSyncResult> {
  const client = getSupabaseClient(config);
  if (!client) return { success: false, error: 'Unconfigured' };
  try {
    const { error } = await client.from('realization').delete().eq('id', ensureUUID(id));
    return error ? { success: false, error: error.message } : { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Sync error' };
  }
}
