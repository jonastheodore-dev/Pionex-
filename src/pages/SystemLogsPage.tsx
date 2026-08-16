import { useState, useEffect } from 'react';
import {
  Terminal,
  Filter,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { SystemLog } from '../types';
import { fetchLogs, clearLogs } from '../services/api';

export function SystemLogsPage() {
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>('ALL');
  const [level, setLevel] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);

  const loadData = async () => {
    try {
      const data = await fetchLogs(
        200,
        category === 'ALL' ? undefined : category,
        level === 'ALL' ? undefined : level
      );
      setLogs(data);
      setLoading(false);
    } catch (err) {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 2000);
    return () => clearInterval(interval);
  }, [category, level]);

  const handleClear = async () => {
    await clearLogs();
    setLogs([]);
  };

  const filteredLogs = logs.filter((l) => {
    if (search && !l.message.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div id="system-logs-page" className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white font-mono flex items-center gap-2">
            <Terminal className="w-5 h-5 text-emerald-400" />
            System Event &amp; Diagnostic Logs
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            Auditable log stream tracking WebSocket handshakes, route indexing, and spread discoveries
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search logs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500 rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:border-emerald-500 w-36"
            />
          </div>

          {/* Category */}
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Categories</option>
            <option value="CONNECTION">Connection</option>
            <option value="SUBSCRIPTION">Subscription</option>
            <option value="SCANNER">Scanner</option>
            <option value="API">API</option>
            <option value="STALE">Stale Checks</option>
            <option value="CONFIG">Config</option>
          </select>

          {/* Level */}
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Levels</option>
            <option value="SUCCESS">Success</option>
            <option value="INFO">Info</option>
            <option value="WARN">Warn</option>
            <option value="ERROR">Error</option>
          </select>

          <button
            onClick={handleClear}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center gap-1 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Terminal View */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800 text-slate-500 text-[11px]">
          <span>SYSTEM LOG STREAM (AUTO-REFRESHING 2s)</span>
          <span className="flex items-center gap-1 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Credentials Redacted
          </span>
        </div>

        <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-2">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-slate-600">No logs matching the current criteria.</div>
          ) : (
            filteredLogs.map((log) => {
              const timeStr = new Date(log.timestamp).toLocaleTimeString();
              let levelColor = 'text-slate-400';
              let badgeColor = 'bg-slate-800 text-slate-300';

              if (log.level === 'SUCCESS') {
                levelColor = 'text-emerald-400';
                badgeColor = 'bg-emerald-950 text-emerald-400 border border-emerald-800';
              } else if (log.level === 'WARN') {
                levelColor = 'text-amber-400';
                badgeColor = 'bg-amber-950 text-amber-400 border border-amber-800';
              } else if (log.level === 'ERROR') {
                levelColor = 'text-rose-400';
                badgeColor = 'bg-rose-950 text-rose-400 border border-rose-800';
              }

              return (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 py-1 px-2 rounded hover:bg-slate-900/60 transition-colors"
                >
                  <span className="text-slate-500 shrink-0 select-none">[{timeStr}]</span>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold shrink-0 ${badgeColor}`}>
                    {log.category}
                  </span>
                  <span className={`${levelColor} break-all flex-1 leading-relaxed`}>
                    {log.message}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
