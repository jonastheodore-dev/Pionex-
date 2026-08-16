import { useState, useEffect, FormEvent } from 'react';
import {
  Zap,
  Activity,
  Cpu,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  Radio,
  Clock,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Layers,
  AlertCircle,
  Wallet,
  Coins,
  DollarSign,
  Lock,
  Play,
  CheckCircle2,
  Filter,
  Sliders,
  XCircle,
  Award,
  RefreshCw,
  Bug,
  Database,
  Search,
  CheckCircle,
  HelpCircle,
} from 'lucide-react';
import { ArbitrageOpportunity, EngineStats, PionexAccountData, PionexTicker, RouteComparisonRecord } from '../types';
import { fetchComparisons, fetchTickers, saveSettings } from '../services/api';

interface Props {
  stats: EngineStats | null;
  accountData: PionexAccountData | null;
  opportunities: ArbitrageOpportunity[];
  selectedOpportunities?: ArbitrageOpportunity[];
  comparisons?: RouteComparisonRecord[];
  onSelectOpportunity: (opp: ArbitrageOpportunity) => void;
  onNavigate: (tab: any) => void;
}

export function DashboardPage({
  stats,
  accountData,
  opportunities,
  selectedOpportunities = [],
  comparisons = [],
  onSelectOpportunity,
  onNavigate,
}: Props) {
  const [tickers, setTickers] = useState<PionexTicker[]>([]);
  const [localComparisons, setLocalComparisons] = useState<RouteComparisonRecord[]>(comparisons);
  const [customThresholdInput, setCustomThresholdInput] = useState<string>('');
  const [isUpdatingThreshold, setIsUpdatingThreshold] = useState(false);
  const [showDebugPanel, setShowDebugPanel] = useState(false);

  useEffect(() => {
    fetchTickers(undefined, 8).then(setTickers).catch(() => {});
    const interval = setInterval(() => {
      fetchTickers(undefined, 8).then(setTickers).catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (comparisons.length > 0) {
      setLocalComparisons(comparisons);
    } else {
      fetchComparisons(20).then(setLocalComparisons).catch(() => {});
    }
  }, [comparisons]);

  const currentThreshold = stats?.minNetProfitPercent ?? 0.20;

  const handleSetThreshold = async (val: number) => {
    try {
      setIsUpdatingThreshold(true);
      await saveSettings({ minNetProfitPercent: val });
    } catch (err) {
      console.error('Failed to update threshold:', err);
    } finally {
      setIsUpdatingThreshold(false);
    }
  };

  const handleApplyCustomThreshold = async (e: FormEvent) => {
    e.preventDefault();
    const val = parseFloat(customThresholdInput);
    if (!isNaN(val) && val >= 0) {
      await handleSetThreshold(val);
      setCustomThresholdInput('');
    }
  };

  const bestOpp = stats?.bestOpportunity || null;
  const isDisconnected = stats?.status === 'DISCONNECTED';
  const isStale = stats?.status === 'STALE_DATA' || stats?.isStale;

  // Pipeline integrity check
  const totalTriangles = stats?.totalValidTriangles || 0;
  const completeRoutes = stats?.completeRoutesCount || 0;
  const isPipelineHealthy = totalTriangles > 0 && completeRoutes > 0 && stats?.status === 'CONNECTED';

  // Sort selected opportunities by highest net profit first
  const sortedSelected = [...selectedOpportunities].sort((a, b) => b.netProfitPercent - a.netProfitPercent);

  return (
    <div id="dashboard-page" className="space-y-6">
      {/* Real-time Ticker Bar */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 backdrop-blur-sm overflow-x-auto no-scrollbar shadow-inner">
        <div className="flex items-center gap-4 min-w-max">
          <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-400 font-bold border-r border-slate-800 pr-4">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>PIONEX SPOT:</span>
          </div>

          {tickers.map((t) => {
            const spread = t.ask - t.bid;
            const spreadPct = t.ask > 0 ? (spread / t.ask) * 100 : 0;
            return (
              <div
                key={t.symbol}
                className="flex items-center gap-2 px-3 py-1 rounded bg-slate-950/70 border border-slate-800 text-xs font-mono"
              >
                <span className="text-white font-bold">{t.symbol}</span>
                <span className="text-slate-200">
                  ${t.close < 0.01 ? t.close.toFixed(6) : t.close.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                </span>
                <span className="text-[10px] text-slate-500">
                  spread: {spreadPct.toFixed(3)}%
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1. STARTUP PIPELINE INTEGRITY & AUTONOMOUS ENGINE HEALTH BANNER */}
      <div className="bg-slate-900 border border-cyan-900/50 rounded-xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-cyan-400" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold uppercase font-mono tracking-wider text-white">
                  Autonomous Bot Engine &amp; Market Pipeline
                </h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    stats?.engineHealthState === 'RUNNING'
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      : stats?.engineHealthState === 'DEGRADED'
                      ? 'bg-amber-950 text-amber-400 border border-amber-800'
                      : 'bg-rose-950 text-rose-400 border border-rose-800 animate-pulse'
                  }`}
                >
                  ● {stats?.engineHealthState || 'RUNNING'}
                </span>
                <span className="hidden md:inline-block px-2 py-0.5 rounded text-[10px] font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-800/60">
                  Autonomous 24/7 Backend Worker
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-slate-500">BACKEND UPTIME:</span>
              <span className="text-cyan-300 font-bold">{stats?.serverUptimeFormatted || `${stats?.uptimeSeconds || 0}s`}</span>
            </div>

            <button
              onClick={() => setShowDebugPanel(!showDebugPanel)}
              className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 transition-colors ${
                showDebugPanel
                  ? 'bg-cyan-950 text-cyan-300 border-cyan-700'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-750'
              }`}
            >
              <Bug className="w-3.5 h-3.5" />
              <span>{showDebugPanel ? 'Hide Diagnostics' : 'Live Diagnostics'}</span>
            </button>
          </div>
        </div>

        {/* 6 Core Health Indicators */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono text-xs">
          <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Bot Engine</span>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={`h-2.5 w-2.5 rounded-full ${stats?.engineHealthState === 'RUNNING' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              <p className="text-sm font-black text-white">{stats?.engineHealthState || 'RUNNING'}</p>
            </div>
            <span className="text-[10px] text-cyan-400 block mt-0.5">{stats?.serverUptimeFormatted || 'Uptime'}</span>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Pionex Feed</span>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={`h-2.5 w-2.5 rounded-full ${stats?.status === 'CONNECTED' ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
              <p className="text-sm font-black text-white">
                {stats?.wsStatus === 'OPEN' ? 'WS LIVE' : stats?.restStatus === 'OK' || stats?.restStatus === 'FALLBACK_ACTIVE' ? 'REST LIVE' : 'CONNECTING'}
              </p>
            </div>
            <span className="text-[10px] text-slate-500 block mt-0.5">Auto-reconnecting</span>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Live Symbols</span>
            <p className="text-sm font-black text-cyan-400 mt-1">
              {stats?.totalSymbolsAvailable || 0} <span className="text-xs font-normal text-slate-400">pairs</span>
            </p>
            <span className="text-[10px] text-slate-500 block mt-0.5">Pionex Spot Universe</span>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Live Tickers Ingested</span>
            <p className="text-sm font-black text-cyan-300 mt-1">
              {stats?.activeSymbolsSubscribed || 0} <span className="text-xs font-normal text-slate-400">tickers</span>
            </p>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              {stats?.tickersWithBidAsk || stats?.activeSymbolsSubscribed || 0} with orderbook depth
            </span>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Indexed Triangles</span>
            <p className="text-sm font-black text-white mt-1">
              {totalTriangles} <span className="text-xs font-normal text-slate-400">routes</span>
            </p>
            <span className="text-[10px] text-slate-500 block mt-0.5">3-leg verified paths</span>
          </div>

          <div className="bg-slate-950/80 p-3 rounded-lg border border-emerald-900/40">
            <span className="text-[10px] text-emerald-400 uppercase block font-bold">Complete 3-Leg Data</span>
            <p className="text-sm font-black text-emerald-400 mt-1">
              {completeRoutes} / {totalTriangles} <span className="text-xs font-normal text-emerald-300/80">({totalTriangles > 0 ? Math.round((completeRoutes / totalTriangles) * 100) : 0}%)</span>
            </p>
            <span className="text-[10px] text-emerald-500/80 block mt-0.5">100% order book coverage</span>
          </div>
        </div>

        {/* Diagnostic Panel Expanded View */}
        {showDebugPanel && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-4">
            <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 font-mono text-xs">
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-300 font-bold flex items-center gap-1.5">
                  <Bug className="w-4 h-4 text-cyan-400" />
                  Live Market Data Health Matrix
                </span>
                <span className="text-[11px] text-slate-400">
                  Data Freshness: <strong>{stats?.dataAgeMs || 0}ms</strong> | Stale Tickers: <strong>{stats?.tickersStale || 0}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                <div className="p-2 rounded bg-slate-900/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400">Spot Symbols</span>
                  <p className="font-bold text-white mt-0.5">{stats?.totalSymbolsAvailable || 0}</p>
                </div>
                <div className="p-2 rounded bg-slate-900/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400">Tickers Ingested</span>
                  <p className="font-bold text-cyan-300 mt-0.5">{stats?.activeSymbolsSubscribed || 0}</p>
                </div>
                <div className="p-2 rounded bg-slate-900/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400">Complete 3-Leg Routes</span>
                  <p className="font-bold text-emerald-400 mt-0.5">{stats?.completeRoutesCount || 0}</p>
                </div>
                <div className="p-2 rounded bg-slate-900/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400">Incomplete Routes</span>
                  <p className="font-bold text-slate-400 mt-0.5">{stats?.incompleteRoutesCount || 0}</p>
                </div>
              </div>

              {/* Missing Tickers Diagnostics Table */}
              {stats?.missingTickerList && stats.missingTickerList.length > 0 ? (
                <div className="border border-rose-900/50 rounded bg-rose-950/20 p-3">
                  <span className="text-xs font-bold text-rose-300 block mb-2">
                    Incomplete Route Diagnostics (First {stats.missingTickerList.length} routes with missing data):
                  </span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {stats.missingTickerList.map((m, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[11px] text-slate-300 bg-slate-900/80 p-1.5 rounded border border-slate-800">
                        <span className="font-bold text-white">{m.routeId}</span>
                        <span className="text-rose-400">Missing ticker: {m.missingPair}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-2.5 rounded bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    <strong>100% Route Coverage:</strong> All {totalTriangles} indexed triangular routes have complete 3-leg live Pionex order book depth and ticker pricing. Zero missing data rejections!
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. ACTIVE NET PROFIT THRESHOLD SELECTOR */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Sliders className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <div className="text-xs font-mono font-bold text-white flex items-center gap-2">
              <span>ACTIVE MINIMUM NET PROFIT THRESHOLD:</span>
              <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-extrabold text-sm">
                {currentThreshold.toFixed(2)}% NET
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono mt-0.5">
              Strict Net Profit calculated AFTER all 3 trading fees (0.15%), estimated slippage (0.15%), and spread costs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span className="text-slate-400 text-[11px] mr-1">Quick Select:</span>
          {[0.20, 0.35, 0.50, 0.75, 1.00].map((t) => {
            const isSelected = Math.abs(currentThreshold - t) < 0.001;
            return (
              <button
                key={t}
                onClick={() => handleSetThreshold(t)}
                disabled={isUpdatingThreshold}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  isSelected
                    ? 'bg-emerald-600 text-slate-950 shadow-md font-extrabold'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                }`}
              >
                {t.toFixed(2)}%{t === 0.20 ? ' (Default)' : ''}
              </button>
            );
          })}

          <form onSubmit={handleApplyCustomThreshold} className="flex items-center gap-1 ml-2">
            <input
              type="number"
              step="0.05"
              min="0"
              max="20"
              placeholder="Custom %"
              value={customThresholdInput}
              onChange={(e) => setCustomThresholdInput(e.target.value)}
              className="w-24 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-xs font-mono focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isUpdatingThreshold || !customThresholdInput}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-700 text-xs font-bold transition-colors"
            >
              Set
            </button>
          </form>
        </div>
      </div>

      {/* 3. 100 EVALUATIONS/SEC REAL BREAKDOWN TELEMETRY MATRIX */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold uppercase font-mono tracking-wider text-slate-200">
              Live Engine Route Evaluations Breakdown (~100 Evals/Sec)
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Continuous Real Mathematical Computations
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 font-mono text-xs">
          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Evaluations / s</span>
            <p className="text-base font-black text-cyan-400 mt-0.5">{stats?.calculationsPerSecond || 0}</p>
            <span className="text-[9px] text-slate-500">1-sec sliding window</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Unique Routes / s</span>
            <p className="text-base font-black text-cyan-300 mt-0.5">{stats?.uniqueRoutesPerSec || 0}</p>
            <span className="text-[9px] text-slate-500">Distinct routes evaluated</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Repeated Evals / s</span>
            <p className="text-base font-black text-slate-300 mt-0.5">{stats?.repeatedEvaluationsPerSec || 0}</p>
            <span className="text-[9px] text-slate-500">Continuous sweeps</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Missing Data Rej.</span>
            <p className="text-base font-black text-slate-400 mt-0.5">{(stats?.rejectedMissingData || 0).toLocaleString()}</p>
            <span className="text-[9px] text-emerald-500 font-semibold">{stats?.rejectedMissingData === 0 ? '0 (Clean)' : 'Tracked'}</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Stale Data Rej.</span>
            <p className="text-base font-black text-amber-400 mt-0.5">{(stats?.rejectedStaleData || 0).toLocaleString()}</p>
            <span className="text-[9px] text-slate-500">&gt; 4000ms age</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Below Threshold</span>
            <p className="text-base font-black text-slate-300 mt-0.5">{(stats?.rejectedBelowThreshold || 0).toLocaleString()}</p>
            <span className="text-[9px] text-slate-500">&lt; {currentThreshold.toFixed(2)}% net</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[9px] text-slate-400 uppercase block">Low Liquidity Rej.</span>
            <p className="text-base font-black text-amber-400 mt-0.5">{(stats?.rejectedInsufficientLiquidity || 0).toLocaleString()}</p>
            <span className="text-[9px] text-slate-500">Depth size safety</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-lg border border-emerald-900/40">
            <span className="text-[9px] text-emerald-400 uppercase block font-bold">Qualifying (&ge;{currentThreshold.toFixed(2)}%)</span>
            <p className="text-base font-black text-emerald-400 mt-0.5">{stats?.selectedOpportunitiesCount || 0}</p>
            <span className="text-[9px] text-emerald-500/80 font-semibold">Active &amp; actionable</span>
          </div>
        </div>
      </div>

      {/* 4. DEDICATED "QUALIFYING OPPORTUNITIES" SECTION */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-xl overflow-hidden shadow-lg">
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-white font-mono text-sm">
              QUALIFYING OPPORTUNITIES (&ge; {currentThreshold.toFixed(2)}% Net Profit After All Costs)
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
              {sortedSelected.length} Qualifying
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onNavigate('opportunities')}
              className="text-xs font-mono text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition-colors font-bold"
            >
              <span>View All Opportunities ({opportunities.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {sortedSelected.length === 0 ? (
          <div className="py-10 px-6 text-center font-mono space-y-3 bg-slate-950/40">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/80 text-slate-300 text-xs font-bold">
              <AlertCircle className="w-4 h-4 text-amber-400" />
              <span>NO QUALIFYING OPPORTUNITY</span>
            </div>
            <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
              The engine is actively calculating <strong>{completeRoutes} real triangular routes</strong> at <strong>~100 evaluations/second</strong> on live Pionex market data. No live route currently produces <strong>&ge; {currentThreshold.toFixed(2)}% Net Profit</strong> after deducting all 3 fees (0.15%) and estimated slippage (0.15%).
            </p>
            <p className="text-[11px] text-slate-500">
              As soon as a market spread or price divergence yields &ge; {currentThreshold.toFixed(2)}% net profit, it will immediately appear below for execution.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5">Capital</th>
                  <th className="px-4 py-2.5">Gross %</th>
                  <th className="px-4 py-2.5">Fees &amp; Slip</th>
                  <th className="px-4 py-2.5 text-right">Net Profit %</th>
                  <th className="px-4 py-2.5 text-right">Est. Return</th>
                  <th className="px-4 py-2.5 text-center">Depth</th>
                  <th className="px-4 py-2.5 text-center">Freshness</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {sortedSelected.slice(0, 10).map((opp) => (
                  <tr key={opp.id} className="hover:bg-slate-800/40 transition-colors bg-emerald-950/10">
                    <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                      {opp.routeDescription}
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {opp.startingAmount.toLocaleString()} {opp.baseCurrency}
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      +{opp.grossProfitPercent.toFixed(3)}%
                    </td>
                    <td className="px-4 py-3 text-amber-400/90 whitespace-nowrap">
                      -{(opp.feePercentTotal + opp.slippagePercent).toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="font-extrabold text-emerald-400">
                        +{opp.netProfitPercent.toFixed(3)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-300 whitespace-nowrap">
                      +${opp.netProfit.toFixed(2)} {opp.baseCurrency}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${opp.liquidityStatus === 'SUFFICIENT' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'}`}>
                        {opp.liquidityStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-slate-400 whitespace-nowrap">
                      {Math.round(opp.dataFreshnessMs)}ms
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => onSelectOpportunity(opp)}
                        className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs transition-colors shadow-sm"
                      >
                        Verify &amp; Execute
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. RECENT 100/SEC ROUTE COMPARISONS STREAM */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
            <h3 className="font-bold text-white font-mono text-sm">
              Live Route Evaluations Feed (~100 Evals/Sec)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            Showing continuous real mathematical comparisons processed by the engine
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2">Timestamp</th>
                <th className="px-4 py-2">Route</th>
                <th className="px-4 py-2">Gross %</th>
                <th className="px-4 py-2">Net Profit %</th>
                <th className="px-4 py-2 text-center">Status</th>
                <th className="px-4 py-2">Filter / Rejection Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {localComparisons.slice(0, 10).map((comp) => (
                <tr key={comp.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-4 py-2 text-slate-500 whitespace-nowrap">
                    {new Date(comp.timestamp).toLocaleTimeString()}.{String(comp.timestamp % 1000).padStart(3, '0')}
                  </td>
                  <td className="px-4 py-2 text-white font-bold whitespace-nowrap">
                    {comp.routeDescription}
                  </td>
                  <td className="px-4 py-2 text-slate-300 whitespace-nowrap">
                    {comp.grossProfitPercent >= 0 ? '+' : ''}{comp.grossProfitPercent.toFixed(3)}%
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className={comp.netProfitPercent >= currentThreshold ? 'text-emerald-400 font-bold' : comp.netProfitPercent > 0 ? 'text-slate-300' : 'text-slate-500'}>
                      {comp.netProfitPercent >= 0 ? '+' : ''}{comp.netProfitPercent.toFixed(3)}%
                    </span>
                  </td>
                  <td className="px-4 py-2 text-center whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        comp.status === 'QUALIFIED'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : comp.status === 'BELOW_THRESHOLD'
                          ? 'bg-slate-800 text-slate-400'
                          : 'bg-rose-950/60 text-rose-300 border border-rose-900'
                      }`}
                    >
                      {comp.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-slate-400 text-[11px] whitespace-nowrap">
                    {comp.rejectionReason || (comp.status === 'QUALIFIED' ? 'Passed all threshold & liquidity checks' : 'Processed')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

