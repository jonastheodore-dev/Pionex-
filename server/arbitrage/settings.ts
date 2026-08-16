import fs from 'fs';
import path from 'path';
import { AppSettings } from '../../src/types';
import { logger } from '../logger';

const DATA_DIR = path.join(process.cwd(), 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const DEFAULT_SETTINGS: AppSettings = {
  minNetProfitPercent: parseFloat(process.env.MIN_NET_PROFIT_PERCENT || '0.20') || 0.20,
  startingAmount: 50, // 50 USDT default trade size
  tradingFeePercent: 0.05, // 0.05% per leg (Pionex standard spot fee)
  slippagePercent: 0.05, // 0.05% estimated slippage
  dataFreshnessLimitMs: 4000, // 4000ms freshness limit
  scannerEnabled: true,
  targetBaseCurrencies: ['USDT', 'BTC', 'ETH', 'USDC'],
  maxDisplayOpportunities: 50,
  soundAlerts: false,
  theme: 'dark',

  // Execution Safety
  autoExecution: false, // OFF by default
  maxCapitalPerCycle: 50,
  maxDailyLoss: 20,
  maxConcurrentExecutions: 1,
  maxSlippagePercent: 0.10,
  emergencyStop: false,
};

class SettingsManager {
  private settings: AppSettings = { ...DEFAULT_SETTINGS };

  constructor() {
    this.load();
  }

  public getSettings(): AppSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<AppSettings>): AppSettings {
    this.settings = {
      ...this.settings,
      ...partial,
      // Ensure valid numbers
      minNetProfitPercent: partial.minNetProfitPercent !== undefined ? Math.max(-5, partial.minNetProfitPercent) : this.settings.minNetProfitPercent,
      startingAmount: partial.startingAmount !== undefined ? Math.max(1, partial.startingAmount) : this.settings.startingAmount,
      tradingFeePercent: partial.tradingFeePercent !== undefined ? Math.max(0, partial.tradingFeePercent) : this.settings.tradingFeePercent,
      slippagePercent: partial.slippagePercent !== undefined ? Math.max(0, partial.slippagePercent) : this.settings.slippagePercent,
      dataFreshnessLimitMs: partial.dataFreshnessLimitMs !== undefined ? Math.max(500, partial.dataFreshnessLimitMs) : this.settings.dataFreshnessLimitMs,
      maxCapitalPerCycle: partial.maxCapitalPerCycle !== undefined ? Math.max(1, partial.maxCapitalPerCycle) : this.settings.maxCapitalPerCycle,
      maxDailyLoss: partial.maxDailyLoss !== undefined ? Math.max(1, partial.maxDailyLoss) : this.settings.maxDailyLoss,
      maxConcurrentExecutions: partial.maxConcurrentExecutions !== undefined ? Math.max(1, partial.maxConcurrentExecutions) : this.settings.maxConcurrentExecutions,
      maxSlippagePercent: partial.maxSlippagePercent !== undefined ? Math.max(0, partial.maxSlippagePercent) : this.settings.maxSlippagePercent,
    };
    this.save();
    logger.info('CONFIG', 'Arbitrage settings updated.', {
      minNetProfit: `${this.settings.minNetProfitPercent}%`,
      autoExecution: this.settings.autoExecution,
      emergencyStop: this.settings.emergencyStop,
    });
    return this.getSettings();
  }

  private load() {
    try {
      if (fs.existsSync(SETTINGS_FILE)) {
        const content = fs.readFileSync(SETTINGS_FILE, 'utf-8');
        const parsed = JSON.parse(content);
        this.settings = { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch (err) {
      console.warn('Failed to load settings file, using defaults:', err);
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(this.settings, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save settings file:', err);
    }
  }
}

export const settingsManager = new SettingsManager();
