import { useState, useEffect } from 'react';
import {
  GitFork,
  Cpu,
  Zap,
  Layers,
  ArrowRight,
  Calculator,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { ArbitrageOpportunity, EngineStats, TriangularRoute } from '../types';
import { fetchRoutes } from '../services/api';

interface Props {
  stats: EngineStats | null;
  onSelectOpportunity: (opp: ArbitrageOpportunity) => void;
}

export function ArbitrageScannerPage({ stats, onSelectOpportunity }: Props) {
  const [routes, setRoutes] = useState<TriangularRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBase, setSelectedBase] = useState('ALL');
  const [searchRoute, setSearchRoute] = useState('');

  useEffect(() => {
    fetchRoutes(200)
      .then((data) => {
        setRoutes(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const filteredRoutes = routes.filter((r) => {
    if (selectedBase !== 'ALL' && r.baseCurrency !== selectedBase) return false;
    if (searchRoute && !r.id.toLowerCase().includes(searchRoute.toLowerCase())) return false;
    return true;
  });

  return (
    <div id="arbitrage-scanner-page" className="space-y-6">
      {/* Scanner Overview & Engine Metrics */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-white font-mono flex items-center gap-2">
              <GitFork className="w-5 h-5 text-emerald-400" />
              Triangular Route Topology &amp; Execution Engine
            </h2>
            <p className="text-xs text-slate-400 font-mono">
              High-throughput calculation engine continuously mapping all 3-legged cyclic trading paths on Pionex
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 font-mono text-xs text-slate-300">
              <span className="text-slate-500">Live Rate:</span>{' '}
              <span className="text-cyan-400 font-bold">{stats?.calculationsPerSecond || 0} calc/sec</span>
            </div>
            <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 font-mono text-xs text-slate-300">
              <span className="text-slate-500">Indexed Routes:</span>{' '}
              <span className="text-emerald-400 font-bold">{stats?.totalValidTriangles || 0}</span>
            </div>
          </div>
        </div>

        {/* Engine Pipeline Steps */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-4 text-xs font-mono">
          <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
            <span className="text-emerald-400 font-bold block mb-1">1. PAIR GRAPH DISCOVERY</span>
            <p className="text-slate-400 text-[11px]">
              Extracts active symbols from Pionex OpenAPI and constructs bidirectional adjacency matrix.
            </p>
          </div>

          <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
            <span className="text-cyan-400 font-bold block mb-1">2. TRIANGLE COMPOSITION</span>
            <p className="text-slate-400 text-[11px]">
              Identifies all cycles (Base &rarr; A &rarr; B &rarr; Base) with valid bid/ask liquidity on both sides.
            </p>
          </div>

          <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
            <span className="text-purple-400 font-bold block mb-1">3. EVENT-DRIVEN TICK EVAL</span>
            <p className="text-slate-400 text-[11px]">
              Upon WebSocket ticker update, inverts affected routes and applies 3-tier fee/slippage models.
            </p>
          </div>

          <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
            <span className="text-amber-400 font-bold block mb-1">4. PROFIT THRESHOLD GATE</span>
            <p className="text-slate-400 text-[11px]">
              Filters opportunities exceeding target net profit (default &ge; 1.50%) and triggers logs.
            </p>
          </div>
        </div>
      </div>

      {/* Discovered Triangular Routes Explorer */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div className="p-4 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-white font-mono text-sm">Discovered Triangular Routes</h3>
            <span className="text-xs text-slate-400 font-mono">({filteredRoutes.length} matching)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Search route (e.g. BTC)..."
              value={searchRoute}
              onChange={(e) => setSearchRoute(e.target.value)}
              className="bg-slate-900 border border-slate-800 text-slate-200 text-xs font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-emerald-500 w-44"
            />

            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-xs font-mono">
              {['ALL', 'USDT', 'BTC', 'ETH', 'USDC'].map((base) => (
                <button
                  key={base}
                  onClick={() => setSelectedBase(base)}
                  className={`px-2 py-1 rounded ${
                    selectedBase === base ? 'bg-emerald-500/20 text-emerald-300 font-bold' : 'text-slate-400'
                  }`}
                >
                  {base}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400 font-mono text-xs flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
            <span>Indexing Pionex triangular pairs...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
            {filteredRoutes.slice(0, 48).map((route) => (
              <div
                key={route.id}
                className="bg-slate-950 p-3.5 rounded-lg border border-slate-800/90 hover:border-slate-700 transition-all font-mono text-xs flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-slate-400 font-bold text-[11px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800">
                      BASE: {route.baseCurrency}
                    </span>
                    <span className="text-[10px] text-emerald-400">3-Leg Cycle</span>
                  </div>

                  <h4 className="font-bold text-white text-sm">
                    {route.id.replace(/->/g, ' → ')}
                  </h4>

                  <div className="space-y-1 mt-2 text-[11px] text-slate-400">
                    <div className="flex items-center justify-between">
                      <span>Leg 1:</span>
                      <span className="text-slate-200 font-medium">
                        {route.action1} {route.pair1}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Leg 2:</span>
                      <span className="text-slate-200 font-medium">
                        {route.action2} {route.pair2}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Leg 3:</span>
                      <span className="text-slate-200 font-medium">
                        {route.action3} {route.pair3}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">Live Evaluated</span>
                  <span className="text-[11px] text-emerald-400 font-semibold">Active in Engine</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
