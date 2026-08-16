import { useState, useEffect, useRef } from 'react';
import { Navigation, NavTab } from './components/Navigation';
import { StatusBanner } from './components/StatusBanner';
import { OpportunityModal } from './components/OpportunityModal';
import { DepthModal } from './components/DepthModal';
import { DashboardPage } from './pages/DashboardPage';
import { LiveMarketPage } from './pages/LiveMarketPage';
import { ArbitrageScannerPage } from './pages/ArbitrageScannerPage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import { OpportunityHistoryPage } from './pages/OpportunityHistoryPage';
import { ConnectionPage } from './pages/ConnectionPage';
import { AccountBalancesPage } from './pages/AccountBalancesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SystemLogsPage } from './pages/SystemLogsPage';
import { ArbitrageOpportunity, EngineStats, PionexAccountData, RouteComparisonRecord } from './types';
import { fetchStatus, fetchLiveOpportunities, fetchSelectedOpportunities, fetchAccountBalances, fetchComparisons } from './services/api';

export default function App() {
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [stats, setStats] = useState<EngineStats | null>(null);
  const [accountData, setAccountData] = useState<PionexAccountData | null>(null);
  const [opportunities, setOpportunities] = useState<ArbitrageOpportunity[]>([]);
  const [selectedOpportunities, setSelectedOpportunities] = useState<ArbitrageOpportunity[]>([]);
  const [comparisons, setComparisons] = useState<RouteComparisonRecord[]>([]);
  const [selectedOpportunity, setSelectedOpportunity] = useState<ArbitrageOpportunity | null>(null);
  const [depthSymbol, setDepthSymbol] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    // Initial fetch
    fetchStatus().then(setStats).catch(() => {});
    fetchLiveOpportunities().then(setOpportunities).catch(() => {});
    fetchSelectedOpportunities().then(setSelectedOpportunities).catch(() => {});
    fetchAccountBalances().then(setAccountData).catch(() => {});
    fetchComparisons(20).then(setComparisons).catch(() => {});

    // Setup Server-Sent Events (SSE) for low-latency live streaming
    try {
      const es = new EventSource('/api/stream');
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.stats) {
            setStats(payload.stats);
          }
          if (payload.opportunities) {
            setOpportunities(payload.opportunities);
          }
          if (payload.selectedOpportunities) {
            setSelectedOpportunities(payload.selectedOpportunities);
          }
          if (payload.comparisons) {
            setComparisons(payload.comparisons);
          }
          if (payload.account) {
            setAccountData(payload.account);
          }
        } catch (err) {
          // ignore parse error
        }
      };

      es.onerror = () => {
        // Fallback to polling if SSE drops temporarily
      };
    } catch (err) {
      console.warn('SSE not supported or failed to connect, falling back to polling');
    }

    // Polling fallback every 2s
    const pollInterval = setInterval(() => {
      fetchStatus().then(setStats).catch(() => {});
      fetchLiveOpportunities().then(setOpportunities).catch(() => {});
      fetchSelectedOpportunities().then(setSelectedOpportunities).catch(() => {});
      fetchAccountBalances().then(setAccountData).catch(() => {});
    }, 2000);

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      clearInterval(pollInterval);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-black">
      {/* Top Status & Telemetry Bar */}
      <StatusBanner stats={stats} />

      {/* Main App Header & Navigation Tabs */}
      <Navigation
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        stats={stats}
        accountData={accountData}
      />

      {/* Page Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {currentTab === 'dashboard' && (
          <DashboardPage
            stats={stats}
            accountData={accountData}
            opportunities={opportunities}
            selectedOpportunities={selectedOpportunities}
            comparisons={comparisons}
            onSelectOpportunity={setSelectedOpportunity}
            onNavigate={setCurrentTab}
          />
        )}

        {currentTab === 'market' && (
          <LiveMarketPage onOpenDepth={setDepthSymbol} />
        )}

        {currentTab === 'scanner' && (
          <ArbitrageScannerPage
            stats={stats}
            onSelectOpportunity={setSelectedOpportunity}
          />
        )}

        {currentTab === 'opportunities' && (
          <OpportunitiesPage
            opportunities={opportunities}
            selectedOpportunities={selectedOpportunities}
            stats={stats}
            onSelectOpportunity={setSelectedOpportunity}
          />
        )}

        {currentTab === 'history' && (
          <OpportunityHistoryPage onSelectOpportunity={setSelectedOpportunity} />
        )}

        {currentTab === 'account' && (
          <AccountBalancesPage
            accountData={accountData}
            onNavigate={setCurrentTab}
            onUpdateAccount={setAccountData}
          />
        )}

        {currentTab === 'connection' && (
          <ConnectionPage
            stats={stats}
            accountData={accountData}
            onNavigate={setCurrentTab}
            onUpdateAccount={setAccountData}
          />
        )}

        {currentTab === 'settings' && <SettingsPage />}

        {currentTab === 'logs' && <SystemLogsPage />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-4 text-center text-xs text-slate-600 font-mono">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            Pionex Real-Time Triangular Arbitrage Monitor &bull; 100% Real Exchange Feed
          </span>
          <span className="text-slate-500">
            Engine Rate: {stats?.calculationsPerSecond || 0} evals/sec &bull; Uptime: {stats?.uptimeSeconds || 0}s
          </span>
        </div>
      </footer>

      {/* Modals */}
      <OpportunityModal
        opportunity={selectedOpportunity}
        onClose={() => setSelectedOpportunity(null)}
      />

      <DepthModal
        symbol={depthSymbol}
        onClose={() => setDepthSymbol(null)}
      />
    </div>
  );
}
