import {
  LayoutDashboard,
  TrendingUp,
  GitFork,
  Zap,
  History,
  Radio,
  Wallet,
  Settings,
  Terminal,
  ShieldCheck,
} from 'lucide-react';
import { EngineStats, PionexAccountData } from '../types';

export type NavTab =
  | 'dashboard'
  | 'market'
  | 'scanner'
  | 'opportunities'
  | 'history'
  | 'connection'
  | 'account'
  | 'settings'
  | 'logs';

interface Props {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  stats: EngineStats | null;
  accountData?: PionexAccountData | null;
}

export function Navigation({ currentTab, onSelectTab, stats, accountData }: Props) {
  const tabs = [
    { id: 'dashboard' as NavTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'market' as NavTab, label: 'Live Market', icon: TrendingUp },
    { id: 'scanner' as NavTab, label: 'Scanner', icon: GitFork },
    {
      id: 'opportunities' as NavTab,
      label: 'Opportunities',
      icon: Zap,
      badge: stats && stats.activeOpportunitiesCount > 0 ? stats.activeOpportunitiesCount : undefined,
    },
    { id: 'history' as NavTab, label: 'History', icon: History },
    {
      id: 'account' as NavTab,
      label: 'Account & Balances',
      icon: Wallet,
      badge: accountData?.status === 'CONNECTED' ? 'LIVE' : undefined,
    },
    { id: 'connection' as NavTab, label: 'Pionex API', icon: Radio },
    { id: 'settings' as NavTab, label: 'Settings', icon: Settings },
    { id: 'logs' as NavTab, label: 'System Logs', icon: Terminal },
  ];

  return (
    <header id="app-header" className="bg-slate-900 border-b border-slate-800 text-slate-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Brand */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => onSelectTab('dashboard')}>
            <div className="h-9 w-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold font-mono text-lg shadow-[0_0_12px_rgba(16,185,129,0.2)]">
              &Delta;
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-white font-mono text-base">
                  PIONEX <span className="text-emerald-400">TRI-ARB</span>
                </span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-900/50">
                  REAL-TIME v2.5
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Autonomous Triangular Arbitrage Scanner &bull; 100% Real Pionex Data
              </p>
            </div>
          </div>

          {/* Desktop Nav Items */}
          <nav className="hidden xl:flex items-center gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const isActive = currentTab === t.id;
              return (
                <button
                  key={t.id}
                  id={`nav-btn-${t.id}`}
                  onClick={() => onSelectTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span>{t.label}</span>
                  {t.badge !== undefined && (
                    <span
                      className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold font-mono ${
                        t.badge === 'LIVE'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                          : 'bg-emerald-500 text-slate-950'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right indicator */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">Exchange Target</span>
              <span className="text-xs font-bold text-white font-mono flex items-center gap-1 justify-end">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Pionex Spot API
              </span>
            </div>
          </div>
        </div>

        {/* Medium/Mobile Horizontal Scrolling Nav */}
        <div className="flex xl:hidden overflow-x-auto py-2 gap-1 border-t border-slate-800/80 no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = currentTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onSelectTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                      t.badge === 'LIVE'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
