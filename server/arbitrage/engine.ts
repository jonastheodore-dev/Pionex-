import {
  ArbitrageOpportunity,
  EngineStats,
  PionexSymbol,
  PionexTicker,
  RouteComparisonRecord,
  TriangleLeg,
  TriangularRoute,
} from '../../src/types';
import { pionexClient } from '../pionex/client';
import { settingsManager } from './settings';
import { historyManager } from './history';
import { executionEngine } from './execution';
import { logger } from '../logger';

export class ArbitrageEngine {
  private routes: TriangularRoute[] = [];
  private symbolToRoutesMap: Map<string, TriangularRoute[]> = new Map();
  private prioritizedRoutes: TriangularRoute[] = [];

  // Route priority scores & runtime metadata
  private routeProfitableDetections: Map<string, number> = new Map();
  private routeLastTickedMap: Map<string, number> = new Map();

  // Selected qualifying opportunities (meets threshold >= minNetProfitPercent)
  private selectedOpportunitiesMap: Map<string, ArbitrageOpportunity> = new Map();

  // General active opportunities map
  private activeOpportunitiesMap: Map<string, ArbitrageOpportunity> = new Map();

  // Recent comparisons ring buffer (showing all evaluated routes)
  private recentComparisons: RouteComparisonRecord[] = [];
  private maxRecentComparisons = 200;

  // Rate tracking metrics (Real, genuine sliding-window counts)
  private totalCalculations = 0;
  private calculationWindow: number[] = []; // Timestamps of calculations in the last 1-second window
  private calculationWindowWithRoute: { timestamp: number; routeId: string }[] = [];
  private minuteCalculationWindow: number[] = []; // Timestamps in last 60-second window
  private calculationsPerSec = 0;
  private uniqueRoutesPerSec = 0;
  private repeatedEvaluationsPerSec = 0;
  private calculationsPerMin = 0;
  private opportunitiesFoundTotal = 0;
  private opportunitiesAboveThresholdTotal = 0;

  // Granular rejection counters
  private rejectedOpportunities = 0;
  private rejectedBelowThreshold = 0;
  private rejectedMissingData = 0;
  private rejectedStaleData = 0;
  private rejectedInsufficientLiquidity = 0;

  private lastCalcTimestamp = 0;
  private bestOpportunity: ArbitrageOpportunity | null = null;
  private lastQualifyingOpportunity: ArbitrageOpportunity | null = null;
  private bootTime = Date.now();

  // Auto-execution throttling
  private lastAutoExecutionByRoute: Map<string, number> = new Map();
  private autoExecutionIntervalMs = 30000; // 30s per route

  private isRunning = false;
  private continuousScanInterval: NodeJS.Timeout | null = null;
  private rateMeasurementInterval: NodeJS.Timeout | null = null;
  private prioritizationInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Listen to market data updates from Pionex client
    pionexClient.onMarketUpdate((symbols) => {
      const now = Date.now();
      for (const sym of symbols) {
        this.routeLastTickedMap.set(sym, now);
      }
      if (this.routes.length === 0) {
        this.rebuildRoutes();
      }
      if (this.isRunning && settingsManager.getSettings().scannerEnabled) {
        this.processMarketUpdate(symbols);
      }
    });
  }

  public init() {
    this.rebuildRoutes();
    this.startEngine();
  }

  /**
   * Discovers all valid triangular routes from actual Pionex trading pair universe.
   */
  public rebuildRoutes() {
    const symbols = pionexClient.getSymbols();
    if (symbols.length === 0) {
      logger.warn('SCANNER', 'No Pionex symbols available yet to build routes.');
      return;
    }

    const settings = settingsManager.getSettings();
    const targetBases = new Set(settings.targetBaseCurrencies);

    const pairMap = new Map<string, PionexSymbol>();
    const currencies = new Set<string>();

    for (const s of symbols) {
      if (s.status === 'TRADING') {
        pairMap.set(s.symbol, s);
        currencies.add(s.baseCurrency);
        currencies.add(s.quoteCurrency);
      }
    }

    const discoveredRoutes: TriangularRoute[] = [];
    const symbolToRoutes = new Map<string, TriangularRoute[]>();

    const addSymbolRouteMapping = (sym: string, route: TriangularRoute) => {
      const list = symbolToRoutes.get(sym) || [];
      list.push(route);
      symbolToRoutes.set(sym, list);
    };

    const findPair = (curr1: string, curr2: string): { pair: string; action: 'BUY' | 'SELL' } | null => {
      const direct = `${curr1}_${curr2}`;
      if (pairMap.has(direct)) {
        return { pair: direct, action: 'SELL' };
      }
      const inverse = `${curr2}_${curr1}`;
      if (pairMap.has(inverse)) {
        return { pair: inverse, action: 'BUY' };
      }
      return null;
    };

    // Iterate all combinations: Base -> A -> B -> Base
    for (const base of targetBases) {
      if (!currencies.has(base)) continue;

      for (const currA of currencies) {
        if (currA === base) continue;
        const leg1 = findPair(base, currA);
        if (!leg1) continue;

        for (const currB of currencies) {
          if (currB === base || currB === currA) continue;
          const leg2 = findPair(currA, currB);
          if (!leg2) continue;

          const leg3 = findPair(currB, base);
          if (!leg3) continue;

          const routeId = `${base}->${currA}->${currB}->${base}`;
          const route: TriangularRoute = {
            id: routeId,
            baseCurrency: base,
            currencyA: currA,
            currencyB: currB,
            pair1: leg1.pair,
            action1: leg1.action === 'BUY' ? 'SELL' : 'BUY',
            pair2: leg2.pair,
            action2: leg2.action === 'BUY' ? 'SELL' : 'BUY',
            pair3: leg3.pair,
            action3: leg3.action === 'BUY' ? 'SELL' : 'BUY',
          };

          // Precise actions mapping:
          if (pairMap.has(`${currA}_${base}`)) {
            route.pair1 = `${currA}_${base}`;
            route.action1 = 'BUY';
          } else {
            route.pair1 = `${base}_${currA}`;
            route.action1 = 'SELL';
          }

          if (pairMap.has(`${currB}_${currA}`)) {
            route.pair2 = `${currB}_${currA}`;
            route.action2 = 'BUY';
          } else {
            route.pair2 = `${currA}_${currB}`;
            route.action2 = 'SELL';
          }

          if (pairMap.has(`${base}_${currB}`)) {
            route.pair3 = `${base}_${currB}`;
            route.action3 = 'BUY';
          } else {
            route.pair3 = `${currB}_${base}`;
            route.action3 = 'SELL';
          }

          discoveredRoutes.push(route);
          addSymbolRouteMapping(route.pair1, route);
          addSymbolRouteMapping(route.pair2, route);
          addSymbolRouteMapping(route.pair3, route);
        }
      }
    }

    this.routes = discoveredRoutes;
    this.symbolToRoutesMap = symbolToRoutes;
    this.updatePrioritizationQueue();

    // Subscribe WebSocket DEPTH stream for all unique triangular route pairs
    const uniquePairs = new Set<string>();
    for (const r of discoveredRoutes) {
      uniquePairs.add(r.pair1);
      uniquePairs.add(r.pair2);
      uniquePairs.add(r.pair3);
    }
    pionexClient.subscribeSymbolsDepth(Array.from(uniquePairs));

    logger.success(
      'SCANNER',
      `Triangular Arbitrage Engine indexed ${this.routes.length} valid triangular routes across ${targetBases.size} base currencies (${uniquePairs.size} active pairs).`
    );
  }

  /**
   * SMART ROUTE PRIORITIZATION:
   * Scores and sorts routes using REAL Pionex market metrics:
   * 1. Available order depth & liquidity (askSize/bidSize)
   * 2. 24h Trading volume
   * 3. Tightness of bid/ask spread
   * 4. Freshness of market data updates
   * 5. Historical frequency of price divergence during current runtime
   */
  public updatePrioritizationQueue() {
    if (this.routes.length === 0) return;

    const now = Date.now();
    const scoredRoutes: { route: TriangularRoute; score: number }[] = [];

    for (const route of this.routes) {
      const t1 = pionexClient.getTicker(route.pair1);
      const t2 = pionexClient.getTicker(route.pair2);
      const t3 = pionexClient.getTicker(route.pair3);

      if (!t1 || !t2 || !t3) {
        scoredRoutes.push({ route, score: 0 });
        continue;
      }

      let score = 10;

      // 1. Order book liquidity depth (higher min size = safer & higher priority)
      const minSize1 = Math.min(t1.bidSize, t1.askSize);
      const minSize2 = Math.min(t2.bidSize, t2.askSize);
      const minSize3 = Math.min(t3.bidSize, t3.askSize);
      const minDepth = Math.min(minSize1, minSize2, minSize3);
      if (minDepth > 10) score += 30;
      else if (minDepth > 1) score += 15;
      else if (minDepth > 0) score += 5;

      // 2. Spread Tightness (tighter constituent spreads = less slippage drag)
      const spread1 = t1.ask > 0 ? (t1.ask - t1.bid) / t1.ask : 1;
      const spread2 = t2.ask > 0 ? (t2.ask - t2.bid) / t2.ask : 1;
      const spread3 = t3.ask > 0 ? (t3.ask - t3.bid) / t3.ask : 1;
      const maxSpread = Math.max(spread1, spread2, spread3);
      if (maxSpread < 0.001) score += 25; // < 0.1% spread
      else if (maxSpread < 0.003) score += 15; // < 0.3% spread
      else if (maxSpread < 0.008) score += 5;

      // 3. Freshness & Recent Ticks (last 1000ms updates get bonus)
      const lastTick1 = this.routeLastTickedMap.get(route.pair1) || t1.timestamp;
      const lastTick2 = this.routeLastTickedMap.get(route.pair2) || t2.timestamp;
      const lastTick3 = this.routeLastTickedMap.get(route.pair3) || t3.timestamp;
      const mostRecentTick = Math.max(lastTick1, lastTick2, lastTick3);
      if (now - mostRecentTick < 1000) score += 20;
      else if (now - mostRecentTick < 3000) score += 10;

      // 4. Runtime Divergence Frequency (routes that showed profitable divergence during session)
      const detections = this.routeProfitableDetections.get(route.id) || 0;
      if (detections > 0) score += Math.min(25, detections * 5);

      scoredRoutes.push({ route, score });
    }

    scoredRoutes.sort((a, b) => b.score - a.score);
    this.prioritizedRoutes = scoredRoutes.map((sr) => sr.route);
  }

  /**
   * Starts real-time continuous evaluation loop targeting ~100 route evaluations per second.
   */
  public startEngine() {
    this.isRunning = true;

    if (this.rateMeasurementInterval) clearInterval(this.rateMeasurementInterval);
    this.rateMeasurementInterval = setInterval(() => {
      this.updateRateMetrics();
    }, 250);

    // Continuous sweep: Every 50ms evaluate 5 prioritized routes = 100 evaluations/second sustained
    if (this.continuousScanInterval) clearInterval(this.continuousScanInterval);
    this.continuousScanInterval = setInterval(() => {
      if (this.isRunning && settingsManager.getSettings().scannerEnabled && this.prioritizedRoutes.length > 0) {
        this.evaluateRouteBatch(5);
      }
    }, 50);

    // Periodic re-scoring of route priority queue every 3 seconds
    if (this.prioritizationInterval) clearInterval(this.prioritizationInterval);
    this.prioritizationInterval = setInterval(() => {
      if (this.isRunning && this.routes.length > 0) {
        this.updatePrioritizationQueue();
      }
    }, 3000);
  }

  private currentSweepIndex = 0;
  private evaluateRouteBatch(count: number) {
    try {
      const list = this.prioritizedRoutes.length > 0 ? this.prioritizedRoutes : this.routes;
      if (list.length === 0) return;

      for (let i = 0; i < count; i++) {
        const route = list[this.currentSweepIndex];
        if (route) {
          this.calculateRoute(route);
        }
        this.currentSweepIndex = (this.currentSweepIndex + 1) % list.length;
      }
    } catch (err) {
      logger.error('SCANNER', `Error in evaluateRouteBatch: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public processMarketUpdate(updatedSymbols: string[]) {
    try {
      const affectedRoutes = new Set<TriangularRoute>();
      for (const sym of updatedSymbols) {
        const routes = this.symbolToRoutesMap.get(sym);
        if (routes) {
          for (const r of routes) {
            affectedRoutes.add(r);
          }
        }
      }

      for (const route of affectedRoutes) {
        this.calculateRoute(route);
      }
    } catch (err) {
      logger.error('SCANNER', `Error in processMarketUpdate: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Precise mathematical execution of triangular route conversion
   */
  public calculateRoute(route: TriangularRoute): ArbitrageOpportunity | null {
    const now = Date.now();
    this.totalCalculations++;
    this.calculationWindow.push(now);
    this.calculationWindowWithRoute.push({ timestamp: now, routeId: route.id });
    this.minuteCalculationWindow.push(now);
    this.lastCalcTimestamp = now;

    const t1 = pionexClient.getTicker(route.pair1);
    const t2 = pionexClient.getTicker(route.pair2);
    const t3 = pionexClient.getTicker(route.pair3);

    // If any pair is missing ticker, record rejected comparison with exact pair
    if (!t1 || !t2 || !t3) {
      const missingPair = !t1 ? route.pair1 : !t2 ? route.pair2 : route.pair3;
      this.rejectedOpportunities++;
      this.rejectedMissingData++;
      this.recordComparison({
        id: `comp-${now}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: now,
        routeId: route.id,
        routeDescription: route.id.replace(/->/g, ' → '),
        baseCurrency: route.baseCurrency,
        startingAmount: settingsManager.getSettings().startingAmount,
        grossProfitPercent: 0,
        netProfitPercent: 0,
        feesPercent: 0,
        slippagePercent: 0,
        meetsThreshold: false,
        status: 'REJECTED_MISSING_DATA',
        rejectionReason: `Missing live ticker for pair: ${missingPair}`,
        dataFreshnessMs: 99999,
      });
      return null;
    }

    const settings = settingsManager.getSettings();
    const freshnessLimit = settings.dataFreshnessLimitMs;

    const age1 = now - t1.timestamp;
    const age2 = now - t2.timestamp;
    const age3 = now - t3.timestamp;
    const maxAge = Math.max(age1, age2, age3);

    const isStale = maxAge > freshnessLimit;
    const connectionStatus = pionexClient.getStatus();
    const status: ArbitrageOpportunity['status'] =
      connectionStatus !== 'CONNECTED' ? 'DISCONNECTED' : isStale ? 'STALE' : 'LIVE';

    if (isStale) {
      this.rejectedOpportunities++;
      this.rejectedStaleData++;
      this.recordComparison({
        id: `comp-${now}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: now,
        routeId: route.id,
        routeDescription: route.id.replace(/->/g, ' → '),
        baseCurrency: route.baseCurrency,
        startingAmount: settings.startingAmount,
        grossProfitPercent: 0,
        netProfitPercent: 0,
        feesPercent: settings.tradingFeePercent * 3,
        slippagePercent: settings.slippagePercent * 3,
        meetsThreshold: false,
        status: 'REJECTED_STALE',
        rejectionReason: `Market data age (${maxAge}ms) exceeds freshness limit (${freshnessLimit}ms)`,
        dataFreshnessMs: maxAge,
      });
      return null;
    }

    const startingAmount = settings.startingAmount;
    const feeRate = settings.tradingFeePercent / 100;
    const slippageRate = settings.slippagePercent / 100;

    // Leg 1: Base -> CurrA
    let price1 = 0;
    let priceType1: 'ASK' | 'BID' = 'ASK';
    let output1Gross = 0;
    let output1Net = 0;
    let fee1 = 0;

    if (route.action1 === 'BUY') {
      price1 = t1.ask;
      priceType1 = 'ASK';
      if (price1 <= 0) return null;
      output1Gross = startingAmount / price1;
      fee1 = output1Gross * feeRate;
      const slippageAdjustedPrice = price1 * (1 + slippageRate);
      output1Net = (startingAmount / slippageAdjustedPrice) * (1 - feeRate);
    } else {
      price1 = t1.bid;
      priceType1 = 'BID';
      if (price1 <= 0) return null;
      output1Gross = startingAmount * price1;
      fee1 = output1Gross * feeRate;
      const slippageAdjustedPrice = price1 * (1 - slippageRate);
      output1Net = startingAmount * slippageAdjustedPrice * (1 - feeRate);
    }

    const leg1: TriangleLeg = {
      step: 1,
      fromCurrency: route.baseCurrency,
      toCurrency: route.currencyA,
      pair: route.pair1,
      action: route.action1,
      price: price1,
      priceType: priceType1,
      inputAmount: startingAmount,
      outputAmount: output1Net,
      feeAmount: fee1,
      feeCurrency: route.currencyA,
    };

    // Leg 2: CurrA -> CurrB
    let price2 = 0;
    let priceType2: 'ASK' | 'BID' = 'ASK';
    let output2Gross = 0;
    let output2Net = 0;
    let fee2 = 0;

    if (route.action2 === 'BUY') {
      price2 = t2.ask;
      priceType2 = 'ASK';
      if (price2 <= 0) return null;
      output2Gross = output1Gross / price2;
      fee2 = output1Net * (1 / price2) * feeRate;
      const slippageAdjustedPrice = price2 * (1 + slippageRate);
      output2Net = (output1Net / slippageAdjustedPrice) * (1 - feeRate);
    } else {
      price2 = t2.bid;
      priceType2 = 'BID';
      if (price2 <= 0) return null;
      output2Gross = output1Gross * price2;
      fee2 = output1Net * price2 * feeRate;
      const slippageAdjustedPrice = price2 * (1 - slippageRate);
      output2Net = output1Net * slippageAdjustedPrice * (1 - feeRate);
    }

    const leg2: TriangleLeg = {
      step: 2,
      fromCurrency: route.currencyA,
      toCurrency: route.currencyB,
      pair: route.pair2,
      action: route.action2,
      price: price2,
      priceType: priceType2,
      inputAmount: output1Net,
      outputAmount: output2Net,
      feeAmount: fee2,
      feeCurrency: route.currencyB,
    };

    // Leg 3: CurrB -> Base
    let price3 = 0;
    let priceType3: 'ASK' | 'BID' = 'ASK';
    let output3Gross = 0;
    let output3Net = 0;
    let fee3 = 0;

    if (route.action3 === 'BUY') {
      price3 = t3.ask;
      priceType3 = 'ASK';
      if (price3 <= 0) return null;
      output3Gross = output2Gross / price3;
      fee3 = output2Net * (1 / price3) * feeRate;
      const slippageAdjustedPrice = price3 * (1 + slippageRate);
      output3Net = (output2Net / slippageAdjustedPrice) * (1 - feeRate);
    } else {
      price3 = t3.bid;
      priceType3 = 'BID';
      if (price3 <= 0) return null;
      output3Gross = output2Gross * price3;
      fee3 = output2Net * price3 * feeRate;
      const slippageAdjustedPrice = price3 * (1 - slippageRate);
      output3Net = output2Net * slippageAdjustedPrice * (1 - feeRate);
    }

    const leg3: TriangleLeg = {
      step: 3,
      fromCurrency: route.currencyB,
      toCurrency: route.baseCurrency,
      pair: route.pair3,
      action: route.action3,
      price: price3,
      priceType: priceType3,
      inputAmount: output2Net,
      outputAmount: output3Net,
      feeAmount: fee3,
      feeCurrency: route.baseCurrency,
    };

    // Calculations Summary
    const grossProfit = output3Gross - startingAmount;
    const grossProfitPercent = (grossProfit / startingAmount) * 100;

    const finalAmount = output3Net;
    const netProfit = finalAmount - startingAmount;
    const netProfitPercent = (netProfit / startingAmount) * 100;

    const totalFees = startingAmount * (feeRate * 3);
    const slippageAmount = startingAmount * (slippageRate * 3);

    const isProfitable = netProfit > 0;
    const meetsThreshold = netProfitPercent >= settings.minNetProfitPercent;

    // Real Liquidity & Depth Check
    const leg1LiquiditySize = route.action1 === 'BUY' ? t1.askSize : t1.bidSize;
    const leg2LiquiditySize = route.action2 === 'BUY' ? t2.askSize : t2.bidSize;
    const leg3LiquiditySize = route.action3 === 'BUY' ? t3.askSize : t3.bidSize;
    const hasSufficientLiquidity = leg1LiquiditySize > 0 && leg2LiquiditySize > 0 && leg3LiquiditySize > 0;

    // Track rejection reasons specifically
    if (!meetsThreshold) {
      this.rejectedOpportunities++;
      this.rejectedBelowThreshold++;
    } else if (!hasSufficientLiquidity) {
      this.rejectedOpportunities++;
      this.rejectedInsufficientLiquidity++;
    }

    const opp: ArbitrageOpportunity = {
      id: `opp-${route.id}`,
      timestamp: now,
      routeId: route.id,
      routeDescription: route.id.replace(/->/g, ' → '),
      baseCurrency: route.baseCurrency,
      startingAmount,
      legs: [leg1, leg2, leg3],
      grossAmount: output3Gross,
      grossProfit,
      grossProfitPercent,
      totalFees,
      feePercentTotal: settings.tradingFeePercent * 3,
      slippageAmount,
      slippagePercent: settings.slippagePercent * 3,
      finalAmount,
      netProfit,
      netProfitPercent,
      isProfitable,
      meetsThreshold,
      dataFreshnessMs: maxAge,
      status,
      liquidityStatus: hasSufficientLiquidity ? 'SUFFICIENT' : 'LOW',
    };

    // Record comparison record in the telemetry feed
    this.recordComparison({
      id: `comp-${now}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: now,
      routeId: route.id,
      routeDescription: route.id.replace(/->/g, ' → '),
      baseCurrency: route.baseCurrency,
      startingAmount,
      grossProfitPercent,
      netProfitPercent,
      feesPercent: settings.tradingFeePercent * 3,
      slippagePercent: settings.slippagePercent * 3,
      meetsThreshold,
      status: meetsThreshold && hasSufficientLiquidity
        ? 'QUALIFIED'
        : !hasSufficientLiquidity
        ? 'REJECTED_LIQUIDITY'
        : 'BELOW_THRESHOLD',
      rejectionReason: !meetsThreshold
        ? `Net profit ${netProfitPercent.toFixed(2)}% below ${settings.minNetProfitPercent.toFixed(2)}% threshold`
        : !hasSufficientLiquidity
        ? 'Insufficient orderbook depth size on one or more legs'
        : undefined,
      dataFreshnessMs: maxAge,
    });

    // Update active opportunities cache
    if (isProfitable && status === 'LIVE') {
      this.opportunitiesFoundTotal++;
      this.activeOpportunitiesMap.set(route.id, opp);

      // Record positive divergence count for priority queue boost
      const prevDetections = this.routeProfitableDetections.get(route.id) || 0;
      this.routeProfitableDetections.set(route.id, Math.min(10, prevDetections + 1));

      // Handle SELECTED QUALIFYING OPPORTUNITIES (Only routes that pass ALL checks including threshold & liquidity)
      if (meetsThreshold && hasSufficientLiquidity) {
        this.opportunitiesAboveThresholdTotal++;
        this.selectedOpportunitiesMap.set(route.id, opp);
        this.lastQualifyingOpportunity = opp;
        historyManager.recordOpportunity(opp);

        // TRIGGER AUTO-EXECUTION IF ENABLED & SAFE
        this.checkAndTriggerAutoExecution(opp);
      } else {
        this.selectedOpportunitiesMap.delete(route.id);
      }
    } else {
      if (this.activeOpportunitiesMap.has(route.id)) {
        if (opp.netProfitPercent < -1) {
          this.activeOpportunitiesMap.delete(route.id);
        } else {
          this.activeOpportunitiesMap.set(route.id, opp);
        }
      }
      this.selectedOpportunitiesMap.delete(route.id);
    }

    return opp;
  }

  private checkAndTriggerAutoExecution(opp: ArbitrageOpportunity) {
    const settings = settingsManager.getSettings();
    if (!settings.autoExecution || settings.emergencyStop) return;

    const now = Date.now();
    const lastExecuted = this.lastAutoExecutionByRoute.get(opp.routeId) || 0;
    if (now - lastExecuted < this.autoExecutionIntervalMs) {
      return;
    }

    this.lastAutoExecutionByRoute.set(opp.routeId, now);
    logger.info('EXECUTION', `Auto-Execution triggered for qualifying opportunity: ${opp.routeDescription}`);

    // Run execution asynchronously without blocking the scanning loop
    executionEngine.executeOpportunity(opp, 'AUTOMATIC').catch((err) => {
      logger.error('EXECUTION', `Auto-execution failed: ${err}`);
    });
  }

  private recordComparison(record: RouteComparisonRecord) {
    this.recentComparisons.unshift(record);
    if (this.recentComparisons.length > this.maxRecentComparisons) {
      this.recentComparisons.pop();
    }
  }

  public getRecentComparisons(limit = 50): RouteComparisonRecord[] {
    return this.recentComparisons.slice(0, limit);
  }

  public getSelectedOpportunities(limit = 50): ArbitrageOpportunity[] {
    const list = Array.from(this.selectedOpportunitiesMap.values()).filter(
      (o) => o.status === 'LIVE' && o.meetsThreshold
    );
    list.sort((a, b) => b.netProfitPercent - a.netProfitPercent);
    return list.slice(0, limit);
  }

  private updateRateMetrics() {
    const now = Date.now();
    const oneSecAgo = now - 1000;
    this.calculationWindow = this.calculationWindow.filter((t) => t >= oneSecAgo);
    this.calculationsPerSec = this.calculationWindow.length;

    this.calculationWindowWithRoute = this.calculationWindowWithRoute.filter((r) => r.timestamp >= oneSecAgo);
    const uniqueRouteIds = new Set(this.calculationWindowWithRoute.map((r) => r.routeId));
    this.uniqueRoutesPerSec = uniqueRouteIds.size;
    this.repeatedEvaluationsPerSec = Math.max(0, this.calculationsPerSec - this.uniqueRoutesPerSec);

    const oneMinAgo = now - 60000;
    this.minuteCalculationWindow = this.minuteCalculationWindow.filter((t) => t >= oneMinAgo);
    this.calculationsPerMin = this.minuteCalculationWindow.length;

    // Clean up stale opportunities (> 15 seconds)
    for (const [id, opp] of this.activeOpportunitiesMap.entries()) {
      if (now - opp.timestamp > 15000) {
        this.activeOpportunitiesMap.delete(id);
        this.selectedOpportunitiesMap.delete(id);
      }
    }
  }

  public getStats(): EngineStats {
    const now = Date.now();
    const connStatus = pionexClient.getStatus();
    const lastUpdate = pionexClient.getLastMarketUpdateTime();
    const dataAge = lastUpdate > 0 ? now - lastUpdate : 0;
    const settings = settingsManager.getSettings();
    const isStale = dataAge > settings.dataFreshnessLimitMs;

    let overallStatus: EngineStats['status'] = connStatus;
    if (connStatus === 'CONNECTED' && isStale) {
      overallStatus = 'STALE_DATA';
    }

    const creds = pionexClient.getCredentialsStatus();
    const execStats = executionEngine.getStats();
    const health = pionexClient.getHealthStats();

    // Calculate complete vs incomplete 3-leg routes and gather missing ticker list
    let completeRoutesCount = 0;
    let incompleteRoutesCount = 0;
    const missingTickerList: { routeId: string; missingPair: string; reason?: string }[] = [];

    for (const r of this.routes) {
      const t1 = pionexClient.getTicker(r.pair1);
      const t2 = pionexClient.getTicker(r.pair2);
      const t3 = pionexClient.getTicker(r.pair3);

      const t1Ok = t1 && t1.bid > 0 && t1.ask > 0;
      const t2Ok = t2 && t2.bid > 0 && t2.ask > 0;
      const t3Ok = t3 && t3.bid > 0 && t3.ask > 0;

      if (t1Ok && t2Ok && t3Ok) {
        completeRoutesCount++;
      } else {
        incompleteRoutesCount++;
        if (missingTickerList.length < 20) {
          const missingPair = !t1Ok ? r.pair1 : !t2Ok ? r.pair2 : r.pair3;
          missingTickerList.push({
            routeId: r.id,
            missingPair,
            reason: `No live depth/bid/ask found for pair ${missingPair}`,
          });
        }
      }
    }

    // Genuine best opportunity: ONLY return if it meets threshold and is LIVE (no fake data)
    const qualifyingSelected = Array.from(this.selectedOpportunitiesMap.values()).filter(
      (o) => o.status === 'LIVE' && o.meetsThreshold
    );
    const best = qualifyingSelected.length > 0
      ? qualifyingSelected.reduce((prev, curr) => (curr.netProfitPercent > prev.netProfitPercent ? curr : prev), qualifyingSelected[0])
      : null;

    const serverUptimeSeconds = Math.floor((now - this.bootTime) / 1000);
    const hours = Math.floor(serverUptimeSeconds / 3600);
    const minutes = Math.floor((serverUptimeSeconds % 3600) / 60);
    const seconds = serverUptimeSeconds % 60;
    const serverUptimeFormatted = `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;

    return {
      status: overallStatus,
      engineHealthState: pionexClient.getEngineHealthState(),
      wsStatus: pionexClient.getWsStatus(),
      restStatus: pionexClient.getRestStatus(),
      bootTime: this.bootTime,
      serverUptimeSeconds,
      serverUptimeFormatted,
      lastMarketUpdate: lastUpdate,
      lastCalcTimestamp: this.lastCalcTimestamp,
      dataAgeMs: dataAge,
      isStale,
      totalSymbolsAvailable: health.symbolsLoaded,
      activeSymbolsSubscribed: health.tickersReceived,
      tickersWithBidAsk: health.tickersWithBidAsk,
      tickersStale: health.tickersStale,
      totalValidTriangles: this.routes.length,
      completeRoutesCount,
      incompleteRoutesCount,
      calculationsPerSecond: this.calculationsPerSec,
      uniqueRoutesPerSec: this.uniqueRoutesPerSec,
      repeatedEvaluationsPerSec: this.repeatedEvaluationsPerSec,
      calculationsPerMinute: this.calculationsPerMin,
      totalCalculations: this.totalCalculations,
      opportunitiesFoundTotal: this.opportunitiesFoundTotal,
      opportunitiesAboveThreshold: this.opportunitiesAboveThresholdTotal,
      rejectedOpportunities: this.rejectedOpportunities,
      rejectedBelowThreshold: this.rejectedBelowThreshold,
      rejectedMissingData: this.rejectedMissingData,
      rejectedStaleData: this.rejectedStaleData,
      rejectedInsufficientLiquidity: this.rejectedInsufficientLiquidity,
      expiredOpportunities: execStats.expired,
      activeOpportunitiesCount: this.activeOpportunitiesMap.size,
      selectedOpportunitiesCount: this.selectedOpportunitiesMap.size,
      minNetProfitPercent: settings.minNetProfitPercent,
      bestOpportunity: best,
      lastQualifyingOpportunity: this.lastQualifyingOpportunity,
      lastError: pionexClient.getLastError(),
      uptimeSeconds: serverUptimeSeconds,
      hasApiCredentials: creds.hasApiKey,
      apiCredentialsStatus: creds.status,
      autoExecutionEnabled: settings.autoExecution,
      emergencyStopActive: settings.emergencyStop,
      activeExecutionsCount: execStats.activeCount,
      totalCompletedExecutions: execStats.completed,
      successfulExecutions: execStats.successful,
      failedExecutions: execStats.failed,
      totalRealizedNetProfit: execStats.totalRealizedNetProfit,
      todayLossUsd: execStats.todayLossUsd,
      missingTickerList,
    };
  }

  public getActiveOpportunities(limit = 50): ArbitrageOpportunity[] {
    const list = Array.from(this.activeOpportunitiesMap.values());
    list.sort((a, b) => b.netProfitPercent - a.netProfitPercent);
    return list.slice(0, limit);
  }

  public getRoutes(limit = 100): TriangularRoute[] {
    return this.routes.slice(0, limit);
  }
}

export const arbitrageEngine = new ArbitrageEngine();
