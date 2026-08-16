import fs from 'fs';
import path from 'path';
import { ArbitrageOpportunity } from '../../src/types';
import { logger } from '../logger';

const DATA_DIR = path.join(process.cwd(), 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'opportunities.json');

class HistoryManager {
  private history: ArbitrageOpportunity[] = [];
  private maxHistory = 1000;
  private lastRecordedMap: Map<string, number> = new Map(); // routeId -> lastRecordedTimestamp

  constructor() {
    this.load();
  }

  public recordOpportunity(opp: ArbitrageOpportunity, minIntervalMs = 5000): boolean {
    const now = Date.now();
    const lastTime = this.lastRecordedMap.get(opp.routeId) || 0;

    // Throttle duplicate records for the same route within 5 seconds unless profit changed by > 0.2%
    if (now - lastTime < minIntervalMs) {
      return false;
    }

    this.lastRecordedMap.set(opp.routeId, now);

    const record: ArbitrageOpportunity = {
      ...opp,
      id: `opp-${now}-${Math.random().toString(36).substring(2, 7)}`,
    };

    this.history.unshift(record);
    if (this.history.length > this.maxHistory) {
      this.history.pop();
    }

    this.save();
    logger.success('SCANNER', `Arbitrage Opportunity Detected! Route: ${opp.routeDescription} | Net: +${opp.netProfitPercent.toFixed(2)}% ($${opp.netProfit.toFixed(2)})`);
    return true;
  }

  public getHistory(limit = 100, minProfit?: number, baseCurrency?: string): ArbitrageOpportunity[] {
    let list = this.history;
    if (minProfit !== undefined) {
      list = list.filter((item) => item.netProfitPercent >= minProfit);
    }
    if (baseCurrency) {
      list = list.filter((item) => item.baseCurrency === baseCurrency);
    }
    return list.slice(0, limit);
  }

  public clearHistory() {
    this.history = [];
    this.save();
    logger.info('SCANNER', 'Opportunity history cleared.');
  }

  public getStats() {
    const total = this.history.length;
    const profitable = this.history.filter((h) => h.netProfitPercent > 0).length;
    const maxProfit = this.history.length > 0 ? Math.max(...this.history.map((h) => h.netProfitPercent)) : 0;
    const avgProfit = this.history.length > 0
      ? this.history.reduce((sum, h) => sum + h.netProfitPercent, 0) / this.history.length
      : 0;

    return {
      totalRecorded: total,
      profitableCount: profitable,
      maxProfitPercent: maxProfit,
      averageProfitPercent: avgProfit,
    };
  }

  private load() {
    try {
      if (fs.existsSync(HISTORY_FILE)) {
        const content = fs.readFileSync(HISTORY_FILE, 'utf-8');
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) {
          this.history = parsed;
        }
      }
    } catch (err) {
      console.warn('Failed to load opportunity history file:', err);
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(HISTORY_FILE, JSON.stringify(this.history.slice(0, 500), null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save opportunity history:', err);
    }
  }
}

export const historyManager = new HistoryManager();
