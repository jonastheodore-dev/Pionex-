import { Router, Request, Response } from 'express';
import { pionexClient } from '../pionex/client';
import { pionexAccountService } from '../pionex/account';
import { arbitrageEngine } from '../arbitrage/engine';
import { settingsManager } from '../arbitrage/settings';
import { historyManager } from '../arbitrage/history';
import { executionEngine } from '../arbitrage/execution';
import { logger } from '../logger';

export const apiRouter = Router();

// 1. Connection & Engine Status
apiRouter.get('/status', (req: Request, res: Response) => {
  const stats = arbitrageEngine.getStats();
  res.json({
    success: true,
    data: stats,
  });
});

// 2. Real Pionex Market Tickers
apiRouter.get('/market/tickers', (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.toUpperCase() : '';
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 200;
  let tickers = pionexClient.getTickers();

  if (search) {
    tickers = tickers.filter((t) => t.symbol.includes(search));
  }

  // Sort by volume or symbol
  tickers.sort((a, b) => b.amount - a.amount);

  res.json({
    success: true,
    count: tickers.length,
    data: tickers.slice(0, limit),
  });
});

// 3. Real Pionex Order Book Depth
apiRouter.get('/market/depth/:symbol', async (req: Request, res: Response) => {
  const symbol = req.params.symbol;
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
  const depth = await pionexClient.fetchOrderBookDepth(symbol, limit);

  if (!depth) {
    return res.status(404).json({
      success: false,
      error: `Could not fetch order book depth for ${symbol} from Pionex.`,
    });
  }

  res.json({
    success: true,
    symbol,
    data: depth,
  });
});

// 4. Scanner Routes & Live Comparisons
apiRouter.get('/scanner/routes', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
  const routes = arbitrageEngine.getRoutes(limit);
  res.json({
    success: true,
    count: routes.length,
    data: routes,
  });
});

apiRouter.get('/scanner/comparisons', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
  const comparisons = arbitrageEngine.getRecentComparisons(limit);
  res.json({
    success: true,
    count: comparisons.length,
    data: comparisons,
  });
});

// Scanner Health Diagnostics
apiRouter.get('/scanner/health', (req: Request, res: Response) => {
  const stats = arbitrageEngine.getStats();
  res.json({
    success: true,
    data: {
      connectionStatus: stats.status,
      wsStatus: stats.wsStatus,
      symbolsLoaded: stats.totalSymbolsAvailable,
      tickersReceived: stats.activeSymbolsSubscribed,
      tickersWithBidAsk: stats.tickersWithBidAsk,
      tickersStale: stats.tickersStale,
      totalTriangles: stats.totalValidTriangles,
      completeRoutes: stats.completeRoutesCount,
      incompleteRoutes: stats.incompleteRoutesCount,
      calculationsPerSecond: stats.calculationsPerSecond,
      uniqueRoutesPerSec: stats.uniqueRoutesPerSec,
      repeatedEvaluationsPerSec: stats.repeatedEvaluationsPerSec,
      missingTickerList: stats.missingTickerList || [],
    },
  });
});

// 5. Active & Selected Opportunities
apiRouter.get('/opportunities/live', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
  const opps = arbitrageEngine.getActiveOpportunities(limit);
  res.json({
    success: true,
    count: opps.length,
    data: opps,
  });
});

apiRouter.get('/opportunities/selected', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
  const opps = arbitrageEngine.getSelectedOpportunities(limit);
  res.json({
    success: true,
    count: opps.length,
    data: opps,
  });
});

apiRouter.get('/scanner/qualifying', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
  const opps = arbitrageEngine.getSelectedOpportunities(limit);
  res.json({
    success: true,
    count: opps.length,
    data: opps,
  });
});

// 6. Opportunity History
apiRouter.get('/opportunities/history', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
  const minProfit = req.query.minProfit ? parseFloat(req.query.minProfit as string) : undefined;
  const baseCurrency = typeof req.query.baseCurrency === 'string' ? req.query.baseCurrency : undefined;

  const history = historyManager.getHistory(limit, minProfit, baseCurrency);
  const stats = historyManager.getStats();

  res.json({
    success: true,
    stats,
    count: history.length,
    data: history,
  });
});

apiRouter.delete('/opportunities/history', (req: Request, res: Response) => {
  historyManager.clearHistory();
  res.json({ success: true, message: 'History cleared' });
});

// 7. Stage 3 & Stage 4 Execution API
apiRouter.post('/execution/verify', async (req: Request, res: Response) => {
  const { opportunity, tradeAmount } = req.body;
  if (!opportunity || !opportunity.routeId) {
    return res.status(400).json({ success: false, error: 'Opportunity object with routeId is required' });
  }

  const verification = await executionEngine.verifyOpportunity(opportunity, tradeAmount);
  res.json({
    success: true,
    data: verification,
  });
});

apiRouter.post('/execution/execute', async (req: Request, res: Response) => {
  const { opportunity, mode = 'MANUAL' } = req.body;
  if (!opportunity || !opportunity.routeId) {
    return res.status(400).json({ success: false, error: 'Opportunity object with routeId is required' });
  }

  const record = await executionEngine.executeOpportunity(opportunity, mode);
  res.json({
    success: record.status === 'COMPLETED',
    data: record,
  });
});

apiRouter.post('/execution/emergency-stop', (req: Request, res: Response) => {
  const { active } = req.body;
  const state = active !== undefined ? Boolean(active) : !executionEngine.isEmergencyStopActive();
  executionEngine.setEmergencyStop(state);
  res.json({
    success: true,
    emergencyStop: state,
    message: state ? 'Emergency Stop Activated' : 'Emergency Stop Deactivated',
  });
});

apiRouter.get('/execution/history', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
  const history = executionEngine.getExecutionHistory(limit);
  const stats = executionEngine.getStats();
  res.json({
    success: true,
    stats,
    count: history.length,
    data: history,
  });
});

apiRouter.delete('/execution/history', (req: Request, res: Response) => {
  executionEngine.clearHistory();
  res.json({ success: true, message: 'Execution history cleared' });
});

// 8. Settings
apiRouter.get('/settings', (req: Request, res: Response) => {
  const settings = settingsManager.getSettings();
  res.json({
    success: true,
    data: settings,
  });
});

apiRouter.post('/settings', (req: Request, res: Response) => {
  const partial = req.body;
  const updated = settingsManager.updateSettings(partial);
  if (partial.targetBaseCurrencies) {
    arbitrageEngine.rebuildRoutes();
  }
  res.json({
    success: true,
    data: updated,
  });
});

// 9. Authenticated Account Balances
apiRouter.get('/account/balances', (req: Request, res: Response) => {
  const accountData = pionexAccountService.getAccountData();
  res.json({
    success: true,
    data: accountData,
  });
});

apiRouter.post('/account/refresh', async (req: Request, res: Response) => {
  const result = await pionexAccountService.fetchAccountBalances();
  const accountData = pionexAccountService.getAccountData();
  res.json({
    success: result.success,
    message: result.message,
    data: accountData,
  });
});

// 10. Credentials & Connection Management
apiRouter.get('/credentials', (req: Request, res: Response) => {
  const accountData = pionexAccountService.getAccountData();
  res.json({
    success: true,
    data: {
      status: accountData.status,
      hasApiKey: accountData.hasCredentials,
      apiKeyMasked: accountData.apiKeyMasked,
      lastSuccessfulRequest: accountData.lastSuccessfulRequest,
      errorMessage: accountData.errorMessage,
    },
  });
});

apiRouter.post('/credentials/test', async (req: Request, res: Response) => {
  const { apiKey, apiSecret } = req.body;
  if (!apiKey || !apiSecret) {
    return res.status(400).json({
      success: false,
      error: 'Both API Key and API Secret are required to test credentials.',
    });
  }

  const isValid = await pionexClient.testCredentials(apiKey, apiSecret);
  res.json({
    success: true,
    valid: isValid,
    message: isValid
      ? 'Pionex API credentials verified successfully with account read access.'
      : 'Invalid Pionex API Key/Secret signature, or IP address not whitelisted on Pionex.',
  });
});

apiRouter.post('/credentials/save', async (req: Request, res: Response) => {
  const { apiKey, apiSecret } = req.body;
  pionexClient.setCredentials(apiKey || '', apiSecret || '');
  const result = await pionexAccountService.setCredentials(apiKey || '', apiSecret || '');

  res.json({
    success: result.success,
    message: result.message,
    data: pionexAccountService.getAccountData(),
  });
});

apiRouter.post('/credentials/disconnect', (req: Request, res: Response) => {
  pionexClient.setCredentials('', '');
  pionexAccountService.disconnect();
  res.json({
    success: true,
    message: 'Pionex API credentials disconnected successfully.',
    data: pionexAccountService.getAccountData(),
  });
});

// 11. System Logs
apiRouter.get('/logs', (req: Request, res: Response) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 100;
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const level = typeof req.query.level === 'string' ? req.query.level : undefined;

  const logs = logger.getLogs(limit, category, level);
  res.json({
    success: true,
    count: logs.length,
    data: logs,
  });
});

apiRouter.delete('/logs', (req: Request, res: Response) => {
  logger.clear();
  res.json({ success: true, message: 'Logs cleared' });
});

// 12. Real-time Server-Sent Events (SSE) Stream
apiRouter.get('/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  // Send initial state snapshot immediately
  const sendSnapshot = () => {
    const payload = {
      type: 'SNAPSHOT',
      timestamp: Date.now(),
      stats: arbitrageEngine.getStats(),
      opportunities: arbitrageEngine.getActiveOpportunities(20),
      selectedOpportunities: arbitrageEngine.getSelectedOpportunities(20),
      comparisons: arbitrageEngine.getRecentComparisons(30),
      account: pionexAccountService.getAccountData(),
    };
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  sendSnapshot();

  // Stream updates every 350ms for smooth real-time dashboard updates
  const interval = setInterval(() => {
    try {
      const stats = arbitrageEngine.getStats();
      const opps = arbitrageEngine.getActiveOpportunities(20);
      const selected = arbitrageEngine.getSelectedOpportunities(20);
      const comparisons = arbitrageEngine.getRecentComparisons(30);
      const payload = {
        type: 'TICK',
        timestamp: Date.now(),
        stats,
        opportunities: opps,
        selectedOpportunities: selected,
        comparisons,
        account: pionexAccountService.getAccountData(),
      };
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch (err) {
      clearInterval(interval);
    }
  }, 350);

  req.on('close', () => {
    clearInterval(interval);
  });
});
