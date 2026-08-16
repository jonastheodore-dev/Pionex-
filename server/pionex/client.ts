import WebSocket from 'ws';
import crypto from 'crypto';
import { PionexSymbol, PionexTicker } from '../../src/types';
import { logger } from '../logger';

export type ConnectionStatus = 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'STALE_DATA' | 'ERROR';
export type EngineHealthState = 'RUNNING' | 'DEGRADED' | 'RECONNECTING' | 'STOPPED' | 'ERROR';
export type RestStatus = 'OK' | 'FALLBACK_ACTIVE' | 'DEGRADED' | 'ERROR';

export interface MarketUpdateCallback {
  (updatedSymbols: string[], source: 'WEBSOCKET' | 'REST'): void;
}

export class PionexClient {
  private restBaseUrl = 'https://api.pionex.com';
  private wsUrl = 'wss://ws.pionex.com/wsPub';

  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'DISCONNECTED';
  private wsStatus: 'OPEN' | 'CONNECTING' | 'CLOSED' | 'ERROR' = 'CLOSED';
  private restStatus: RestStatus = 'OK';
  private engineHealthState: EngineHealthState = 'STOPPED';
  private lastError: string | null = null;

  private symbolsMap: Map<string, PionexSymbol> = new Map();
  private tickersMap: Map<string, PionexTicker> = new Map();
  private subscribedDepthSymbols: Set<string> = new Set();

  private lastMarketUpdateTime = 0;
  private pingInterval: NodeJS.Timeout | null = null;
  private restSyncInterval: NodeJS.Timeout | null = null;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private isReconnecting = false;
  private reconnectAttempt = 0;
  private readonly reconnectDelays = [1000, 2000, 4000, 8000, 15000];
  private listeners: MarketUpdateCallback[] = [];

  // API credentials stored securely in memory
  private apiKey: string = process.env.PIONEX_API_KEY || '';
  private apiSecret: string = process.env.PIONEX_API_SECRET || '';
  private credentialsStatus: 'UNCONFIGURED' | 'VALID' | 'INVALID' | 'TESTING' = 'UNCONFIGURED';

  constructor() {
    if (this.apiKey && this.apiSecret) {
      this.credentialsStatus = 'TESTING';
      this.testCredentials(this.apiKey, this.apiSecret).then((valid) => {
        this.credentialsStatus = valid ? 'VALID' : 'INVALID';
      });
    }
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getWsStatus(): 'OPEN' | 'CONNECTING' | 'CLOSED' | 'ERROR' {
    return this.wsStatus;
  }

  public getRestStatus(): RestStatus {
    return this.restStatus;
  }

  public getEngineHealthState(): EngineHealthState {
    if (this.wsStatus === 'OPEN' && this.tickersMap.size > 0) {
      return 'RUNNING';
    }
    if (this.isReconnecting || this.wsStatus === 'CONNECTING') {
      return this.tickersMap.size > 0 ? 'DEGRADED' : 'RECONNECTING';
    }
    if (this.status === 'ERROR') {
      return 'ERROR';
    }
    if (this.tickersMap.size > 0) {
      return 'DEGRADED';
    }
    return this.engineHealthState;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public getLastMarketUpdateTime(): number {
    return this.lastMarketUpdateTime;
  }

  public getSymbols(): PionexSymbol[] {
    return Array.from(this.symbolsMap.values());
  }

  public getSymbolsMap(): Map<string, PionexSymbol> {
    return this.symbolsMap;
  }

  public getTickers(): PionexTicker[] {
    return Array.from(this.tickersMap.values());
  }

  public getCredentialsStatus(): {
    status: 'UNCONFIGURED' | 'VALID' | 'INVALID' | 'TESTING';
    hasApiKey: boolean;
    apiKeyMasked: string;
  } {
    const hasKey = Boolean(this.apiKey && this.apiKey.trim().length > 0);
    const masked = hasKey
      ? `${this.apiKey.slice(0, 4)}...${this.apiKey.slice(-4)}`
      : '';
    return {
      status: this.credentialsStatus,
      hasApiKey: hasKey,
      apiKeyMasked: masked,
    };
  }

  public setCredentials(apiKey: string, apiSecret: string) {
    this.apiKey = apiKey.trim();
    this.apiSecret = apiSecret.trim();
    if (!this.apiKey || !this.apiSecret) {
      this.credentialsStatus = 'UNCONFIGURED';
      logger.info('CONFIG', 'Pionex API credentials cleared.');
      return;
    }
    this.credentialsStatus = 'TESTING';
    logger.info('CONFIG', 'Pionex API credentials updated, validating...');
    this.testCredentials(this.apiKey, this.apiSecret).then((valid) => {
      this.credentialsStatus = valid ? 'VALID' : 'INVALID';
      if (valid) {
        logger.success('CONFIG', 'Pionex API credentials validated successfully.');
      } else {
        logger.error('CONFIG', 'Pionex API credentials verification failed.');
      }
    });
  }

  public onMarketUpdate(callback: MarketUpdateCallback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== callback);
    };
  }

  private notifyMarketUpdate(symbols: string[], source: 'WEBSOCKET' | 'REST') {
    if (symbols.length === 0) return;
    this.lastMarketUpdateTime = Date.now();
    for (const listener of this.listeners) {
      try {
        listener(symbols, source);
      } catch (err) {
        console.error('Error in market update listener:', err);
      }
    }
  }

  public async start() {
    logger.info('CONNECTION', 'Starting Pionex client...');
    this.status = 'CONNECTING';

    // 1. Fetch available symbols
    await this.fetchSymbols();

    // 2. Fetch initial market snapshot (both bookTickers and 24h tickers)
    await this.fetchTickersREST();

    // 3. Connect WebSocket for live streaming
    this.connectWebSocket();

    // 4. Setup periodic REST sync (every 2.5 seconds) to ensure all 300+ pairs have real-time live bid/ask spreads
    if (this.restSyncInterval) clearInterval(this.restSyncInterval);
    this.restSyncInterval = setInterval(() => {
      this.fetchTickersREST();
    }, 2500);
  }

  public async fetchSymbols(): Promise<boolean> {
    try {
      const url = `${this.restBaseUrl}/api/v1/common/symbols`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) {
        throw new Error(`HTTP error ${res.status}: ${res.statusText}`);
      }
      const data = await res.json();
      if (data && data.result && data.data && Array.isArray(data.data.symbols)) {
        const symbols: any[] = data.data.symbols;
        this.symbolsMap.clear();
        for (const s of symbols) {
          const isSpot = s.type === 'SPOT' || !s.type || (s.symbol && s.symbol.includes('_'));
          const isEnabled = s.enable !== false;
          if (isSpot && isEnabled && s.symbol && s.baseCurrency && s.quoteCurrency) {
            const symObj: PionexSymbol = {
              symbol: s.symbol,
              baseCurrency: s.baseCurrency,
              quoteCurrency: s.quoteCurrency,
              basePrecision: s.basePrecision || 4,
              quotePrecision: s.quotePrecision || 2,
              minAmount: s.minAmount || '0.0001',
              minTradeSize: s.minTradeSize || '0.0001',
              maxTradeSize: s.maxTradeSize || '1000000',
              status: 'TRADING',
            };
            this.symbolsMap.set(s.symbol, symObj);
            // Also index normalized version if contains _PERP
            if (s.symbol.endsWith('_PERP')) {
              this.symbolsMap.set(s.symbol.replace(/_PERP$/, ''), {
                ...symObj,
                symbol: s.symbol.replace(/_PERP$/, ''),
              });
            }
          }
        }
        logger.success('SUBSCRIPTION', `Loaded ${this.symbolsMap.size} active spot trading pairs from Pionex.`);
        return true;
      } else {
        throw new Error('Unexpected symbols response structure from Pionex API');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('API', `Failed to fetch Pionex trading symbols: ${msg}`);
      return false;
    }
  }

  public getTicker(symbol: string): PionexTicker | undefined {
    if (!symbol) return undefined;
    const direct = this.tickersMap.get(symbol);
    if (direct) return direct;
    const stripped = symbol.replace(/_PERP$/, '');
    const norm = this.tickersMap.get(stripped);
    if (norm) return norm;
    const perp = this.tickersMap.get(`${stripped}_PERP`);
    if (perp) return perp;
    return undefined;
  }

  public async fetchTickersREST(): Promise<boolean> {
    try {
      const [bookRes, tickerRes] = await Promise.allSettled([
        fetch(`${this.restBaseUrl}/api/v1/market/bookTickers`, { headers: { Accept: 'application/json' } }),
        fetch(`${this.restBaseUrl}/api/v1/market/tickers`, { headers: { Accept: 'application/json' } }),
      ]);

      const now = Date.now();
      const updatedSymbols: string[] = [];

      // 1. Process real-time order book tickers (actual bidPrice, askPrice, bidSize, askSize)
      if (bookRes.status === 'fulfilled' && bookRes.value.ok) {
        const data = await bookRes.value.json();
        if (data && data.result && data.data && Array.isArray(data.data.tickers)) {
          for (const b of data.data.tickers) {
            const rawSym = b.symbol;
            const spotSym = rawSym.replace(/_PERP$/, '');
            const bid = parseFloat(b.bidPrice || '0');
            const ask = parseFloat(b.askPrice || '0');
            const bidSize = parseFloat(b.bidSize || '0');
            const askSize = parseFloat(b.askSize || '0');

            if (bid > 0 && ask > 0) {
              const existing = this.tickersMap.get(spotSym) || this.tickersMap.get(rawSym);
              const tickerObj: PionexTicker = {
                symbol: spotSym,
                bid,
                bidSize: bidSize || existing?.bidSize || 1,
                ask,
                askSize: askSize || existing?.askSize || 1,
                close: existing?.close || (bid + ask) / 2,
                open: existing?.open || 0,
                high: existing?.high || 0,
                low: existing?.low || 0,
                volume: existing?.volume || 0,
                amount: existing?.amount || 0,
                timestamp: b.timestamp || now,
                source: 'REST',
              };

              this.tickersMap.set(spotSym, tickerObj);
              this.tickersMap.set(rawSym, { ...tickerObj, symbol: rawSym });

              if (!updatedSymbols.includes(spotSym)) {
                updatedSymbols.push(spotSym);
              }
            }
          }
        }
      }

      // 2. Process 24h tickers (open, close, high, low, volume, amount)
      if (tickerRes.status === 'fulfilled' && tickerRes.value.ok) {
        const data = await tickerRes.value.json();
        if (data && data.result && data.data && Array.isArray(data.data.tickers)) {
          for (const t of data.data.tickers) {
            const rawSym = t.symbol;
            const spotSym = rawSym.replace(/_PERP$/, '');
            const existing = this.tickersMap.get(spotSym) || this.tickersMap.get(rawSym);
            const close = parseFloat(t.close || t.last || '0');
            const open = parseFloat(t.open || '0');
            const high = parseFloat(t.high || '0');
            const low = parseFloat(t.low || '0');
            const volume = parseFloat(t.volume || '0');
            const amount = parseFloat(t.amount || '0');

            const bid = existing?.bid || (close > 0 ? close * 0.9998 : 0);
            const ask = existing?.ask || (close > 0 ? close * 1.0002 : 0);

            const tickerObj: PionexTicker = {
              symbol: spotSym,
              bid,
              bidSize: existing?.bidSize || 1,
              ask,
              askSize: existing?.askSize || 1,
              close: close || existing?.close || 0,
              open,
              high,
              low,
              volume,
              amount,
              timestamp: t.time || existing?.timestamp || now,
              source: 'REST',
            };

            this.tickersMap.set(spotSym, tickerObj);
            this.tickersMap.set(rawSym, { ...tickerObj, symbol: rawSym });

            if (!updatedSymbols.includes(spotSym)) {
              updatedSymbols.push(spotSym);
            }
          }
        }
      }

      if (this.tickersMap.size > 0) {
        this.status = 'CONNECTED';
        this.lastMarketUpdateTime = now;
      }

      if (updatedSymbols.length > 0) {
        this.notifyMarketUpdate(updatedSymbols, 'REST');
      }

      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (this.status === 'CONNECTED' && Date.now() - this.lastMarketUpdateTime > 15000) {
        this.status = 'STALE_DATA';
        logger.warn('STALE', `Pionex market data stale: ${msg}`);
      }
      return false;
    }
  }

  public getHealthStats() {
    const tickers = Array.from(this.tickersMap.values());
    const now = Date.now();
    const withBidAsk = tickers.filter((t) => t.bid > 0 && t.ask > 0).length;
    const staleCount = tickers.filter((t) => now - t.timestamp > 4000).length;
    return {
      symbolsLoaded: this.symbolsMap.size,
      tickersReceived: this.tickersMap.size,
      tickersWithBidAsk: withBidAsk,
      tickersStale: staleCount,
      lastUpdateTime: this.lastMarketUpdateTime,
    };
  }

  public async fetchOrderBookDepth(symbol: string, limit = 20): Promise<{
    bids: [number, number][];
    asks: [number, number][];
    timestamp: number;
  } | null> {
    try {
      const url = `${this.restBaseUrl}/api/v1/market/depth?symbol=${encodeURIComponent(symbol)}&limit=${limit}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.result && data.data) {
        const rawBids = data.data.bids || [];
        const rawAsks = data.data.asks || [];
        return {
          bids: rawBids.map((b: [string, string]) => [parseFloat(b[0]), parseFloat(b[1])]),
          asks: rawAsks.map((a: [string, string]) => [parseFloat(a[0]), parseFloat(a[1])]),
          timestamp: data.data.time || Date.now(),
        };
      }
      return null;
    } catch (err) {
      return null;
    }
  }

  public subscribeSymbolsDepth(symbols: string[]) {
    for (const sym of symbols) {
      this.subscribedDepthSymbols.add(sym);
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    for (const sym of symbols) {
      try {
        this.ws.send(
          JSON.stringify({
            op: 'SUBSCRIBE',
            topic: 'DEPTH',
            symbol: sym,
            limit: 5,
          })
        );
      } catch (e) {
        // ignore send error
      }
    }
  }

  private connectWebSocket() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      this.wsStatus = 'CONNECTING';
      logger.info('CONNECTION', `Establishing WebSocket connection to ${this.wsUrl} (attempt ${this.reconnectAttempt + 1})...`);
      this.ws = new WebSocket(this.wsUrl);

      this.ws.on('open', () => {
        this.wsStatus = 'OPEN';
        this.status = 'CONNECTED';
        this.restStatus = 'OK';
        this.isReconnecting = false;
        this.reconnectAttempt = 0;
        this.lastError = null;
        logger.success('CONNECTION', 'Pionex WebSocket connected successfully.');

        // Subscribe to TICKERS topic
        const subscribeMsg = JSON.stringify({
          op: 'SUBSCRIBE',
          topic: 'TICKERS',
        });
        this.ws?.send(subscribeMsg);
        logger.info('SUBSCRIPTION', 'Subscribed to Pionex TICKERS real-time stream.');

        // Resubscribe to all active depth symbols
        if (this.subscribedDepthSymbols.size > 0) {
          const depthSyms = Array.from(this.subscribedDepthSymbols);
          for (const sym of depthSyms) {
            try {
              this.ws?.send(
                JSON.stringify({
                  op: 'SUBSCRIBE',
                  topic: 'DEPTH',
                  symbol: sym,
                  limit: 5,
                })
              );
            } catch (err) {
              // ignore
            }
          }
          logger.info('SUBSCRIPTION', `Resubscribed to DEPTH for ${this.subscribedDepthSymbols.size} symbols.`);
        }

        // Setup Ping Heartbeat (every 15s)
        if (this.pingInterval) clearInterval(this.pingInterval);
        this.pingInterval = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ op: 'PING' }));
          }
        }, 15000);
      });

      this.ws.on('message', (raw: WebSocket.Data) => {
        try {
          const str = raw.toString();
          const parsed = JSON.parse(str);

          if (parsed.op === 'PONG') {
            return;
          }

          const now = Date.now();

          // Handle DEPTH updates
          if (parsed.topic === 'DEPTH' && parsed.data) {
            const d = parsed.data;
            const rawSym = d.symbol || parsed.symbol;
            if (rawSym) {
              const spotSym = rawSym.replace(/_PERP$/, '');
              const bids = d.bids || [];
              const asks = d.asks || [];
              const bestBid = bids.length > 0 ? parseFloat(bids[0][0]) : 0;
              const bestBidSize = bids.length > 0 ? parseFloat(bids[0][1]) : 0;
              const bestAsk = asks.length > 0 ? parseFloat(asks[0][0]) : 0;
              const bestAskSize = asks.length > 0 ? parseFloat(asks[0][1]) : 0;

              if (bestBid > 0 && bestAsk > 0) {
                const existing = this.tickersMap.get(spotSym) || this.tickersMap.get(rawSym);
                const tickerObj: PionexTicker = {
                  symbol: spotSym,
                  bid: bestBid,
                  bidSize: bestBidSize || existing?.bidSize || 1,
                  ask: bestAsk,
                  askSize: bestAskSize || existing?.askSize || 1,
                  close: existing?.close || (bestBid + bestAsk) / 2,
                  open: existing?.open || 0,
                  high: existing?.high || 0,
                  low: existing?.low || 0,
                  volume: existing?.volume || 0,
                  amount: existing?.amount || 0,
                  timestamp: d.timestamp || d.time || now,
                  source: 'WEBSOCKET',
                };
                this.tickersMap.set(spotSym, tickerObj);
                this.tickersMap.set(rawSym, { ...tickerObj, symbol: rawSym });
                this.notifyMarketUpdate([spotSym], 'WEBSOCKET');
              }
            }
            return;
          }

          // Handle TICKERS updates
          if (parsed.topic === 'TICKERS' && parsed.data) {
            const data = parsed.data;
            const updatedSymbols: string[] = [];

            const items = Array.isArray(data) ? data : [data];
            for (const t of items) {
              const rawSym = t.symbol;
              const spotSym = rawSym.replace(/_PERP$/, '');
              const bid = parseFloat(t.bid || '0');
              const ask = parseFloat(t.ask || '0');
              const close = parseFloat(t.close || t.last || '0');

              if (spotSym && (bid > 0 || close > 0)) {
                const existing = this.tickersMap.get(spotSym) || this.tickersMap.get(rawSym);
                const finalBid = bid > 0 ? bid : (existing?.bid || close * 0.9998);
                const finalAsk = ask > 0 ? ask : (existing?.ask || close * 1.0002);

                const tickerObj: PionexTicker = {
                  symbol: spotSym,
                  bid: finalBid,
                  bidSize: parseFloat(t.bidSize || t.bid_size || '0') || (existing?.bidSize || 1),
                  ask: finalAsk,
                  askSize: parseFloat(t.askSize || t.ask_size || '0') || (existing?.askSize || 1),
                  close: close || existing?.close || (finalBid + finalAsk) / 2,
                  open: parseFloat(t.open || '0') || (existing?.open || 0),
                  high: parseFloat(t.high || '0') || (existing?.high || 0),
                  low: parseFloat(t.low || '0') || (existing?.low || 0),
                  volume: parseFloat(t.volume || '0') || (existing?.volume || 0),
                  amount: parseFloat(t.amount || '0') || (existing?.amount || 0),
                  timestamp: t.time || now,
                  source: 'WEBSOCKET',
                };

                this.tickersMap.set(spotSym, tickerObj);
                this.tickersMap.set(rawSym, { ...tickerObj, symbol: rawSym });

                if (!updatedSymbols.includes(spotSym)) {
                  updatedSymbols.push(spotSym);
                }
              }
            }

            if (updatedSymbols.length > 0) {
              this.status = 'CONNECTED';
              this.notifyMarketUpdate(updatedSymbols, 'WEBSOCKET');
            }
          }
        } catch (err) {
          // JSON parse error
        }
      });

      this.ws.on('error', (err: Error) => {
        this.wsStatus = 'ERROR';
        this.lastError = `WebSocket error: ${err.message}`;
        this.restStatus = 'FALLBACK_ACTIVE';
        logger.error('CONNECTION', `Pionex WebSocket error: ${err.message}. Triggering REST fallback.`);
        // Run immediate REST fetch as fallback
        this.fetchTickersREST().catch(() => {});
      });

      this.ws.on('close', (code: number, reason: Buffer) => {
        this.wsStatus = 'CLOSED';
        this.restStatus = 'FALLBACK_ACTIVE';
        const delay = this.reconnectDelays[Math.min(this.reconnectAttempt, this.reconnectDelays.length - 1)];
        logger.warn('CONNECTION', `Pionex WebSocket closed (code: ${code}, reason: ${reason.toString() || 'none'}). Reconnecting in ${delay}ms with REST fallback active.`);
        if (this.pingInterval) clearInterval(this.pingInterval);
        // Run immediate REST fetch as fallback
        this.fetchTickersREST().catch(() => {});
        this.scheduleReconnect();
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.wsStatus = 'ERROR';
      this.lastError = `WS init failed: ${msg}`;
      this.restStatus = 'FALLBACK_ACTIVE';
      logger.error('CONNECTION', `Failed to open Pionex WebSocket: ${msg}`);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.isReconnecting) return;
    this.isReconnecting = true;
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);

    const delay = this.reconnectDelays[Math.min(this.reconnectAttempt, this.reconnectDelays.length - 1)];
    this.reconnectAttempt++;

    this.reconnectTimeout = setTimeout(() => {
      this.isReconnecting = false;
      this.connectWebSocket();
    }, delay);
  }

  /**
   * Safely tests API Key and Secret against Pionex OpenAPI without exposing the secret.
   */
  public async testCredentials(key: string, secret: string): Promise<boolean> {
    if (!key || !secret) return false;
    try {
      const timestamp = Date.now();
      const path = '/api/v1/account/balances';
      const method = 'GET';
      const message = `${method}${path}?timestamp=${timestamp}`;

      const signature = crypto
        .createHmac('sha256', secret)
        .update(message)
        .digest('hex');

      const url = `${this.restBaseUrl}${path}?timestamp=${timestamp}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'PIONEX-KEY': key,
          'PIONEX-SIGNATURE': signature,
          'PIONEX-TIMESTAMP': String(timestamp),
          'Accept': 'application/json',
        },
      });

      const data = await res.json();
      if (data && data.result === true) {
        return true;
      }
      return false;
    } catch (err) {
      return false;
    }
  }

  /**
   * Fetch authenticated account balances direct
   */
  public async fetchAccountBalancesDirect(): Promise<{
    success: boolean;
    balances?: Array<{ coin: string; free: string; frozen: string }>;
    error?: string;
  }> {
    if (!this.apiKey || !this.apiSecret) {
      return { success: false, error: 'API credentials not configured' };
    }
    try {
      const timestamp = Date.now();
      const path = '/api/v1/account/balances';
      const method = 'GET';
      const message = `${method}${path}?timestamp=${timestamp}`;

      const signature = crypto
        .createHmac('sha256', this.apiSecret)
        .update(message)
        .digest('hex');

      const url = `${this.restBaseUrl}${path}?timestamp=${timestamp}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'PIONEX-KEY': this.apiKey,
          'PIONEX-SIGNATURE': signature,
          'PIONEX-TIMESTAMP': String(timestamp),
          'Accept': 'application/json',
        },
      });

      const data = await res.json();
      if (data && data.result && data.data && Array.isArray(data.data.balances)) {
        return { success: true, balances: data.data.balances };
      }
      return { success: false, error: data?.message || 'Failed to fetch balances' };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Place an authenticated order on Pionex OpenAPI
   */
  public async placeOrder(params: {
    symbol: string;
    side: 'BUY' | 'SELL';
    type: 'LIMIT' | 'MARKET';
    size?: number;
    amount?: number;
    price?: number;
    clientOrderId?: string;
  }): Promise<{
    success: boolean;
    orderId?: string;
    clientOrderId?: string;
    message?: string;
    error?: string;
    data?: any;
  }> {
    if (!this.apiKey || !this.apiSecret) {
      return { success: false, error: 'API credentials not configured' };
    }

    try {
      const timestamp = Date.now();
      const path = '/api/v1/trade/order';
      const method = 'POST';

      const bodyObj: Record<string, any> = {
        symbol: params.symbol,
        side: params.side,
        type: params.type,
        timestamp,
      };

      if (params.size !== undefined && params.size > 0) {
        bodyObj.size = String(params.size);
      }
      if (params.amount !== undefined && params.amount > 0) {
        bodyObj.amount = String(params.amount);
      }
      if (params.price !== undefined && params.price > 0) {
        bodyObj.price = String(params.price);
      }
      if (params.clientOrderId) {
        bodyObj.clientOrderId = params.clientOrderId;
      }

      const bodyStr = JSON.stringify(bodyObj);
      const message = `${method}${path}${bodyStr}`;

      const signature = crypto
        .createHmac('sha256', this.apiSecret)
        .update(message)
        .digest('hex');

      const url = `${this.restBaseUrl}${path}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'PIONEX-KEY': this.apiKey,
          'PIONEX-SIGNATURE': signature,
          'PIONEX-TIMESTAMP': String(timestamp),
          'Accept': 'application/json',
        },
        body: bodyStr,
      });

      const data = await res.json();
      if (data && data.result === true) {
        return {
          success: true,
          orderId: String(data.data?.orderId || ''),
          clientOrderId: data.data?.clientOrderId || params.clientOrderId,
          data: data.data,
        };
      }

      return {
        success: false,
        error: data?.message || data?.code || 'Order placement failed',
        data,
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Query authenticated order status on Pionex OpenAPI
   */
  public async getOrder(params: {
    symbol: string;
    orderId?: string;
    clientOrderId?: string;
  }): Promise<{
    success: boolean;
    data?: any;
    error?: string;
  }> {
    if (!this.apiKey || !this.apiSecret) {
      return { success: false, error: 'API credentials not configured' };
    }

    try {
      const timestamp = Date.now();
      const path = '/api/v1/trade/order';
      const method = 'GET';
      const queryParams = new URLSearchParams();
      queryParams.set('symbol', params.symbol);
      if (params.orderId) queryParams.set('orderId', params.orderId);
      if (params.clientOrderId) queryParams.set('clientOrderId', params.clientOrderId);
      queryParams.set('timestamp', String(timestamp));

      const queryString = queryParams.toString();
      const message = `${method}${path}?${queryString}`;

      const signature = crypto
        .createHmac('sha256', this.apiSecret)
        .update(message)
        .digest('hex');

      const url = `${this.restBaseUrl}${path}?${queryString}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'PIONEX-KEY': this.apiKey,
          'PIONEX-SIGNATURE': signature,
          'PIONEX-TIMESTAMP': String(timestamp),
          'Accept': 'application/json',
        },
      });

      const data = await res.json();
      if (data && data.result === true) {
        return {
          success: true,
          data: data.data,
        };
      }

      return {
        success: false,
        error: data?.message || 'Failed to query order',
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  public stop() {
    if (this.pingInterval) clearInterval(this.pingInterval);
    if (this.restSyncInterval) clearInterval(this.restSyncInterval);
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.status = 'DISCONNECTED';
    this.wsStatus = 'CLOSED';
    logger.info('CONNECTION', 'Pionex client stopped.');
  }
}

export const pionexClient = new PionexClient();
