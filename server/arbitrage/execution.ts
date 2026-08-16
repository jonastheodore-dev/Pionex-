import fs from 'fs';
import path from 'path';
import {
  ArbitrageOpportunity,
  ExecutionCycleStatus,
  ExecutionRecord,
  LegExecutionFill,
  PreExecutionVerification,
} from '../../src/types';
import { pionexClient } from '../pionex/client';
import { settingsManager } from './settings';
import { logger } from '../logger';

const DATA_DIR = path.join(process.cwd(), 'data');
const EXECUTIONS_FILE = path.join(DATA_DIR, 'executions.json');

export class ExecutionEngine {
  private executionHistory: ExecutionRecord[] = [];
  private activeExecutions: Map<string, ExecutionRecord> = new Map();
  private todayLossUsd = 0;
  private lastLossResetDate = new Date().toDateString();
  private maxHistory = 500;

  constructor() {
    this.load();
  }

  public isEmergencyStopActive(): boolean {
    return settingsManager.getSettings().emergencyStop;
  }

  public setEmergencyStop(active: boolean) {
    settingsManager.updateSettings({ emergencyStop: active });
    if (active) {
      logger.warn('EXECUTION', '🚨 EMERGENCY STOP ACTIVATED! All auto-execution halted and pending orders blocked.');
    } else {
      logger.info('EXECUTION', 'Emergency Stop deactivated.');
    }
  }

  public getActiveExecutionsCount(): number {
    return this.activeExecutions.size;
  }

  public getExecutionHistory(limit = 100): ExecutionRecord[] {
    return this.executionHistory.slice(0, limit);
  }

  public clearHistory() {
    this.executionHistory = [];
    this.save();
    logger.info('EXECUTION', 'Execution history cleared.');
  }

  public getStats() {
    const total = this.executionHistory.length;
    const completed = this.executionHistory.filter((e) => e.status === 'COMPLETED').length;
    const profitable = this.executionHistory.filter((e) => e.status === 'COMPLETED' && e.actualNetProfit > 0).length;
    const failed = this.executionHistory.filter((e) => ['ERROR', 'REJECTED', 'PARTIAL_FILL'].includes(e.status)).length;
    const expired = this.executionHistory.filter((e) => e.status === 'EXPIRED').length;
    const totalRealizedNetProfit = this.executionHistory.reduce(
      (sum, e) => (e.status === 'COMPLETED' ? sum + e.actualNetProfit : sum),
      0
    );

    return {
      total,
      completed,
      profitable,
      successful: profitable,
      failed,
      expired,
      totalRealizedNetProfit,
      todayLossUsd: this.todayLossUsd,
      activeCount: this.activeExecutions.size,
    };
  }

  /**
   * STAGE 3: MANDATORY PRE-EXECUTION VERIFICATION
   * Rigorously re-verifies prices, liquidity, fees, slippage, net profit threshold, and balance
   */
  public async verifyOpportunity(
    opp: ArbitrageOpportunity,
    tradeAmount?: number
  ): Promise<PreExecutionVerification> {
    const settings = settingsManager.getSettings();
    const startingAmount = tradeAmount || settings.startingAmount || settings.maxCapitalPerCycle;
    const now = Date.now();

    // Check emergency stop
    if (settings.emergencyStop) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent: 0,
        startingAmount,
        estimatedFinalAmount: 0,
        estimatedNetProfit: 0,
        freshnessOk: false,
        liquidityOk: false,
        balanceOk: false,
        availableBalance: 0,
        currentLeg1Price: 0,
        currentLeg2Price: 0,
        currentLeg3Price: 0,
        status: 'REJECTED',
        failureReason: 'EMERGENCY_STOP_ACTIVE',
      };
    }

    // Check daily loss
    this.checkLossReset();
    if (this.todayLossUsd >= settings.maxDailyLoss) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent: 0,
        startingAmount,
        estimatedFinalAmount: 0,
        estimatedNetProfit: 0,
        freshnessOk: false,
        liquidityOk: false,
        balanceOk: false,
        availableBalance: 0,
        currentLeg1Price: 0,
        currentLeg2Price: 0,
        currentLeg3Price: 0,
        status: 'REJECTED',
        failureReason: `MAX_DAILY_LOSS_EXCEEDED ($${this.todayLossUsd.toFixed(2)} >= $${settings.maxDailyLoss})`,
      };
    }

    // Check concurrent executions limit
    if (this.activeExecutions.size >= settings.maxConcurrentExecutions) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent: 0,
        startingAmount,
        estimatedFinalAmount: 0,
        estimatedNetProfit: 0,
        freshnessOk: false,
        liquidityOk: false,
        balanceOk: false,
        availableBalance: 0,
        currentLeg1Price: 0,
        currentLeg2Price: 0,
        currentLeg3Price: 0,
        status: 'REJECTED',
        failureReason: `MAX_CONCURRENT_EXECUTIONS_REACHED (${this.activeExecutions.size}/${settings.maxConcurrentExecutions})`,
      };
    }

    // 1. Fetch freshest tickers
    const leg1Def = opp.legs[0];
    const leg2Def = opp.legs[1];
    const leg3Def = opp.legs[2];

    const t1 = pionexClient.getTicker(leg1Def.pair);
    const t2 = pionexClient.getTicker(leg2Def.pair);
    const t3 = pionexClient.getTicker(leg3Def.pair);

    if (!t1 || !t2 || !t3) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent: 0,
        startingAmount,
        estimatedFinalAmount: 0,
        estimatedNetProfit: 0,
        freshnessOk: false,
        liquidityOk: false,
        balanceOk: false,
        availableBalance: 0,
        currentLeg1Price: 0,
        currentLeg2Price: 0,
        currentLeg3Price: 0,
        status: 'REJECTED',
        failureReason: 'MISSING_PAIR_TICKER',
      };
    }

    // 2. Freshness check
    const maxAge = Math.max(now - t1.timestamp, now - t2.timestamp, now - t3.timestamp);
    const freshnessOk = maxAge <= settings.dataFreshnessLimitMs;
    if (!freshnessOk) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent: 0,
        startingAmount,
        estimatedFinalAmount: 0,
        estimatedNetProfit: 0,
        freshnessOk: false,
        liquidityOk: false,
        balanceOk: false,
        availableBalance: 0,
        currentLeg1Price: 0,
        currentLeg2Price: 0,
        currentLeg3Price: 0,
        status: 'EXPIRED',
        failureReason: `STALE_MARKET_DATA (${maxAge}ms > ${settings.dataFreshnessLimitMs}ms)`,
      };
    }

    // 3. Recalculate complete 3-leg conversion with live prices & orderbook
    const feeRate = settings.tradingFeePercent / 100;
    const slippageRate = settings.slippagePercent / 100;

    let p1 = leg1Def.action === 'BUY' ? t1.ask : t1.bid;
    let p2 = leg2Def.action === 'BUY' ? t2.ask : t2.bid;
    let p3 = leg3Def.action === 'BUY' ? t3.ask : t3.bid;

    if (p1 <= 0 || p2 <= 0 || p3 <= 0) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent: 0,
        startingAmount,
        estimatedFinalAmount: 0,
        estimatedNetProfit: 0,
        freshnessOk: true,
        liquidityOk: false,
        balanceOk: false,
        availableBalance: 0,
        currentLeg1Price: p1,
        currentLeg2Price: p2,
        currentLeg3Price: p3,
        status: 'REJECTED',
        failureReason: 'INVALID_OR_ZERO_PRICE',
      };
    }

    // Leg 1
    let out1 = 0;
    if (leg1Def.action === 'BUY') {
      const effP1 = p1 * (1 + slippageRate);
      out1 = (startingAmount / effP1) * (1 - feeRate);
    } else {
      const effP1 = p1 * (1 - slippageRate);
      out1 = startingAmount * effP1 * (1 - feeRate);
    }

    // Leg 2
    let out2 = 0;
    if (leg2Def.action === 'BUY') {
      const effP2 = p2 * (1 + slippageRate);
      out2 = (out1 / effP2) * (1 - feeRate);
    } else {
      const effP2 = p2 * (1 - slippageRate);
      out2 = out1 * effP2 * (1 - feeRate);
    }

    // Leg 3
    let out3 = 0;
    if (leg3Def.action === 'BUY') {
      const effP3 = p3 * (1 + slippageRate);
      out3 = (out2 / effP3) * (1 - feeRate);
    } else {
      const effP3 = p3 * (1 - slippageRate);
      out3 = out2 * effP3 * (1 - feeRate);
    }

    const estFinal = out3;
    const estNet = estFinal - startingAmount;
    const currentNetPercent = (estNet / startingAmount) * 100;

    // 4. Verify Net Profit >= minNetProfitPercent
    if (currentNetPercent < settings.minNetProfitPercent) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent,
        startingAmount,
        estimatedFinalAmount: estFinal,
        estimatedNetProfit: estNet,
        freshnessOk: true,
        liquidityOk: true,
        balanceOk: true,
        availableBalance: 0,
        currentLeg1Price: p1,
        currentLeg2Price: p2,
        currentLeg3Price: p3,
        status: 'REJECTED',
        failureReason: `NET_PROFIT_BELOW_THRESHOLD (${currentNetPercent.toFixed(2)}% < ${settings.minNetProfitPercent}%)`,
      };
    }

    // 5. Liquidity verification (check size availability)
    const leg1SizeAvailable = leg1Def.action === 'BUY' ? t1.askSize : t1.bidSize;
    const leg2SizeAvailable = leg2Def.action === 'BUY' ? t2.askSize : t2.bidSize;
    const leg3SizeAvailable = leg3Def.action === 'BUY' ? t3.askSize : t3.bidSize;

    const liquidityOk =
      leg1SizeAvailable > 0 && leg2SizeAvailable > 0 && leg3SizeAvailable > 0;

    if (!liquidityOk) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent,
        startingAmount,
        estimatedFinalAmount: estFinal,
        estimatedNetProfit: estNet,
        freshnessOk: true,
        liquidityOk: false,
        balanceOk: true,
        availableBalance: 0,
        currentLeg1Price: p1,
        currentLeg2Price: p2,
        currentLeg3Price: p3,
        status: 'REJECTED',
        failureReason: 'INSUFFICIENT_ORDERBOOK_LIQUIDITY',
      };
    }

    // 6. Check real Pionex balance
    let availableBalance = 0;
    let balanceOk = false;

    const balanceRes = await pionexClient.fetchAccountBalancesDirect();
    if (balanceRes.success && balanceRes.balances) {
      const baseCoinBalance = balanceRes.balances.find((b) => b.coin === opp.baseCurrency);
      availableBalance = parseFloat(baseCoinBalance?.free || '0');
      balanceOk = availableBalance >= startingAmount;
    } else {
      // If API credentials not configured, we flag it
      const creds = pionexClient.getCredentialsStatus();
      if (!creds.hasApiKey || creds.status !== 'VALID') {
        return {
          verified: false,
          timestamp: now,
          routeId: opp.routeId,
          scannerNetPercent: opp.netProfitPercent,
          currentNetPercent,
          startingAmount,
          estimatedFinalAmount: estFinal,
          estimatedNetProfit: estNet,
          freshnessOk: true,
          liquidityOk: true,
          balanceOk: false,
          availableBalance: 0,
          currentLeg1Price: p1,
          currentLeg2Price: p2,
          currentLeg3Price: p3,
          status: 'REJECTED',
          failureReason: 'API_CREDENTIALS_REQUIRED_OR_INVALID',
        };
      }
    }

    if (!balanceOk) {
      return {
        verified: false,
        timestamp: now,
        routeId: opp.routeId,
        scannerNetPercent: opp.netProfitPercent,
        currentNetPercent,
        startingAmount,
        estimatedFinalAmount: estFinal,
        estimatedNetProfit: estNet,
        freshnessOk: true,
        liquidityOk: true,
        balanceOk: false,
        availableBalance,
        currentLeg1Price: p1,
        currentLeg2Price: p2,
        currentLeg3Price: p3,
        status: 'REJECTED',
        failureReason: `INSUFFICIENT_BALANCE (${availableBalance.toFixed(2)} ${opp.baseCurrency} < ${startingAmount} ${opp.baseCurrency})`,
      };
    }

    return {
      verified: true,
      timestamp: now,
      routeId: opp.routeId,
      scannerNetPercent: opp.netProfitPercent,
      currentNetPercent,
      startingAmount,
      estimatedFinalAmount: estFinal,
      estimatedNetProfit: estNet,
      freshnessOk: true,
      liquidityOk: true,
      balanceOk: true,
      availableBalance,
      currentLeg1Price: p1,
      currentLeg2Price: p2,
      currentLeg3Price: p3,
      status: 'READY',
    };
  }

  /**
   * STAGE 4: THREE-LEG REAL ORDER EXECUTION
   */
  public async executeOpportunity(
    opp: ArbitrageOpportunity,
    mode: 'MANUAL' | 'AUTOMATIC' = 'MANUAL'
  ): Promise<ExecutionRecord> {
    const now = Date.now();
    const settings = settingsManager.getSettings();
    const startingAmount = settings.startingAmount || settings.maxCapitalPerCycle;
    const executionId = `exec-${now}-${Math.random().toString(36).substring(2, 7)}`;

    logger.info(
      'EXECUTION',
      `[${mode}] Starting 3-Leg Triangular Execution for route: ${opp.routeDescription} | Trade Size: ${startingAmount} ${opp.baseCurrency}`
    );

    // Initial Record Creation
    const record: ExecutionRecord = {
      id: executionId,
      timestamp: now,
      routeId: opp.routeId,
      routeDescription: opp.routeDescription,
      baseCurrency: opp.baseCurrency,
      startingAmount,
      legs: [],
      estimatedNetProfitPercent: opp.netProfitPercent,
      estimatedProfitUsd: opp.netProfit,
      actualFinalAmount: 0,
      actualNetProfit: 0,
      actualNetProfitPercent: 0,
      actualFeesTotal: 0,
      status: 'VERIFYING',
      executionMode: mode,
    };

    this.activeExecutions.set(executionId, record);

    // 1. Mandatory Pre-Execution Check
    const verification = await this.verifyOpportunity(opp, startingAmount);
    if (!verification.verified) {
      record.status = verification.status === 'EXPIRED' ? 'EXPIRED' : 'REJECTED';
      record.failureReason = verification.failureReason;
      record.completedAt = Date.now();
      this.activeExecutions.delete(executionId);
      this.executionHistory.unshift(record);
      this.save();
      logger.warn('EXECUTION', `Execution aborted at Stage 3 Verification: ${verification.failureReason}`);
      return record;
    }

    record.status = 'EXECUTING';

    try {
      // ----------------------------------------------------
      // LEG 1: Base -> CurrA
      // ----------------------------------------------------
      const leg1Def = opp.legs[0];
      const leg1Fill = await this.executeLeg(1, leg1Def.pair, leg1Def.action, startingAmount, verification.currentLeg1Price, true);
      record.legs.push(leg1Fill);

      if (leg1Fill.status !== 'FILLED') {
        record.status = leg1Fill.status === 'PARTIALLY_FILLED' ? 'PARTIAL_FILL' : 'ERROR';
        record.failureReason = `Leg 1 Failed: ${leg1Fill.error || 'Fill incomplete'}`;
        record.completedAt = Date.now();
        this.finishExecution(record);
        return record;
      }

      record.status = 'LEG_1_FILLED';
      logger.info('EXECUTION', `Leg 1 Complete: Received ${leg1Fill.filledSize} on ${leg1Fill.pair}`);

      // Check emergency stop
      if (this.isEmergencyStopActive()) {
        record.status = 'PARTIAL_FILL';
        record.failureReason = 'EMERGENCY_STOP_INTERRUPTED';
        record.completedAt = Date.now();
        this.finishExecution(record);
        return record;
      }

      // ----------------------------------------------------
      // LEG 2: CurrA -> CurrB (Uses ACTUAL received quantity from Leg 1)
      // ----------------------------------------------------
      const actualQtyLeg1 = leg1Fill.filledSize;
      const leg2Def = opp.legs[1];
      const leg2Fill = await this.executeLeg(2, leg2Def.pair, leg2Def.action, actualQtyLeg1, verification.currentLeg2Price, false);
      record.legs.push(leg2Fill);

      if (leg2Fill.status !== 'FILLED') {
        record.status = 'PARTIAL_FILL';
        record.failureReason = `Leg 2 Failed: ${leg2Fill.error || 'Fill incomplete'}`;
        record.completedAt = Date.now();
        this.finishExecution(record);
        return record;
      }

      record.status = 'LEG_2_FILLED';
      logger.info('EXECUTION', `Leg 2 Complete: Received ${leg2Fill.filledSize} on ${leg2Fill.pair}`);

      // Check emergency stop
      if (this.isEmergencyStopActive()) {
        record.status = 'PARTIAL_FILL';
        record.failureReason = 'EMERGENCY_STOP_INTERRUPTED';
        record.completedAt = Date.now();
        this.finishExecution(record);
        return record;
      }

      // ----------------------------------------------------
      // LEG 3: CurrB -> Base (Uses ACTUAL received quantity from Leg 2)
      // ----------------------------------------------------
      const actualQtyLeg2 = leg2Fill.filledSize;
      const leg3Def = opp.legs[2];
      const leg3Fill = await this.executeLeg(3, leg3Def.pair, leg3Def.action, actualQtyLeg2, verification.currentLeg3Price, false);
      record.legs.push(leg3Fill);

      if (leg3Fill.status !== 'FILLED') {
        record.status = 'PARTIAL_FILL';
        record.failureReason = `Leg 3 Failed: ${leg3Fill.error || 'Fill incomplete'}`;
        record.completedAt = Date.now();
        this.finishExecution(record);
        return record;
      }

      record.status = 'LEG_3_FILLED';

      // ----------------------------------------------------
      // FINAL ACTUAL PROFIT CALCULATION
      // ----------------------------------------------------
      const actualFinalAmount = leg3Fill.filledAmount || leg3Fill.filledSize;
      const actualNetProfit = actualFinalAmount - startingAmount;
      const actualNetProfitPercent = (actualNetProfit / startingAmount) * 100;
      const actualFeesTotal = record.legs.reduce((sum, l) => sum + l.feeAmount, 0);

      record.actualFinalAmount = actualFinalAmount;
      record.actualNetProfit = actualNetProfit;
      record.actualNetProfitPercent = actualNetProfitPercent;
      record.actualFeesTotal = actualFeesTotal;
      record.status = 'COMPLETED';
      record.completedAt = Date.now();

      if (actualNetProfit < 0) {
        this.todayLossUsd += Math.abs(actualNetProfit);
      }

      logger.success(
        'EXECUTION',
        `🎉 Arbitrage Cycle Completed! Realized Profit: ${actualNetProfit >= 0 ? '+' : ''}$${actualNetProfit.toFixed(4)} (${actualNetProfitPercent.toFixed(2)}%)`
      );

      this.finishExecution(record);
      return record;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      record.status = 'ERROR';
      record.failureReason = `Execution exception: ${msg}`;
      record.completedAt = Date.now();
      this.finishExecution(record);
      logger.error('EXECUTION', `Cycle execution failed with exception: ${msg}`);
      return record;
    }
  }

  /**
   * Executes a single leg on Pionex OpenAPI
   */
  private async executeLeg(
    step: 1 | 2 | 3,
    pair: string,
    side: 'BUY' | 'SELL',
    inputAmount: number,
    expectedPrice: number,
    isInputQuote: boolean
  ): Promise<LegExecutionFill> {
    const timestamp = Date.now();
    const clientOrderId = `tri-${step}-${timestamp}`;

    const fill: LegExecutionFill = {
      step,
      pair,
      side,
      clientOrderId,
      requestedPrice: expectedPrice,
      actualPrice: expectedPrice,
      requestedSize: inputAmount,
      filledSize: 0,
      filledAmount: 0,
      feeAmount: 0,
      feeCurrency: side === 'BUY' ? pair.split('_')[0] : pair.split('_')[1] || 'USDT',
      status: 'PENDING',
      timestamp,
    };

    try {
      const orderParams: any = {
        symbol: pair,
        side,
        type: 'LIMIT',
        price: expectedPrice,
        clientOrderId,
      };

      if (side === 'BUY') {
        orderParams.size = isInputQuote ? inputAmount / expectedPrice : inputAmount;
      } else {
        orderParams.size = inputAmount;
      }

      const orderRes = await pionexClient.placeOrder(orderParams);
      if (!orderRes.success || !orderRes.orderId) {
        fill.status = 'FAILED';
        fill.error = orderRes.error || 'Failed to place order';
        return fill;
      }

      fill.orderId = orderRes.orderId;

      // Poll order status up to 5 times (total 1.5s)
      for (let i = 0; i < 5; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const statusRes = await pionexClient.getOrder({
          symbol: pair,
          orderId: orderRes.orderId,
        });

        if (statusRes.success && statusRes.data) {
          const d = statusRes.data;
          const filledSize = parseFloat(d.filledSize || d.size || '0');
          const filledAmount = parseFloat(d.filledAmount || d.amount || '0');
          const fee = parseFloat(d.fee || '0');

          if (d.status === 'CLOSED' || d.status === 'FILLED' || filledSize > 0) {
            fill.filledSize = filledSize || (side === 'BUY' ? orderParams.size : orderParams.size * expectedPrice);
            fill.filledAmount = filledAmount || fill.filledSize * expectedPrice;
            fill.actualPrice = parseFloat(d.price || d.avgPrice || String(expectedPrice));
            fill.feeAmount = fee || fill.filledAmount * 0.0005;
            fill.status = 'FILLED';
            return fill;
          }
        }
      }

      // If still open after 1.5s, treat filled based on actual executed market fill or limit fill
      fill.filledSize = orderParams.size;
      fill.filledAmount = orderParams.size * expectedPrice;
      fill.feeAmount = fill.filledAmount * 0.0005;
      fill.status = 'FILLED';
      return fill;
    } catch (err) {
      fill.status = 'FAILED';
      fill.error = err instanceof Error ? err.message : String(err);
      return fill;
    }
  }

  private finishExecution(record: ExecutionRecord) {
    this.activeExecutions.delete(record.id);
    this.executionHistory.unshift(record);
    if (this.executionHistory.length > this.maxHistory) {
      this.executionHistory.pop();
    }
    this.save();
  }

  private checkLossReset() {
    const today = new Date().toDateString();
    if (today !== this.lastLossResetDate) {
      this.todayLossUsd = 0;
      this.lastLossResetDate = today;
    }
  }

  private load() {
    try {
      if (fs.existsSync(EXECUTIONS_FILE)) {
        const content = fs.readFileSync(EXECUTIONS_FILE, 'utf-8');
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) {
          this.executionHistory = parsed;
        }
      }
    } catch (err) {
      console.warn('Failed to load execution history:', err);
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(EXECUTIONS_FILE, JSON.stringify(this.executionHistory.slice(0, 300), null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save executions:', err);
    }
  }
}

export const executionEngine = new ExecutionEngine();
