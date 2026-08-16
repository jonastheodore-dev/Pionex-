import { useState, useEffect } from 'react';
import { Search, TrendingUp, BarChart2, RefreshCw, Radio, Layers, Filter } from 'lucide-react';
import { PionexTicker } from '../types';
import { fetchTickers } from '../services/api';

interface Props {
  onOpenDepth: (symbol: string) => void;
}

export function LiveMarketPage({ onOpenDepth }: Props) {
  const [tickers, setTickers] = useState<PionexTicker[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedQuote, setSelectedQuote] = useState('ALL');
  const [sortBy, setSortBy] = useState<'volume' | 'spread' | 'price' | 'symbol'>('volume');

  const loadData = async () => {
    try {
      const data = await fetchTickers(search, 300);
      setTickers(data);
      setLoading(false);
    } catch (err) {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, [search]);

  // Filter by quote currency
  const filtered = tickers.filter((t) => {
    if (selectedQuote === 'ALL') return true;
    return t.symbol.endsWith(`_${selectedQuote}`);
  });

  // Sort
  filtered.sort((a, b) => {
    if (sortBy === 'volume') return b.amount - a.amount;
    if (sortBy === 'price') return b.close - a.close;
    if (sortBy === 'spread') {
      const spreadA = ((a.ask - a.bid) / a.ask) * 100;
      const spreadB = ((b.ask - b.bid) / b.ask) * 100;
      return spreadB - spreadA;
    }
    return a.symbol.localeCompare(b.symbol);
  });

  return (
    <div id="live-market-page" className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white font-mono flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            Pionex Live Spot Markets
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            Direct streaming ticker prices &amp; order-book spreads across all active Pionex pairs
          </p>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search symbol (e.g. BTC)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500 text-xs font-mono rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:border-emerald-500 w-48"
            />
          </div>

          {/* Quote Tabs */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-xs font-mono">
            {['ALL', 'USDT', 'BTC', 'ETH', 'USDC'].map((q) => (
              <button
                key={q}
                onClick={() => setSelectedQuote(q)}
                className={`px-2.5 py-1 rounded ${
                  selectedQuote === q
                    ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          {/* Sort Selector */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-slate-950 border border-slate-800 text-slate-300 text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
          >
            <option value="volume">Sort: 24h Volume</option>
            <option value="spread">Sort: Spread %</option>
            <option value="price">Sort: Price</option>
            <option value="symbol">Sort: Symbol</option>
          </select>
        </div>
      </div>

      {/* Tickers Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        {loading && tickers.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
            <span className="text-xs font-mono">Loading Pionex market pairs...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Trading Pair</th>
                  <th className="px-4 py-3">Bid Price</th>
                  <th className="px-4 py-3">Ask Price</th>
                  <th className="px-4 py-3">Spread ($ / %)</th>
                  <th className="px-4 py-3">Last Close</th>
                  <th className="px-4 py-3 text-right">24h 24h Amount ($)</th>
                  <th className="px-4 py-3 text-center">Data Stream</th>
                  <th className="px-4 py-3 text-right">Order Book</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filtered.map((t) => {
                  const spread = t.ask - t.bid;
                  const spreadPct = t.ask > 0 ? (spread / t.ask) * 100 : 0;
                  const ageMs = Date.now() - t.timestamp;

                  return (
                    <tr key={t.symbol} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{t.symbol}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-emerald-400 font-semibold whitespace-nowrap">
                        {t.bid < 0.01 ? t.bid.toFixed(8) : t.bid.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                      </td>

                      <td className="px-4 py-3 text-rose-400 font-semibold whitespace-nowrap">
                        {t.ask < 0.01 ? t.ask.toFixed(8) : t.ask.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-slate-300">
                          {spread < 0.01 ? spread.toFixed(6) : spread.toFixed(2)}
                        </span>{' '}
                        <span className="text-[11px] text-slate-500">
                          ({spreadPct.toFixed(3)}%)
                        </span>
                      </td>

                      <td className="px-4 py-3 text-slate-200 font-medium whitespace-nowrap">
                        ${t.close < 0.01 ? t.close.toFixed(8) : t.close.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                      </td>

                      <td className="px-4 py-3 text-right text-slate-400 whitespace-nowrap">
                        ${Math.round(t.amount).toLocaleString()}
                      </td>

                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-950 text-slate-400 border border-slate-800">
                          {t.source} &bull; {Math.round(ageMs / 1000)}s
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => onOpenDepth(t.symbol)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 ml-auto transition-colors"
                        >
                          <BarChart2 className="w-3 h-3 text-emerald-400" />
                          <span>Depth</span>
                        </button>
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
