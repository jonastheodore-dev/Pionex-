import { useEffect, useState } from 'react';
import { X, RefreshCw, BarChart2, Radio } from 'lucide-react';
import { fetchDepth } from '../services/api';

interface Props {
  symbol: string | null;
  onClose: () => void;
}

export function DepthModal({ symbol, onClose }: Props) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{ bids: [number, number][]; asks: [number, number][]; timestamp: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!symbol) return;
    let isMounted = true;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        const res = await fetchDepth(symbol);
        if (isMounted) {
          setData(res);
          setLoading(false);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to fetch depth');
          setLoading(false);
        }
      }
    };

    load();
    const interval = setInterval(load, 2000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [symbol]);

  if (!symbol) return null;

  const maxBidVol = data ? Math.max(...data.bids.map((b) => b[1]), 1) : 1;
  const maxAskVol = data ? Math.max(...data.asks.map((a) => a[1]), 1) : 1;

  return (
    <div
      id="depth-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        id="depth-modal-content"
        className="bg-slate-900 border border-slate-700/80 rounded-xl max-w-2xl w-full shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BarChart2 className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white font-mono flex items-center gap-2">
                {symbol} <span className="text-xs text-slate-400 font-normal">Real-Time Pionex Depth Ladder</span>
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                Official Pionex Order Book &bull; Auto-refreshing every 2s
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {loading && !data && (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
              <span className="text-xs font-mono">Fetching Pionex Order Book...</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-lg bg-rose-950/50 border border-rose-800 text-rose-300 text-xs font-mono">
              {error}
            </div>
          )}

          {data && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
              {/* Bids (Buy Orders) */}
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-slate-400 font-semibold">
                  <span className="text-emerald-400">BIDS (BUY)</span>
                  <span>QTY</span>
                </div>
                <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
                  {data.bids.slice(0, 15).map(([price, qty], idx) => {
                    const pct = (qty / maxBidVol) * 100;
                    return (
                      <div key={idx} className="relative flex items-center justify-between py-0.5 px-1 rounded overflow-hidden">
                        <div
                          className="absolute inset-y-0 right-0 bg-emerald-500/10 pointer-events-none"
                          style={{ width: `${pct}%` }}
                        />
                        <span className="text-emerald-400 font-semibold relative z-10">
                          {price < 0.01 ? price.toFixed(8) : price.toFixed(4)}
                        </span>
                        <span className="text-slate-300 relative z-10">{qty.toFixed(4)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Asks (Sell Orders) */}
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-slate-400 font-semibold">
                  <span className="text-rose-400">ASKS (SELL)</span>
                  <span>QTY</span>
                </div>
                <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
                  {data.asks.slice(0, 15).map(([price, qty], idx) => {
                    const pct = (qty / maxAskVol) * 100;
                    return (
                      <div key={idx} className="relative flex items-center justify-between py-0.5 px-1 rounded overflow-hidden">
                        <div
                          className="absolute inset-y-0 right-0 bg-rose-500/10 pointer-events-none"
                          style={{ width: `${pct}%` }}
                        />
                        <span className="text-rose-400 font-semibold relative z-10">
                          {price < 0.01 ? price.toFixed(8) : price.toFixed(4)}
                        </span>
                        <span className="text-slate-300 relative z-10">{qty.toFixed(4)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-slate-400 text-xs font-mono">
          <span>Source: Pionex OpenAPI</span>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
