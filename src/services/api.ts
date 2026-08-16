import {
  AppSettings,
  ArbitrageOpportunity,
  EngineStats,
  ExecutionRecord,
  PionexAccountData,
  PionexTicker,
  PreExecutionVerification,
  RouteComparisonRecord,
  SystemLog,
  TriangularRoute,
} from '../types';

export async function fetchStatus(): Promise<EngineStats> {
  const res = await fetch('/api/status');
  if (!res.ok) throw new Error('Failed to fetch engine status');
  const json = await res.json();
  return json.data;
}

export async function fetchTickers(search?: string, limit = 200): Promise<PionexTicker[]> {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  params.set('limit', String(limit));
  const res = await fetch(`/api/market/tickers?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch market tickers');
  const json = await res.json();
  return json.data;
}

export async function fetchDepth(symbol: string): Promise<{ bids: [number, number][]; asks: [number, number][]; timestamp: number }> {
  const res = await fetch(`/api/market/depth/${encodeURIComponent(symbol)}`);
  if (!res.ok) throw new Error(`Failed to fetch depth for ${symbol}`);
  const json = await res.json();
  return json.data;
}

export async function fetchRoutes(limit = 100): Promise<TriangularRoute[]> {
  const res = await fetch(`/api/scanner/routes?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch scanner routes');
  const json = await res.json();
  return json.data;
}

export async function fetchComparisons(limit = 50): Promise<RouteComparisonRecord[]> {
  const res = await fetch(`/api/scanner/comparisons?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch comparisons');
  const json = await res.json();
  return json.data;
}

export async function fetchLiveOpportunities(limit = 50): Promise<ArbitrageOpportunity[]> {
  const res = await fetch(`/api/opportunities/live?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch live opportunities');
  const json = await res.json();
  return json.data;
}

export async function fetchSelectedOpportunities(limit = 50): Promise<ArbitrageOpportunity[]> {
  const res = await fetch(`/api/opportunities/selected?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch selected opportunities');
  const json = await res.json();
  return json.data;
}

export async function verifyOpportunityBeforeExecution(
  opportunity: ArbitrageOpportunity,
  tradeAmount?: number
): Promise<PreExecutionVerification> {
  const res = await fetch('/api/execution/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ opportunity, tradeAmount }),
  });
  if (!res.ok) throw new Error('Failed to verify opportunity');
  const json = await res.json();
  return json.data;
}

export async function executeOpportunity(
  opportunity: ArbitrageOpportunity,
  mode: 'MANUAL' | 'AUTOMATIC' = 'MANUAL'
): Promise<ExecutionRecord> {
  const res = await fetch('/api/execution/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ opportunity, mode }),
  });
  const json = await res.json();
  return json.data;
}

export async function toggleEmergencyStop(active?: boolean): Promise<boolean> {
  const res = await fetch('/api/execution/emergency-stop', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active }),
  });
  if (!res.ok) throw new Error('Failed to toggle emergency stop');
  const json = await res.json();
  return json.emergencyStop;
}

export async function fetchExecutionHistory(limit = 100): Promise<{
  history: ExecutionRecord[];
  stats: {
    total: number;
    completed: number;
    profitable: number;
    totalRealizedNetProfit: number;
    todayLossUsd: number;
    activeCount: number;
  };
}> {
  const res = await fetch(`/api/execution/history?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch execution history');
  const json = await res.json();
  return {
    history: json.data,
    stats: json.stats,
  };
}

export async function clearExecutionHistory(): Promise<void> {
  await fetch('/api/execution/history', { method: 'DELETE' });
}

export async function fetchHistory(limit = 100, minProfit?: number, baseCurrency?: string): Promise<{
  history: ArbitrageOpportunity[];
  stats: {
    totalRecorded: number;
    profitableCount: number;
    maxProfitPercent: number;
    averageProfitPercent: number;
  };
}> {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  if (minProfit !== undefined) params.set('minProfit', String(minProfit));
  if (baseCurrency) params.set('baseCurrency', baseCurrency);
  const res = await fetch(`/api/opportunities/history?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch opportunity history');
  const json = await res.json();
  return {
    history: json.data,
    stats: json.stats,
  };
}

export async function clearHistory(): Promise<void> {
  await fetch('/api/opportunities/history', { method: 'DELETE' });
}

export async function fetchSettings(): Promise<AppSettings> {
  const res = await fetch('/api/settings');
  if (!res.ok) throw new Error('Failed to fetch settings');
  const json = await res.json();
  return json.data;
}

export async function saveSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error('Failed to save settings');
  const json = await res.json();
  return json.data;
}

export async function fetchAccountBalances(): Promise<PionexAccountData> {
  const res = await fetch('/api/account/balances');
  if (!res.ok) throw new Error('Failed to fetch account balances');
  const json = await res.json();
  return json.data;
}

export async function refreshAccountBalances(): Promise<{ success: boolean; message: string; data: PionexAccountData }> {
  const res = await fetch('/api/account/refresh', { method: 'POST' });
  const json = await res.json();
  return {
    success: json.success,
    message: json.message || '',
    data: json.data,
  };
}

export async function fetchCredentialsStatus(): Promise<{
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR' | 'UNCONFIGURED' | 'FETCHING';
  hasApiKey: boolean;
  apiKeyMasked: string;
  lastSuccessfulRequest?: number;
  errorMessage?: string;
}> {
  const res = await fetch('/api/credentials');
  if (!res.ok) throw new Error('Failed to fetch credentials status');
  const json = await res.json();
  return json.data;
}

export async function testCredentials(apiKey: string, apiSecret: string): Promise<{ valid: boolean; message: string }> {
  const res = await fetch('/api/credentials/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, apiSecret }),
  });
  const json = await res.json();
  return { valid: json.valid, message: json.message || json.error };
}

export async function saveCredentials(apiKey: string, apiSecret: string): Promise<{ success: boolean; message: string; data: PionexAccountData }> {
  const res = await fetch('/api/credentials/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey, apiSecret }),
  });
  const json = await res.json();
  return {
    success: json.success,
    message: json.message || '',
    data: json.data,
  };
}

export async function disconnectCredentials(): Promise<void> {
  const res = await fetch('/api/credentials/disconnect', { method: 'POST' });
  if (!res.ok) throw new Error('Failed to disconnect credentials');
}

export async function fetchLogs(limit = 100, category?: string, level?: string): Promise<SystemLog[]> {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  if (category) params.set('category', category);
  if (level) params.set('level', level);
  const res = await fetch(`/api/logs?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch logs');
  const json = await res.json();
  return json.data;
}

export async function clearLogs(): Promise<void> {
  await fetch('/api/logs', { method: 'DELETE' });
}
