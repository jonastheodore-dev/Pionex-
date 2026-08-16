import { useState, useEffect, FormEvent } from 'react';
import {
  Settings,
  Percent,
  DollarSign,
  Clock,
  Sliders,
  CheckCircle2,
  Volume2,
  RefreshCw,
  Layers,
  Save,
} from 'lucide-react';
import { AppSettings } from '../types';
import { fetchSettings, saveSettings } from '../services/api';

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    fetchSettings()
      .then((data) => {
        setSettings(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await saveSettings(settings);
      setSettings(updated);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      alert('Failed to save settings');
    }
  };

  const handleToggleBase = (base: string) => {
    if (!settings) return;
    const current = new Set(settings.targetBaseCurrencies);
    if (current.has(base)) {
      if (current.size > 1) {
        current.delete(base);
      }
    } else {
      current.add(base);
    }
    setSettings({ ...settings, targetBaseCurrencies: Array.from(current) });
  };

  if (loading || !settings) {
    return (
      <div className="py-20 text-center text-slate-400 font-mono text-xs">
        Loading settings...
      </div>
    );
  }

  return (
    <div id="settings-page" className="space-y-6 max-w-4xl mx-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-lg font-bold text-white font-mono">Arbitrage Engine Configuration</h2>
              <p className="text-xs text-slate-400 font-mono">
                Fine-tune mathematical formulas, execution thresholds, and liquidity boundaries
              </p>
            </div>
          </div>

          {savedSuccess && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-xs font-mono">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Settings Saved</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-6 pt-5">
          {/* Group 1: Profit Threshold & Trade Sizing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Min Net Profit % */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono font-bold text-slate-200 uppercase">
                  Minimum Net Profit Threshold (%)
                </label>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  {settings.minNetProfitPercent.toFixed(2)}%
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Default 0.50%. The opportunity must remain above this percentage AFTER all 3 trading fees and slippage.
              </p>
              <input
                type="number"
                step="0.05"
                min="0"
                max="20"
                value={settings.minNetProfitPercent}
                onChange={(e) =>
                  setSettings({ ...settings, minNetProfitPercent: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Starting Capital */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono font-bold text-slate-200 uppercase">
                  Simulation Capital (Starting Amount)
                </label>
                <span className="text-xs font-mono font-bold text-cyan-400">
                  ${settings.startingAmount.toLocaleString()}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Base amount used for calculating conversion progression and net profit returns.
              </p>
              <input
                type="number"
                step="100"
                min="10"
                value={settings.startingAmount}
                onChange={(e) =>
                  setSettings({ ...settings, startingAmount: parseFloat(e.target.value) || 1000 })
                }
                className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Group 2: Fees & Slippage Assumptions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Trading Fee per Leg */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono font-bold text-slate-200 uppercase">
                  Pionex Fee Assumption (% per leg)
                </label>
                <span className="text-xs font-mono font-bold text-amber-400">
                  {settings.tradingFeePercent.toFixed(3)}%
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Pionex standard spot trading fee is 0.05% per trade (total ~0.15% across all 3 legs).
              </p>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={settings.tradingFeePercent}
                onChange={(e) =>
                  setSettings({ ...settings, tradingFeePercent: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Slippage Assumption */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono font-bold text-slate-200 uppercase">
                  Slippage &amp; Spread Buffer (% per leg)
                </label>
                <span className="text-xs font-mono font-bold text-amber-400">
                  {settings.slippagePercent.toFixed(3)}%
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Conservative buffer for market movement between execution legs.
              </p>
              <input
                type="number"
                step="0.01"
                min="0"
                max="2"
                value={settings.slippagePercent}
                onChange={(e) =>
                  setSettings({ ...settings, slippagePercent: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Group 3: Data Freshness & Base Currencies */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Freshness Limit */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono font-bold text-slate-200 uppercase">
                  Data Freshness Limit (ms)
                </label>
                <span className="text-xs font-mono font-bold text-purple-400">
                  {settings.dataFreshnessLimitMs}ms
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Tickers older than this limit are marked as STALE and excluded from actionable opportunities.
              </p>
              <input
                type="number"
                step="500"
                min="1000"
                max="20000"
                value={settings.dataFreshnessLimitMs}
                onChange={(e) =>
                  setSettings({ ...settings, dataFreshnessLimitMs: parseInt(e.target.value, 10) || 4000 })
                }
                className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Target Base Currencies */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <label className="text-xs font-mono font-bold text-slate-200 uppercase block">
                Target Arbitrage Base Currencies
              </label>
              <p className="text-[11px] text-slate-400">
                Currencies that start and complete triangular arbitrage loops.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 font-mono text-xs">
                {['USDT', 'BTC', 'ETH', 'USDC'].map((base) => {
                  const isChecked = settings.targetBaseCurrencies.includes(base);
                  return (
                    <button
                      key={base}
                      type="button"
                      onClick={() => handleToggleBase(base)}
                      className={`px-3 py-1.5 rounded-lg border transition-colors ${
                        isChecked
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold'
                          : 'bg-slate-900 text-slate-500 border-slate-800'
                      }`}
                    >
                      {isChecked ? '✓ ' : '+ '}
                      {base}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Group 4: Scanner Switch */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-mono font-bold text-slate-200 uppercase block">
                Continuous Arbitrage Scanner State
              </span>
              <p className="text-[11px] text-slate-400">
                Active scanning evaluates 30-50+ triangular routes per second against live WebSocket feeds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettings({ ...settings, scannerEnabled: !settings.scannerEnabled })}
              className={`px-4 py-2 rounded-lg font-mono text-xs font-bold transition-colors ${
                settings.scannerEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {settings.scannerEnabled ? 'SCANNER RUNNING' : 'SCANNER PAUSED'}
            </button>
          </div>

          {/* Save Button */}
          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs font-mono flex items-center gap-2 transition-all shadow-md"
            >
              <Save className="w-4 h-4" />
              <span>Save Configuration</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
