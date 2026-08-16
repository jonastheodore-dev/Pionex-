import { useState } from 'react';
import { ShieldAlert, Radio, AlertTriangle, CheckCircle2, WifiOff, Cpu, Zap, Power, ShieldOff } from 'lucide-react';
import { EngineStats } from '../types';
import { toggleEmergencyStop } from '../services/api';

interface Props {
  stats: EngineStats | null;
  onEmergencyStopChanged?: (active: boolean) => void;
}

export function StatusBanner({ stats, onEmergencyStopChanged }: Props) {
  const [isTogglingStop, setIsTogglingStop] = useState(false);

  if (!stats) {
    return (
      <div id="status-banner-loading" className="bg-slate-900 border-b border-slate-800 px-4 py-2 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse"></span>
          <span>INITIALIZING PIONEX ENGINE...</span>
        </div>
      </div>
    );
  }

  const isConnected = stats.status === 'CONNECTED';
  const isStale = stats.status === 'STALE_DATA' || stats.isStale;
  const isDisconnected = stats.status === 'DISCONNECTED';
  const isConnecting = stats.status === 'CONNECTING';
  const isEmergencyStop = stats.emergencyStopActive;
  const isAutoExecution = stats.autoExecutionEnabled;

  const handleToggleEmergencyStop = async () => {
    try {
      setIsTogglingStop(true);
      const nextState = !isEmergencyStop;
      const res = await toggleEmergencyStop(nextState);
      onEmergencyStopChanged?.(res);
    } catch (err) {
      console.error('Failed to toggle emergency stop:', err);
    } finally {
      setIsTogglingStop(false);
    }
  };

  return (
    <div id="status-banner" className="bg-slate-950/90 backdrop-blur border-b border-slate-800/80 px-4 py-2 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Connection Status & Auto-Execution */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Bot Engine Autonomous Status */}
          <div
            id="bot-engine-status-badge"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-mono font-semibold tracking-wide border ${
              stats.engineHealthState === 'RUNNING'
                ? 'bg-emerald-950/90 text-emerald-300 border-emerald-800'
                : stats.engineHealthState === 'DEGRADED'
                ? 'bg-amber-950/90 text-amber-300 border-amber-800'
                : stats.engineHealthState === 'RECONNECTING'
                ? 'bg-orange-950/90 text-orange-300 border-orange-800 animate-pulse'
                : 'bg-rose-950/90 text-rose-300 border-rose-800'
            }`}
          >
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                stats.engineHealthState === 'RUNNING' ? 'bg-emerald-400' : stats.engineHealthState === 'DEGRADED' ? 'bg-amber-400' : 'bg-rose-400'
              }`}></span>
              <span className={`relative inline-flex rounded-full h-2 w-2 ${
                stats.engineHealthState === 'RUNNING' ? 'bg-emerald-500' : stats.engineHealthState === 'DEGRADED' ? 'bg-amber-500' : 'bg-rose-500'
              }`}></span>
            </span>
            <span className="text-[10px] text-slate-400 font-normal">ENGINE:</span>
            <span>{stats.engineHealthState || 'RUNNING'}</span>
          </div>

          {/* Server Autonomous Uptime */}
          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-300">
            <span className="text-slate-500">UPTIME:</span>
            <span className="text-cyan-400 font-bold">{stats.serverUptimeFormatted || `${stats.uptimeSeconds}s`}</span>
          </div>

          {isConnected && !isStale && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-900/90 text-emerald-400 border border-slate-800 font-mono font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
              <span>PIONEX FEED</span>
            </div>
          )}

          {isStale && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-950/80 text-amber-400 border border-amber-800/60 font-mono font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>STALE DATA ({Math.round(stats.dataAgeMs / 1000)}s)</span>
            </div>
          )}

          {isDisconnected && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-950/90 text-rose-300 border border-rose-800/80 font-mono font-bold tracking-wider animate-pulse">
              <WifiOff className="w-3.5 h-3.5 text-rose-400" />
              <span>DISCONNECTED</span>
            </div>
          )}

          {isConnecting && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-950/80 text-blue-400 border border-blue-800/60 font-mono font-semibold">
              <span className="h-2 w-2 rounded-full bg-blue-400 animate-ping"></span>
              <span>CONNECTING...</span>
            </div>
          )}

          {/* Auto Execution State */}
          <div
            id="status-auto-execution-badge"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono font-semibold text-[11px] ${
              isEmergencyStop
                ? 'bg-red-950/90 text-red-300 border-red-800 animate-pulse'
                : isAutoExecution
                ? 'bg-amber-950/90 text-amber-300 border-amber-800/80'
                : 'bg-slate-900 text-slate-400 border-slate-800'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${isAutoExecution && !isEmergencyStop ? 'text-amber-400 fill-amber-400' : 'text-slate-500'}`} />
            <span>AUTO-EXEC:</span>
            <span className={isEmergencyStop ? 'text-red-400 font-bold' : isAutoExecution ? 'text-amber-400 font-bold' : 'text-slate-400'}>
              {isEmergencyStop ? 'HALTED' : isAutoExecution ? 'ON' : 'OFF'}
            </span>
          </div>

          {/* WebSocket Status */}
          <div className="hidden sm:flex items-center gap-1.5 text-slate-400 font-mono">
            <Radio className={`w-3.5 h-3.5 ${stats.wsStatus === 'OPEN' ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span>WS:</span>
            <span className={stats.wsStatus === 'OPEN' ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
              {stats.wsStatus}
            </span>
          </div>
        </div>

        {/* Right: Real Rate Telemetry & Emergency Stop */}
        <div className="flex items-center flex-wrap gap-3">
          {/* Rate metrics */}
          <div className="flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded border border-slate-800 font-mono">
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400">SCANNER:</span>
            <span className="text-cyan-300 font-bold tracking-wider">
              {stats.calculationsPerSecond}{' '}
              <span className="text-[10px] text-slate-500 font-normal">evals/sec</span>
            </span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 font-mono text-slate-400">
            <span className="text-slate-500">QUALIFIED:</span>
            <span className="text-emerald-400 font-bold">
              {stats.selectedOpportunitiesCount}{' '}
              <span className="text-[10px] text-slate-500">(&ge;1.5%)</span>
            </span>
          </div>

          {/* Emergency Stop Button */}
          <button
            id="emergency-stop-header-btn"
            onClick={handleToggleEmergencyStop}
            disabled={isTogglingStop}
            className={`flex items-center gap-1.5 px-3 py-1 rounded font-mono font-bold text-xs tracking-wider transition-all duration-200 shadow-sm ${
              isEmergencyStop
                ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-900/50 animate-bounce'
                : 'bg-rose-950/90 hover:bg-rose-900 text-rose-300 border border-rose-800/80 hover:text-white'
            }`}
          >
            {isEmergencyStop ? (
              <>
                <ShieldAlert className="w-3.5 h-3.5 text-white" />
                <span>EMERGENCY STOPPED</span>
              </>
            ) : (
              <>
                <Power className="w-3.5 h-3.5 text-rose-400" />
                <span>EMERGENCY STOP</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
