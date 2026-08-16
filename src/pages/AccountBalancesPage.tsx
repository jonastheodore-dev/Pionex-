import { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  RefreshCw,
  TrendingUp,
  Lock,
  Coins,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Search,
  Filter,
  DollarSign,
  CheckCircle2,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { PionexAccountData, PionexAssetBalance } from '../types';
import { fetchAccountBalances, refreshAccountBalances } from '../services/api';

interface Props {
  accountData: PionexAccountData | null;
  onNavigate: (tab: any) => void;
  onUpdateAccount?: (data: PionexAccountData) => void;
}

export function AccountBalancesPage({ accountData: initialAccountData, onNavigate, onUpdateAccount }: Props) {
  const [account, setAccount] = useState<PionexAccountData | null>(initialAccountData);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [hideZero, setHideZero] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadBalances = useCallback(async () => {
    try {
      const data = await fetchAccountBalances();
      setAccount(data);
      if (onUpdateAccount) onUpdateAccount(data);
    } catch (err) {
      // Handled silently for background poll
    }
  }, [onUpdateAccount]);

  useEffect(() => {
    if (initialAccountData) {
      setAccount(initialAccountData);
    } else {
      loadBalances();
    }
    const interval = setInterval(loadBalances, 10000);
    return () => clearInterval(interval);
  }, [initialAccountData, loadBalances]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    setFeedback(null);
    try {
      const res = await refreshAccountBalances();
      setAccount(res.data);
      if (onUpdateAccount) onUpdateAccount(res.data);
      if (res.success) {
        setFeedback({ type: 'success', message: 'Pionex balances successfully refreshed.' });
      } else {
        setFeedback({ type: 'error', message: res.message || 'Failed to refresh Pionex account balances.' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to Pionex balance API.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsRefreshing(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const isConnected = account?.status === 'CONNECTED';
  const isUnconfigured = !account?.hasCredentials || account?.status === 'UNCONFIGURED';
  const hasError = account?.status === 'ERROR' || Boolean(account?.errorMessage);

  // Filter balances
  const filteredBalances = (account?.balances || []).filter((b) => {
    if (hideZero && b.total <= 0) return false;
    if (search && !b.coin.toUpperCase().includes(search.toUpperCase())) return false;
    return true;
  });

  const totalValue = account?.totalEstimatedUsdValue || 0;
  const usdtBalance = account?.usdtBalance || 0;
  const otherAssetsValue = Math.max(0, totalValue - usdtBalance);

  return (
    <div id="account-balances-page" className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-white font-mono tracking-tight">
              PIONEX ACCOUNT BALANCES
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                isConnected
                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                  : isUnconfigured
                  ? 'bg-slate-800 text-slate-400 border border-slate-700'
                  : 'bg-rose-950 text-rose-400 border border-rose-800'
              }`}
            >
              {account?.status || 'UNCONFIGURED'}
            </span>
          </div>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Real spot trading balances retrieved from Pionex OpenAPI (/api/v1/account/balances)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="refresh-balance-btn"
            onClick={handleManualRefresh}
            disabled={isRefreshing || isUnconfigured}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs font-mono flex items-center gap-2 transition-all shadow-md hover:shadow-emerald-500/20"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Querying Pionex...' : 'Refresh Balance'}</span>
          </button>

          <button
            onClick={() => onNavigate('connection')}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold transition-colors flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>API Settings</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-3 font-mono text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/70 border-rose-800 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Error / Unconfigured State Banners */}
      {isUnconfigured && (
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Wallet className="w-6 h-6 text-slate-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm text-white font-mono">Pionex API Key Not Connected</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                To view your real Pionex spot account balances (USDT, BTC, ETH) and execute balance-aware calculations, please configure your read-only Pionex API Key and Secret.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('connection')}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono whitespace-nowrap transition-colors flex items-center gap-1.5 shrink-0"
          >
            <span>Connect Pionex API</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {hasError && !isUnconfigured && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 flex items-start gap-3 text-rose-200 font-mono text-xs">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block text-rose-300">Pionex API Balance Error:</span>
            <span>{account?.errorMessage || 'Unable to authenticate with Pionex OpenAPI. Please check your API Key & Secret permissions.'}</span>
          </div>
        </div>
      )}

      {/* Account Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Account Value */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-mono uppercase tracking-wider">Estimated Total Value</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-1 font-mono">
            <span className="text-2xl font-black text-white">
              ${totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-slate-400">USD</span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-2">
            Valued at current live Pionex spot prices
          </p>
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500 opacity-60"></div>
        </div>

        {/* Card 2: USDT Holdings */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-mono uppercase tracking-wider">USDT Holdings</span>
            <Coins className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="flex items-baseline gap-1 font-mono">
            <span className="text-2xl font-black text-cyan-300">
              {usdtBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-cyan-400">USDT</span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-2">
            Primary liquidity base for triangular routes
          </p>
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-500 opacity-60"></div>
        </div>

        {/* Card 3: Other Crypto Assets */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-mono uppercase tracking-wider">Other Assets Value</span>
            <TrendingUp className="w-4 h-4 text-purple-400" />
          </div>
          <div className="flex items-baseline gap-1 font-mono">
            <span className="text-2xl font-black text-purple-300">
              ${otherAssetsValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-purple-400">USD</span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-2">
            {account?.balances ? account.balances.filter((b) => b.coin !== 'USDT' && b.total > 0).length : 0} other active crypto holdings
          </p>
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-500 opacity-60"></div>
        </div>

        {/* Card 4: Last API Sync */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-mono uppercase tracking-wider">API Sync Time</span>
            <Lock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-base font-bold text-white font-mono mt-1">
            {account?.lastSuccessfulRequest
              ? new Date(account.lastSuccessfulRequest).toLocaleTimeString()
              : 'Never'}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-2">
            API Key: {account?.apiKeyMasked || 'Not configured'}
          </p>
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 opacity-60"></div>
        </div>
      </div>

      {/* Assets Table Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        {/* Table Filters Bar */}
        <div className="p-4 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-white font-mono text-sm">Asset Holdings Breakdown</h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
              {filteredBalances.length} Assets
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter coin (e.g. BTC)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 font-mono text-xs placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 w-44"
              />
            </div>

            {/* Hide Zero Balances Toggle */}
            <label className="flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideZero}
                onChange={(e) => setHideZero(e.target.checked)}
                className="rounded bg-slate-900 border-slate-700 text-emerald-500 focus:ring-emerald-500/20"
              />
              <span>Hide Zero Balances</span>
            </label>
          </div>
        </div>

        {/* Balances Table */}
        {filteredBalances.length === 0 ? (
          <div className="py-16 text-center text-slate-500 font-mono text-xs space-y-2">
            <p>
              {isUnconfigured
                ? 'No account balances to display. Connect your Pionex API Key above.'
                : 'No assets found matching the current search / filter criteria.'}
            </p>
            {hideZero && (
              <button
                onClick={() => setHideZero(false)}
                className="text-emerald-400 hover:underline text-xs font-semibold"
              >
                Show zero balance assets
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3 text-right">Available (Free)</th>
                  <th className="px-4 py-3 text-right">In Orders (Frozen)</th>
                  <th className="px-4 py-3 text-right">Total Balance</th>
                  <th className="px-4 py-3 text-right">Market Price</th>
                  <th className="px-4 py-3 text-right">Estimated USD Value</th>
                  <th className="px-4 py-3 text-right">Portfolio Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredBalances.map((item) => {
                  const share = totalValue > 0 ? (item.estimatedUsdValue / totalValue) * 100 : 0;
                  return (
                    <tr key={item.coin} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="h-6 w-6 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center text-[10px] border border-slate-700">
                            {item.coin.slice(0, 3)}
                          </span>
                          <span className="font-bold text-white text-sm">{item.coin}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-200 whitespace-nowrap">
                        {item.free < 0.0001 && item.free > 0
                          ? item.free.toFixed(8)
                          : item.free.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400 whitespace-nowrap">
                        {item.frozen < 0.0001 && item.frozen > 0
                          ? item.frozen.toFixed(8)
                          : item.frozen.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-300 whitespace-nowrap">
                        {item.total < 0.0001 && item.total > 0
                          ? item.total.toFixed(8)
                          : item.total.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400 whitespace-nowrap">
                        {item.estimatedUsdPrice > 0
                          ? `$${
                              item.estimatedUsdPrice < 0.01
                                ? item.estimatedUsdPrice.toFixed(6)
                                : item.estimatedUsdPrice.toLocaleString(undefined, { maximumFractionDigits: 4 })
                            }`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white whitespace-nowrap">
                        ${item.estimatedUsdValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-slate-300 font-semibold">{share.toFixed(1)}%</span>
                          <div className="w-12 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-emerald-500 h-full rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, share))}%` }}
                            ></div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
