import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Wallet,
  TrendingUp,
  ReceiptText,
  BarChart3,
  FileSpreadsheet,
  Mail,
  Users,
  Database,
  Settings,
  LogOut,
  Moon,
  Sun,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Award,
  Search,
  X,
  ChevronRight
} from 'lucide-react';
import { AjinomotoLogo } from './AjinomotoLogo';
import { useLanguage } from '../contexts/LanguageContext';

export type ActiveTab =
  | 'dashboard'
  | 'executive-report'
  | 'budget'
  | 'forecast'
  | 'realization'
  | 'looker'
  | 'sheets-sync'
  | 'email-alerts'
  | 'users'
  | 'banking'
  | 'supabase'
  | 'settings';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  onLogout: () => void;
  unreadAlertsCount: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isAltPressed?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isOpen,
  setIsOpen,
  darkMode,
  setDarkMode,
  onLogout,
  unreadAlertsCount,
  isCollapsed = false,
  onToggleCollapse,
  isAltPressed = false
}) => {
  const { tr } = useLanguage();
  const [navSearch, setNavSearch] = useState('');

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    section?: string;
    shortcutNum?: number;
  }> = useMemo(
    () => [
      { id: 'dashboard', label: tr('Dashboard Operasional', 'Operational Dashboard'), icon: LayoutDashboard, shortcutNum: 1 },
      { id: 'executive-report', label: tr('Laporan Direksi', 'Top Management Report'), icon: Award, section: tr('Strategis & Eksekutif', 'Strategic & Executive'), shortcutNum: 2 },
      { id: 'budget', label: tr('Rencana Anggaran', 'Budget Plan'), icon: Wallet, section: tr('Keuangan Inti', 'Core Financials'), shortcutNum: 3 },
      { id: 'forecast', label: tr('Proyeksi (Forecast)', 'Forecast'), icon: TrendingUp, shortcutNum: 4 },
      { id: 'realization', label: tr('Realisasi Kas', 'Realization'), icon: ReceiptText, shortcutNum: 5 },
      { id: 'looker', label: tr('Analitik BI (Looker)', 'Business Intelligence (BI)'), icon: BarChart3, section: tr('Integrasi & Analitik', 'Integrations & Analytics'), shortcutNum: 6 },
      { id: 'sheets-sync', label: 'Google Sheets Sync', icon: FileSpreadsheet, shortcutNum: 7 },
      { id: 'email-alerts', label: tr('Notifikasi Email', 'Email Alerts'), icon: Mail, badge: unreadAlertsCount, shortcutNum: 8 },
      { id: 'users', label: tr('Manajemen Pengguna', 'User Management'), icon: Users, section: tr('Arsitektur & Keamanan', 'Architecture & Security'), shortcutNum: 9 },
      { id: 'supabase', label: 'Supabase Backend', icon: Database },
      { id: 'settings', label: tr('Pengaturan Sistem', 'System Settings'), icon: Settings }
    ],
    [tr, unreadAlertsCount]
  );

  const visibleNavItems = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q || isCollapsed) return navItems;
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.section && item.section.toLowerCase().includes(q))
    );
  }, [navItems, navSearch, isCollapsed]);

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Floating Architectural Inset Rail */}
      <aside
        data-i18n-native="true"
        className={`fixed top-0 left-0 bottom-0 lg:top-3 lg:left-3 lg:bottom-3 z-50 flex flex-col transition-all duration-300 ease-out lg:translate-x-0 select-none dabaco-sidebar lg:rounded-[24px] border-r lg:border ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } ${
          isCollapsed ? 'w-72 lg:w-[76px]' : 'w-72 lg:w-[276px]'
        } ${
          darkMode
            ? 'text-slate-200 shadow-2xl shadow-black/50'
            : 'text-slate-800 shadow-lg shadow-slate-900/[0.04]'
        }`}
      >
        {/* Subtle Architectural Top Accent Strip */}
        <div className="h-1 w-full dabaco-top-accent shrink-0 lg:rounded-t-[24px]" />

        {/* 1. Brand Identity Header */}
        <div
          className={`border-b border-slate-200/70 dark:border-slate-800/80 transition-all shrink-0 ${
            isCollapsed
              ? 'p-3 flex flex-col items-center gap-2.5'
              : 'px-4 py-3.5 flex items-center justify-between gap-2'
          }`}
        >
          {!isCollapsed ? (
            <>
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 shadow-2xs flex items-center justify-center p-1.5 shrink-0">
                  <AjinomotoLogo variant="full" className="h-5 w-auto" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="font-display font-extrabold tracking-tight text-lg leading-none block dabaco-brand-text">
                    DABACO
                  </span>
                  <p
                    className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-tight leading-tight truncate mt-0.5"
                    title="PT Ajinomoto Indonesia - Pabrik Mojokerto"
                  >
                    PT Ajinomoto Indonesia
                  </p>
                </div>
              </div>

              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  className="hidden lg:flex w-8 h-8 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer relative shrink-0"
                  title={tr('Perkecil Sidebar (Ctrl+B)', 'Collapse Sidebar (Ctrl+B)')}
                >
                  <PanelLeftClose className="w-4 h-4" />
                  {isAltPressed && (
                    <span className="absolute -bottom-1 -right-1 px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[8px] shadow-xs">
                      ^B
                    </span>
                  )}
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center p-1.5 cursor-pointer shadow-2xs relative hover:scale-105 transition-transform"
                onClick={onToggleCollapse}
                title={tr('PT Ajinomoto Indonesia - Klik untuk memperluas (Ctrl+B)', 'PT Ajinomoto Indonesia - Click to expand (Ctrl+B)')}
              >
                <AjinomotoLogo variant="full" className="h-5 w-auto max-w-full" />
                {isAltPressed && (
                  <span className="absolute -top-1 -left-1 px-1.5 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[9px] shadow-md">
                    ^B
                  </span>
                )}
              </button>

              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  className="w-9 h-8 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer relative"
                  title={tr('Perluas Sidebar (Ctrl+B)', 'Expand Sidebar (Ctrl+B)')}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>

        {/* 2. Quick Command Menu Search (Expanded Only) */}
        {!isCollapsed && (
          <div className="px-3.5 pt-3 pb-1 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder={tr('Cari modul menu...', 'Find menu module...')}
                className={`w-full pl-8.5 pr-7 py-1.5 text-xs rounded-xl border transition-colors focus:outline-hidden dabaco-input-focus ${
                  darkMode
                    ? 'bg-slate-900/70 border-slate-800 text-slate-200 placeholder-slate-500'
                    : 'bg-slate-50/90 border-slate-200/90 text-slate-800 placeholder-slate-400'
                }`}
              />
              {navSearch && (
                <button
                  type="button"
                  onClick={() => setNavSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={tr('Hapus pencarian menu', 'Clear menu search')}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3. Structured Navigation List with Split Icon-Well Geometry */}
        <nav
          className={`flex-1 overflow-y-auto space-y-1 scrollbar-thin transition-all ${
            isCollapsed ? 'px-2 py-3' : 'px-3 py-2.5'
          }`}
          aria-label="Sidebar Navigation"
        >
          {visibleNavItems.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              {tr('Modul tidak ditemukan', 'No matching module')}
            </div>
          ) : (
            visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const shortcutNum = item.shortcutNum;
              const showSection = item.section && !navSearch.trim();

              return (
                <React.Fragment key={item.id}>
                  {showSection && (
                    isCollapsed ? (
                      <div className="my-2.5 border-t border-slate-200/70 dark:border-slate-800/70 mx-2" />
                    ) : (
                      <div className="pt-3.5 pb-1 px-2.5 flex items-center gap-2">
                        <span className="text-[11px] font-semibold tracking-tight text-slate-400 dark:text-slate-500 whitespace-nowrap">
                          {item.section}
                        </span>
                        <span className="flex-1 h-px bg-slate-200/70 dark:bg-slate-800/70" />
                      </div>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      if (window.innerWidth < 1024) setIsOpen(false);
                    }}
                    className={`w-full rounded-2xl text-xs transition-all duration-150 relative group cursor-pointer ${
                      isCollapsed
                        ? 'flex items-center justify-center p-1.5'
                        : 'flex items-center justify-between px-2 py-1.5'
                    } ${
                      isActive
                        ? darkMode
                          ? 'bg-white/[0.06] border border-white/[0.1] text-white font-bold shadow-2xs'
                          : 'bg-slate-100/90 border border-slate-200/90 text-slate-950 font-bold shadow-2xs'
                        : darkMode
                        ? 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.03] font-medium'
                        : 'border border-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-100/60 font-medium'
                    }`}
                    title={isCollapsed ? `${item.label}${shortcutNum ? ` (Alt+${shortcutNum})` : ''}` : undefined}
                  >
                    <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                      {/* Split Icon Well */}
                      <div
                        className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ${
                          isActive
                            ? 'dabaco-nav-active text-white border'
                            : darkMode
                            ? 'bg-slate-900/90 border border-slate-800 text-slate-400 group-hover:text-white group-hover:border-slate-700'
                            : 'bg-white border border-slate-200/90 text-slate-500 group-hover:text-slate-900 group-hover:border-slate-300 shadow-2xs'
                        }`}
                      >
                        <Icon className="w-4 h-4 transition-transform duration-150 group-hover:scale-105" />

                        {/* Collapsed Unread Indicator */}
                        {isCollapsed && item.badge && item.badge > 0 ? (
                          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums border border-white dark:border-slate-900">
                            {item.badge}
                          </span>
                        ) : null}

                        {/* Shortcut Key Overlay (Alt pressed) */}
                        {isCollapsed && isAltPressed && shortcutNum && (
                          <span className="absolute -top-1.5 -left-1.5 px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[9px] shadow-md z-20">
                            {shortcutNum}
                          </span>
                        )}
                      </div>

                      {!isCollapsed && (
                        <span className="truncate text-[12.5px] leading-snug">
                          {item.label}
                        </span>
                      )}
                    </div>

                    {/* Right Badges, Shortcuts & Active Cue */}
                    {!isCollapsed && (
                      <div className="flex items-center gap-1.5 shrink-0 pl-1">
                        {isAltPressed && shortcutNum && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-mono font-bold text-[10px]">
                            Alt+{shortcutNum}
                          </span>
                        )}

                        {item.badge && item.badge > 0 ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold rounded-md bg-rose-600 text-white">
                            {item.badge}
                          </span>
                        ) : isActive ? (
                          <ChevronRight className="w-3.5 h-3.5 dabaco-accent-text shrink-0" />
                        ) : null}
                      </div>
                    )}

                    {/* Floating Tooltip in Collapsed Mode */}
                    {isCollapsed && (
                      <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-semibold shadow-2xl border border-slate-800 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap flex items-center gap-2">
                        <span>{item.label}</span>
                        {item.badge && item.badge > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-[10px] font-mono tabular-nums font-bold text-white">
                            {item.badge}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </nav>

        {/* 4. Bottom Integrated Executive Profile & Quick Controls Dock */}
        <div
          className={`border-t border-slate-200/70 dark:border-slate-800/80 shrink-0 transition-all ${
            isCollapsed ? 'p-2 flex flex-col items-center gap-2' : 'p-3 space-y-2.5'
          }`}
        >
          {!isCollapsed ? (
            <>
              {/* Quiet Unboxed Security Verification */}
              <div className="px-1.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">
                  {tr('Enkripsi SSL End-to-End Aktif', 'End-to-End SSL Encryption On')}
                </span>
              </div>

              {/* Integrated Profile + Mode + Sign Out Bar */}
              <div
                className={`p-2 rounded-2xl border flex items-center justify-between gap-2 ${
                  darkMode
                    ? 'bg-white/[0.03] border-slate-800'
                    : 'bg-slate-50/90 border-slate-200/90'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl dabaco-avatar-accent text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                    HR
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold truncate ${darkMode ? 'text-white' : 'text-slate-950'}`}>
                      Admin Controller
                    </p>
                    <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {tr('HR Development · Aktif', 'HR Development · Active')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDarkMode(!darkMode)}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer relative ${
                      darkMode
                        ? 'hover:bg-slate-800 text-amber-400'
                        : 'hover:bg-white text-slate-700 hover:shadow-2xs'
                    }`}
                    title={
                      darkMode
                        ? tr('Ganti ke Mode Terang (Ctrl+D)', 'Switch to Light Mode (Ctrl+D)')
                        : tr('Ganti ke Mode Gelap (Ctrl+D)', 'Switch to Dark Mode (Ctrl+D)')
                    }
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    {isAltPressed && (
                      <span className="absolute -bottom-1 -right-1 px-1 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[8px]">
                        ^D
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                    title={tr('Keluar / Ganti Akun', 'Sign Out / Switch Account')}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="relative group">
                <div className="w-9 h-9 rounded-xl dabaco-avatar-accent text-white font-display font-bold text-xs flex items-center justify-center cursor-default">
                  HR
                </div>
                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-semibold shadow-2xl border border-slate-800 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap">
                  Admin Controller &middot; HR Development
                </div>
              </div>

              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setDarkMode(!darkMode)}
                  className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 transition-colors cursor-pointer flex items-center justify-center"
                  title={darkMode ? tr('Ganti ke Mode Terang', 'Switch to Light Mode') : tr('Ganti ke Mode Gelap', 'Switch to Dark Mode')}
                >
                  {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
                </button>
                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-semibold shadow-2xl border border-slate-800 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap">
                  {darkMode ? tr('Mode Terang', 'Light Mode') : tr('Mode Gelap', 'Dark Mode')}
                </div>
              </div>

              <div className="relative group">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-9 h-9 rounded-xl text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer flex items-center justify-center border border-rose-200/60 dark:border-rose-900/40"
                  title={tr('Keluar / Ganti Akun', 'Sign Out / Switch Account')}
                >
                  <LogOut className="w-4 h-4" />
                </button>
                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-semibold shadow-2xl border border-slate-800 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap">
                  {tr('Keluar / Ganti Akun', 'Sign Out / Switch Account')}
                </div>
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  );
};
