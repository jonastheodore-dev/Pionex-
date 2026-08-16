import crypto from 'crypto';
import { PionexAccountData, PionexAssetBalance } from '../../src/types';
import { pionexClient } from './client';
import { logger } from '../logger';

export class PionexAccountService {
  private restBaseUrl = 'https://api.pionex.com';

  // API credentials stored securely in-memory on the backend only
  private apiKey: string = process.env.PIONEX_API_KEY || '';
  private apiSecret: string = process.env.PIONEX_API_SECRET || '';

  private status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR' | 'UNCONFIGURED' | 'FETCHING' = 'UNCONFIGURED';
  private balances: PionexAssetBalance[] = [];
  private totalEstimatedUsdValue = 0;
  private usdtBalance = 0;
  private lastUpdated = 0;
  private lastSuccessfulRequest = 0;
  private errorMessage = '';

  private autoRefreshInterval: NodeJS.Timeout | null = null;

  constructor() {
    if (this.apiKey && this.apiSecret) {
      this.status = 'FETCHING';
      this.fetchAccountBalances();
    }

    // Background balance auto-refresh every 30 seconds if configured
    this.autoRefreshInterval = setInterval(() => {
      if (this.hasCredentials()) {
        this.fetchAccountBalances();
      }
    }, 30000);
  }

  public hasCredentials(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0 && this.apiSecret && this.apiSecret.trim().length > 0);
  }

  public getMaskedApiKey(): string {
    if (!this.hasCredentials()) return '';
    return `${this.apiKey.slice(0, 4)}...${this.apiKey.slice(-4)}`;
  }

  public getAccountData(): PionexAccountData {
    // Re-evaluate USD valuations using freshest live tickers
    this.recalculateValuations();

    return {
      status: this.status,
      hasCredentials: this.hasCredentials(),
      apiKeyMasked: this.getMaskedApiKey(),
      lastUpdated: this.lastUpdated,
      lastSuccessfulRequest: this.lastSuccessfulRequest,
      balances: this.balances,
      totalEstimatedUsdValue: this.totalEstimatedUsdValue,
      usdtBalance: this.usdtBalance,
      errorMessage: this.errorMessage || undefined,
    };
  }

  public async setCredentials(apiKey: string, apiSecret: string): Promise<{ success: boolean; message: string }> {
    this.apiKey = (apiKey || '').trim();
    this.apiSecret = (apiSecret || '').trim();

    if (!this.apiKey || !this.apiSecret) {
      this.status = 'UNCONFIGURED';
      this.balances = [];
      this.totalEstimatedUsdValue = 0;
      this.usdtBalance = 0;
      this.errorMessage = '';
      logger.info('ACCOUNT', 'Pionex API credentials removed.');
      return { success: true, message: 'Credentials removed.' };
    }

    logger.info('ACCOUNT', 'Validating newly configured Pionex API credentials...');
    this.status = 'FETCHING';
    const result = await this.fetchAccountBalances();
    if (result.success) {
      logger.success('ACCOUNT', `Pionex account connected successfully. Loaded ${this.balances.length} asset entries.`);
      return { success: true, message: 'Pionex API credentials verified and connected successfully.' };
    } else {
      logger.error('ACCOUNT', `Pionex account connection failed: ${result.message}`);
      return { success: false, message: result.message };
    }
  }

  public disconnect() {
    this.apiKey = '';
    this.apiSecret = '';
    this.status = 'UNCONFIGURED';
    this.balances = [];
    this.totalEstimatedUsdValue = 0;
    this.usdtBalance = 0;
    this.errorMessage = '';
    logger.info('ACCOUNT', 'Pionex API disconnected and credentials purged from memory.');
  }

  /**
   * Fetches real account balances from Pionex OpenAPI:
   * GET /api/v1/account/balances?timestamp=...
   */
  public async fetchAccountBalances(): Promise<{ success: boolean; message: string }> {
    if (!this.hasCredentials()) {
      this.status = 'UNCONFIGURED';
      return { success: false, message: 'Pionex API Key and Secret are not configured.' };
    }

    try {
      this.status = 'FETCHING';
      const timestamp = Date.now();
      const path = '/api/v1/account/balances';
      const query = `timestamp=${timestamp}`;

      // Official Pionex OpenAPI Signature: METHOD + PATH + '?' + sorted_query_string
      const messageToSign = `GET${path}?${query}`;
      const signature = crypto
        .createHmac('sha256', this.apiSecret)
        .update(messageToSign)
        .digest('hex');

      const url = `${this.restBaseUrl}${path}?${query}`;

      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'PIONEX-KEY': this.apiKey,
          'PIONEX-SIGNATURE': signature,
          'PIONEX-TIMESTAMP': String(timestamp),
          'Accept': 'application/json',
        },
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        const errorMsg = json?.message || `HTTP ${res.status}: ${res.statusText}`;
        this.status = 'ERROR';
        this.errorMessage = errorMsg;
        this.lastUpdated = Date.now();
        logger.error('ACCOUNT', `Failed to retrieve Pionex account balances: ${errorMsg}`);
        return { success: false, message: errorMsg };
      }

      if (json && json.result === true && json.data && Array.isArray(json.data.balances)) {
        const rawBalances = json.data.balances;
        const parsed: PionexAssetBalance[] = [];

        for (const item of rawBalances) {
          const coin = String(item.coin || '').toUpperCase();
          const free = parseFloat(item.free || '0');
          const frozen = parseFloat(item.frozen || '0');
          const total = free + frozen;

          if (coin) {
            parsed.push({
              coin,
              free,
              frozen,
              total,
              estimatedUsdPrice: 0,
              estimatedUsdValue: 0,
            });
          }
        }

        this.balances = parsed;
        this.status = 'CONNECTED';
        this.errorMessage = '';
        this.lastUpdated = Date.now();
        this.lastSuccessfulRequest = Date.now();

        // Calculate live USD asset values
        this.recalculateValuations();

        logger.success('ACCOUNT', `Retrieved ${this.balances.length} asset balances from Pionex (Total Est: $${this.totalEstimatedUsdValue.toFixed(2)} USD).`);
        return { success: true, message: 'Balances refreshed successfully.' };
      } else {
        const errorMsg = json?.message || json?.code || 'Pionex API returned an unexpected or failure response.';
        this.status = 'ERROR';
        this.errorMessage = String(errorMsg);
        this.lastUpdated = Date.now();
        logger.error('ACCOUNT', `Pionex OpenAPI balance error: ${this.errorMessage}`);
        return { success: false, message: this.errorMessage };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.status = 'ERROR';
      this.errorMessage = msg;
      this.lastUpdated = Date.now();
      logger.error('ACCOUNT', `Network or runtime error fetching Pionex balances: ${msg}`);
      return { success: false, message: msg };
    }
  }

  /**
   * Recalculates USD price & total valuation for each holding using REAL live Pionex ticker prices
   */
  private recalculateValuations() {
    let totalUsd = 0;
    let usdtTotal = 0;

    for (const b of this.balances) {
      let price = 0;
      const coin = b.coin;

      if (coin === 'USDT' || coin === 'USD') {
        price = 1.0;
        usdtTotal += b.total;
      } else if (coin === 'USDC' || coin === 'BUSD' || coin === 'DAI') {
        const ticker = pionexClient.getTicker(`${coin}_USDT`);
        price = ticker ? ticker.close : 1.0;
      } else {
        // Look for direct pair COIN_USDT
        const directTicker = pionexClient.getTicker(`${coin}_USDT`);
        if (directTicker && directTicker.close > 0) {
          price = directTicker.close;
        } else {
          // Look for COIN_USDC
          const usdcTicker = pionexClient.getTicker(`${coin}_USDC`);
          if (usdcTicker && usdcTicker.close > 0) {
            price = usdcTicker.close;
          } else {
            // Look for COIN_BTC
            const btcPairTicker = pionexClient.getTicker(`${coin}_BTC`);
            const btcUsdtTicker = pionexClient.getTicker('BTC_USDT');
            if (btcPairTicker && btcUsdtTicker) {
              price = btcPairTicker.close * btcUsdtTicker.close;
            } else {
              // Look for COIN_ETH
              const ethPairTicker = pionexClient.getTicker(`${coin}_ETH`);
              const ethUsdtTicker = pionexClient.getTicker('ETH_USDT');
              if (ethPairTicker && ethUsdtTicker) {
                price = ethPairTicker.close * ethUsdtTicker.close;
              }
            }
          }
        }
      }

      b.estimatedUsdPrice = price;
      b.estimatedUsdValue = b.total * price;
      totalUsd += b.estimatedUsdValue;
    }

    // Sort balances so largest USD valuation and non-zero balances are at top
    this.balances.sort((a, b) => {
      if (b.estimatedUsdValue !== a.estimatedUsdValue) {
        return b.estimatedUsdValue - a.estimatedUsdValue;
      }
      if (b.total !== a.total) {
        return b.total - a.total;
      }
      return a.coin.localeCompare(b.coin);
    });

    this.totalEstimatedUsdValue = totalUsd;
    this.usdtBalance = usdtTotal;
  }
}

export const pionexAccountService = new PionexAccountService();
