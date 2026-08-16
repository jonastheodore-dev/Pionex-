import { useState, useEffect, FormEvent } from 'react';
import {
  Radio,
  Key,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Server,
  Lock,
  Cpu,
  Activity,
  Layers,
  Unlink,
  Eye,
  EyeOff,
  Wallet,
  ArrowRight,
} from 'lucide-react';
import { EngineStats, PionexAccountData } from '../types';
import {
  fetchCredentialsStatus,
  testCredentials,
  saveCredentials,
  disconnectCredentials,
  fetchAccountBalances,
  refreshAccountBalances,
} from '../services/api';

interface Props {
  stats: EngineStats | null;
  accountData: PionexAccountData | null;
  onNavigate: (tab: any) => void;
  onUpdateAccount?: (data: PionexAccountData) => void;
}

export function ConnectionPage({ stats, accountData, onNavigate, onUpdateAccount }: Props) {
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [testResult, setTestResult] = useState<{ valid: boolean; message: string } | null>(null);

  const [account, setAccount] = useState<PionexAccountData | null>(accountData);

  const loadAccount = async () => {
    try {
      const data = await fetchAccountBalances();
      setAccount(data);
      if (onUpdateAccount) onUpdateAccount(data);
    } catch (err) {
      // Ignore
    }
  };

  useEffect(() => {
    if (accountData) {
      setAccount(accountData);
    } else {
      loadAccount();
    }
  }, [accountData]);

  const handleTest = async (e: FormEvent) => {
    e.preventDefault();
    if (!apiKey || !apiSecret) {
      setTestResult({ valid: false, message: 'Please enter both API Key and Secret to test.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testCredentials(apiKey, apiSecret);
      setTestResult(res);
      setTesting(false);
    } catch (err) {
      setTestResult({ valid: false, message: 'Connection test failed. Check network or key permissions.' });
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!apiKey || !apiSecret) return;
    setSaving(true);
    setTestResult(null);
    try {
      const res = await saveCredentials(apiKey, apiSecret);
      setAccount(res.data);
      if (onUpdateAccount) onUpdateAccount(res.data);
      setApiKey('');
      setApiSecret('');
      if (res.success) {
        setTestResult({ valid: true, message: 'Pionex API credentials saved and account connected successfully.' });
      } else {
        setTestResult({ valid: false, message: res.message || 'Credentials saved but connection validation failed.' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save credentials.';
      setTestResult({ valid: false, message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnectCredentials();
      setApiKey('');
      setApiSecret('');
      await loadAccount();
      setTestResult({ valid: true, message: 'Pionex API credentials disconnected.' });
    } catch (err) {
      setTestResult({ valid: false, message: 'Failed to disconnect.' });
    }
  };

  const handleRefreshBalance = async () => {
    setRefreshing(true);
    try {
      const res = await refreshAccountBalances();
      setAccount(res.data);
      if (onUpdateAccount) onUpdateAccount(res.data);
      setTestResult({
        valid: res.success,
        message: res.success ? `Account refreshed! Total Assets: $${res.data.totalEstimatedUsdValue.toFixed(2)} USD` : res.message,
      });
    } catch (err) {
      setTestResult({ valid: false, message: 'Failed to refresh balance.' });
    } finally {
      setRefreshing(false);
    }
  };

  const hasCreds = Boolean(account?.hasCredentials);
  const isConnected = account?.status === 'CONNECTED';

  return (
    <div id="connection-page" className="space-y-6">
      {/* Real Data Diagnostic Screen */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between pb-4 border-b border-slate-800 gap-3">
          <div className="flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-lg font-bold text-white font-mono">Pionex Connection Diagnostics</h2>
              <p className="text-xs text-slate-400 font-mono">
                Real-time verification telemetry proving live data integrity from Pionex OpenAPI
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 font-bold">
              100% REAL PIONEX DATA
            </span>
          </div>
        </div>

        {/* Diagnostic Metrics Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 font-mono text-xs">
          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
            <span className="text-slate-400 block mb-1">Public Market Data Stream</span>
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  stats?.status === 'CONNECTED' ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
              />
              <span className="text-base font-bold text-white">{stats?.status || 'DISCONNECTED'}</span>
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              REST Endpoint: api.pionex.com
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
            <span className="text-slate-400 block mb-1">WebSocket Stream Status</span>
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  stats?.wsStatus === 'OPEN' ? 'bg-emerald-400' : 'bg-amber-500'
                }`}
              />
              <span className="text-base font-bold text-white">{stats?.wsStatus || 'CLOSED'}</span>
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Endpoint: wss://ws.pionex.com/wsPub
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
            <span className="text-slate-400 block mb-1">Account Connection</span>
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isConnected ? 'bg-emerald-400' : hasCreds ? 'bg-amber-400' : 'bg-slate-600'
                }`}
              />
              <span className="text-base font-bold text-white">{account?.status || 'UNCONFIGURED'}</span>
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Key: {account?.apiKeyMasked || 'None configured'}
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
            <span className="text-slate-400 block mb-1">Streaming Symbols</span>
            <span className="text-base font-bold text-emerald-400">
              {stats?.activeSymbolsSubscribed || 0} / {stats?.totalSymbolsAvailable || 0}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Active trading pairs with live bid/ask
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
            <span className="text-slate-400 block mb-1">Active Triangular Routes</span>
            <span className="text-base font-bold text-cyan-400">
              {stats?.totalValidTriangles || 0}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Continuous 3-step arbitrage cycles
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
            <span className="text-slate-400 block mb-1">Last Market Update</span>
            <span className="text-sm font-bold text-slate-200">
              {stats?.lastMarketUpdate ? new Date(stats.lastMarketUpdate).toLocaleTimeString() : 'N/A'}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Age: {stats?.dataAgeMs || 0}ms ({stats?.isStale ? 'STALE' : 'FRESH'})
            </span>
          </div>
        </div>
      </div>

      {/* API Key Credentials Manager */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between pb-4 border-b border-slate-800 gap-3">
          <div className="flex items-center gap-2.5">
            <Key className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white font-mono">Pionex API Authentication</h3>
              <p className="text-xs text-slate-400 font-mono">
                Connect your Pionex API Key to load actual wallet balances and compute portfolio value
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded text-xs font-mono font-bold ${
                isConnected
                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                  : hasCreds
                  ? 'bg-amber-950 text-amber-400 border border-amber-800'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isConnected
                ? `CONNECTED (${account?.apiKeyMasked})`
                : hasCreds
                ? `CHECKING (${account?.apiKeyMasked})`
                : 'PUBLIC STREAM ONLY'}
            </span>
          </div>
        </div>

        {/* Security Disclosure Notice */}
        <div className="my-4 p-3.5 rounded-lg bg-slate-950 border border-slate-800 flex items-start gap-3">
          <Lock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-400 space-y-1">
            <p className="text-slate-200 font-semibold font-mono">Backend-Only Signature Security</p>
            <p>
              Your Pionex API Secret is kept strictly server-side in Node.js memory. It is used exclusively to generate HMAC SHA-256 signatures for Pionex OpenAPI <code className="text-slate-300">/api/v1/account/balances</code> requests. It is NEVER exposed to the browser, NEVER stored in localStorage, and NEVER logged.
            </p>
          </div>
        </div>

        {/* Credentials Form */}
        <form onSubmit={handleTest} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">
                Pionex API Key
              </label>
              <input
                type="text"
                placeholder={hasCreds ? `Current: ${account?.apiKeyMasked}` : 'Paste Pionex API Key...'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-600 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">
                Pionex API Secret
              </label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  placeholder={hasCreds ? '••••••••••••••••••••••••••••••••' : 'Paste Pionex API Secret...'}
                  value={apiSecret}
                  onChange={(e) => setApiSecret(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-600 rounded-lg pl-3 pr-8 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret(!showSecret)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-lg text-xs font-mono border flex items-center gap-2 ${
                testResult.valid
                  ? 'bg-emerald-950/70 border-emerald-800 text-emerald-300'
                  : 'bg-rose-950/70 border-rose-800 text-rose-300'
              }`}
            >
              {testResult.valid ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={testing || !apiKey || !apiSecret}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors"
              >
                {testing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
                <span>{testing ? 'Testing...' : 'Test Connection'}</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !apiKey || !apiSecret}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs font-mono transition-colors shadow-sm"
              >
                {saving ? 'Saving...' : 'Save & Connect'}
              </button>

              {hasCreds && (
                <button
                  type="button"
                  onClick={handleRefreshBalance}
                  disabled={refreshing}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>Refresh Balance</span>
                </button>
              )}
            </div>

            {hasCreds && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="px-3 py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-800 text-rose-300 text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
