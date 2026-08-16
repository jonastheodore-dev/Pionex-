import { useState, useEffect } from 'react';
import {
  History,
  Download,
  Trash2,
  Filter,
  BarChart3,
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
} from 'lucide-react';
import { ArbitrageOpportunity } from '../types';
import { fetchHistory, clearHistory } from '../services/api';

interface Props {
  onSelectOpportunity: (opp: ArbitrageOpportunity) => void;
}

export function OpportunityHistoryPage({ onSelectOpportunity }: Props) {
  const [history, setHistory] = useState<ArbitrageOpportunity[]>([]);
  const [stats, setStats] = useState<{
    totalRecorded: number;
    profitableCount: number;
    maxProfitPercent: number;
    averageProfitPercent: number;
  }>({
    totalRecorded: 0,
    profitableCount: 0,
    maxProfitPercent: 0,
    averageProfitPercent: 0,
  });
  const [loading, setLoading] = useState(true);
  const [minProfit, setMinProfit] = useState<number | undefined>(undefined);
  const [baseCurrency, setBaseCurrency] = useState<string | undefined>(undefined);

  const loadData = async () => {
    try {
      const res = await fetchHistory(200, minProfit, baseCurrency);
      setHistory(res.history);
      setStats(res.stats);
      setLoading(false);
    } catch (err) {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [minProfit, baseCurrency]);

  const handleClear = async () => {
    if (window.confirm('Are you sure you want to clear opportunity history?')) {
      await clearHistory();
      loadData();
    }
  };

  const handleExportCSV = () => {
    if (history.length === 0) return;
    const headers = ['Timestamp', 'Route', 'Base Currency', 'Starting Amount', 'Gross %', 'Net Profit %', 'Net Profit'];
    const rows = history.map((h) => [
      new Date(h.timestamp).toISOString(),
      `"${h.routeDescription}"`,
      h.baseCurrency,
      h.startingAmount,
      h.grossProfitPercent.toFixed(3),
      h.netProfitPercent.toFixed(3),
      h.netProfit.toFixed(2),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `pionex_arbitrage_history_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div id="opportunity-history-page" className="space-y-6">
      {/* Header & Export Actions */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white font-mono flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-400" />
            Arbitrage Opportunity History
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            Persistent log of detected triangular opportunities meeting target profit thresholds
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <button
            onClick={handleExportCSV}
            disabled={history.length === 0}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={handleClear}
            disabled={history.length === 0}
            className="px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/80 flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Log</span>
          </button>
        </div>
      </div>

      {/* Summary Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl font-mono">
          <span className="text-xs text-slate-400 uppercase">Total Opportunities Recorded</span>
          <p className="text-2xl font-extrabold text-white mt-1">{stats.totalRecorded}</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl font-mono">
          <span className="text-xs text-slate-400 uppercase">Profitable Routes</span>
          <p className="text-2xl font-extrabold text-emerald-400 mt-1">{stats.profitableCount}</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl font-mono">
          <span className="text-xs text-slate-400 uppercase">Maximum Spread Peak</span>
          <p className="text-2xl font-extrabold text-amber-300 mt-1">
            +{stats.maxProfitPercent.toFixed(2)}%
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl font-mono">
          <span className="text-xs text-slate-400 uppercase">Average Spread Yield</span>
          <p className="text-2xl font-extrabold text-cyan-300 mt-1">
            +{stats.averageProfitPercent.toFixed(2)}%
          </p>
        </div>
      </div>

      {/* History Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        {history.length === 0 ? (
          <div className="py-16 text-center text-slate-500 font-mono text-xs">
            No historical arbitrage opportunities recorded yet. Opportunities are recorded automatically as they appear.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Logged Time</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Starting Capital</th>
                  <th className="px-4 py-3">Gross %</th>
                  <th className="px-4 py-3">Fees &amp; Slip</th>
                  <th className="px-4 py-3 text-right">Net Profit %</th>
                  <th className="px-4 py-3 text-right">Est. Net Profit</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleDateString()}{' '}
                      <span className="text-slate-200">{new Date(item.timestamp).toLocaleTimeString()}</span>
                    </td>
                    <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                      {item.routeDescription}
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {item.startingAmount.toLocaleString()} {item.baseCurrency}
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      +{item.grossProfitPercent.toFixed(3)}%
                    </td>
                    <td className="px-4 py-3 text-amber-400/90 whitespace-nowrap">
                      -{(item.feePercentTotal + item.slippagePercent).toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="font-bold text-emerald-400 text-sm">
                        +{item.netProfitPercent.toFixed(3)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-400 whitespace-nowrap">
                      +${item.netProfit.toFixed(2)} {item.baseCurrency}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => onSelectOpportunity(item)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition-colors"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
