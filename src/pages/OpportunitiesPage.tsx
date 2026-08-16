import { useState } from 'react';
import {
  Zap,
  Filter,
  ArrowUpDown,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Clock,
  Layers,
  Play,
} from 'lucide-react';
import { ArbitrageOpportunity, EngineStats } from '../types';

interface Props {
  opportunities: ArbitrageOpportunity[];
  selectedOpportunities?: ArbitrageOpportunity[];
  stats: EngineStats | null;
  onSelectOpportunity: (opp: ArbitrageOpportunity) => void;
}

export function OpportunitiesPage({
  opportunities,
  selectedOpportunities = [],
  stats,
  onSelectOpportunity,
}: Props) {
  const [activeTab, setActiveTab] = useState<'SELECTED' | 'ALL'>('SELECTED');
  const [minProfitFilter, setMinProfitFilter] = useState<number>(0);
  const [selectedBase, setSelectedBase] = useState('ALL');
  const [search, setSearch] = useState('');

  const dataset = activeTab === 'SELECTED' ? selectedOpportunities : opportunities;

  const filtered = dataset.filter((opp) => {
    if (activeTab === 'ALL' && opp.netProfitPercent < minProfitFilter) return false;
    if (selectedBase !== 'ALL' && opp.baseCurrency !== selectedBase) return false;
    if (search && !opp.routeDescription.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div id="opportunities-page" className="space-y-6">
      {/* Header & Mode Tabs */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white font-mono flex items-center gap-2">
            <Zap className="w-5 h-5 text-emerald-400" />
            Pionex Arbitrage Opportunities
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            {activeTab === 'SELECTED'
              ? `Showing ONLY filtered qualifying opportunities meeting the ≥ ${(stats?.minNetProfitPercent ?? 0.5).toFixed(2)}% net profit threshold.`
              : 'Showing all active triangular spreads detected across Pionex spot order books.'}
          </p>
        </div>

        {/* Primary View Toggle */}
        <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-1 font-mono text-xs">
          <button
            id="tab-selected-opportunities"
            onClick={() => setActiveTab('SELECTED')}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 font-bold transition-all ${
              activeTab === 'SELECTED'
                ? 'bg-emerald-600 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Selected Qualified ({selectedOpportunities.length})</span>
          </button>
          <button
            id="tab-all-opportunities"
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
              activeTab === 'ALL'
                ? 'bg-slate-800 text-slate-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>All Detected ({opportunities.length})</span>
          </button>
        </div>
      </div>

      {/* Filter Controls (for All Spreads mode) */}
      {activeTab === 'ALL' && (
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Net Profit Filter:</span>
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
              {[
                { label: 'All Spreads', val: -1 },
                { label: '> 0.0%', val: 0 },
                { label: '≥ 0.25%', val: 0.25 },
                { label: '≥ 0.50% (Target)', val: 0.5 },
                { label: '≥ 1.0%', val: 1.0 },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => setMinProfitFilter(item.val)}
                  className={`px-2.5 py-1 rounded ${
                    minProfitFilter === item.val
                      ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedBase}
              onChange={(e) => setSelectedBase(e.target.value)}
              className="bg-slate-950 border border-slate-800 text-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Base Currencies</option>
              <option value="USDT">USDT</option>
              <option value="BTC">BTC</option>
              <option value="ETH">ETH</option>
              <option value="USDC">USDC</option>
            </select>
          </div>
        </div>
      )}

      {/* Main Opportunities Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-slate-400 font-mono text-xs space-y-2">
            <Zap className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="font-bold text-slate-300">
              {activeTab === 'SELECTED'
                ? 'No opportunities currently exceed the &ge; 1.50% net profit threshold.'
                : 'No active opportunities matching current filter.'}
            </p>
            <p className="text-slate-500 max-w-sm mx-auto">
              The engine is scanning {stats?.totalValidTriangles || 0} routes continuously at {stats?.calculationsPerSecond || 0} calculations/sec.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Route Pattern</th>
                  <th className="px-4 py-3">Capital</th>
                  <th className="px-4 py-3">Gross %</th>
                  <th className="px-4 py-3">Est. Fees</th>
                  <th className="px-4 py-3">Est. Slippage</th>
                  <th className="px-4 py-3 text-right">Net Profit %</th>
                  <th className="px-4 py-3 text-right">Est. Net Profit</th>
                  <th className="px-4 py-3 text-center">Freshness</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filtered.map((opp) => (
                  <tr key={opp.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-400">&Delta;</span>
                        <span>{opp.routeDescription}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {opp.startingAmount.toLocaleString()} {opp.baseCurrency}
                    </td>

                    <td className="px-4 py-3 text-slate-200 whitespace-nowrap">
                      +{opp.grossProfitPercent.toFixed(3)}%
                    </td>

                    <td className="px-4 py-3 text-amber-400/90 whitespace-nowrap">
                      -{opp.feePercentTotal.toFixed(2)}%
                    </td>

                    <td className="px-4 py-3 text-amber-400/90 whitespace-nowrap">
                      -{opp.slippagePercent.toFixed(2)}%
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          opp.netProfitPercent >= 1.5
                            ? 'text-emerald-400 font-extrabold text-sm'
                            : opp.netProfitPercent > 0
                            ? 'text-emerald-500'
                            : 'text-rose-400'
                        }`}
                      >
                        {opp.netProfitPercent >= 0 ? '+' : ''}
                        {opp.netProfitPercent.toFixed(3)}%
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right font-semibold text-emerald-400 whitespace-nowrap">
                      +{opp.netProfit.toFixed(2)} {opp.baseCurrency}
                    </td>

                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          opp.status === 'LIVE'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : 'bg-amber-950 text-amber-400 border border-amber-800'
                        }`}
                      >
                        {Math.round(opp.dataFreshnessMs)}ms &bull; {opp.status}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => onSelectOpportunity(opp)}
                        className={`px-3 py-1 rounded-md font-bold text-xs transition-colors shadow-sm ${
                          opp.netProfitPercent >= 1.5
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        {opp.netProfitPercent >= 1.5 ? 'Verify & Execute' : 'View Legs'}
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
