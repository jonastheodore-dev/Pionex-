export interface PionexSymbol {
  symbol: string;
  baseCurrency: string;
  quoteCurrency: string;
  basePrecision: number;
  quotePrecision: number;
  minAmount: string;
  minTradeSize: string;
  maxTradeSize: string;
  status: string; // 'TRADING' | 'HALT' | 'BREAK'
}

export interface PionexTicker {
  symbol: string;
  bid: number;
  bidSize: number;
  ask: number;
  askSize: number;
  close: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  amount: number;
  timestamp: number;
  source: 'WEBSOCKET' | 'REST';
}

export interface PionexAssetBalance {
  coin: string;
  free: number;
  frozen: number;
  total: number;
  estimatedUsdPrice: number;
  estimatedUsdValue: number;
}

export interface PionexAccountData {
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR' | 'UNCONFIGURED' | 'FETCHING';
  hasCredentials: boolean;
  apiKeyMasked: string;
  lastUpdated: number;
  lastSuccessfulRequest: number;
  balances: PionexAssetBalance[];
  totalEstimatedUsdValue: number;
  usdtBalance: number;
  errorMessage?: string;
}

export interface TriangleLeg {
  step: 1 | 2 | 3;
  fromCurrency: string;
  toCurrency: string;
  pair: string;
  action: 'BUY' | 'SELL';
  price: number; // ask if BUY, bid if SELL
  priceType: 'ASK' | 'BID';
  inputAmount: number;
  outputAmount: number;
  feeAmount: number;
  feeCurrency: string;
}

export interface TriangularRoute {
  id: string; // e.g. "USDT->BTC->ETH->USDT"
  baseCurrency: string;
  currencyA: string;
  currencyB: string;
  pair1: string;
  action1: 'BUY' | 'SELL';
  pair2: string;
  action2: 'BUY' | 'SELL';
  pair3: string;
  action3: 'BUY' | 'SELL';
}

export interface ArbitrageOpportunity {
  id: string;
  timestamp: number;
  routeId: string;
  routeDescription: string;
  baseCurrency: string;
  startingAmount: number;
  legs: TriangleLeg[];
  grossAmount: number;
  grossProfit: number;
  grossProfitPercent: number;
  totalFees: number;
  feePercentTotal: number;
  slippageAmount: number;
  slippagePercent: number;
  finalAmount: number;
  netProfit: number;
  netProfitPercent: number;
  isProfitable: boolean;
  meetsThreshold: boolean;
  dataFreshnessMs: number;
  status: 'LIVE' | 'STALE' | 'DISCONNECTED';
  liquidityStatus?: 'SUFFICIENT' | 'LOW' | 'UNKNOWN';
  executionStatus?: 'WAITING' | 'VERIFYING' | 'EXECUTING' | 'LEG_1_FILLED' | 'LEG_2_FILLED' | 'LEG_3_FILLED' | 'COMPLETED' | 'EXPIRED' | 'REJECTED' | 'PARTIAL_FILL' | 'ERROR';
}

export interface RouteComparisonRecord {
  id: string;
  timestamp: number;
  routeId: string;
  routeDescription: string;
  baseCurrency: string;
  startingAmount: number;
  grossProfitPercent: number;
  netProfitPercent: number;
  feesPercent: number;
  slippagePercent: number;
  meetsThreshold: boolean;
  status: 'QUALIFIED' | 'BELOW_THRESHOLD' | 'REJECTED_STALE' | 'REJECTED_LIQUIDITY' | 'REJECTED_MISSING_DATA';
  rejectionReason?: string;
  dataFreshnessMs: number;
}

export interface PreExecutionVerification {
  verified: boolean;
  timestamp: number;
  routeId: string;
  scannerNetPercent: number;
  currentNetPercent: number;
  startingAmount: number;
  estimatedFinalAmount: number;
  estimatedNetProfit: number;
  freshnessOk: boolean;
  liquidityOk: boolean;
  balanceOk: boolean;
  availableBalance: number;
  currentLeg1Price: number;
  currentLeg2Price: number;
  currentLeg3Price: number;
  status: 'READY' | 'REJECTED' | 'EXPIRED';
  failureReason?: string;
}

export type ExecutionCycleStatus =
  | 'WAITING'
  | 'VERIFYING'
  | 'EXECUTING'
  | 'LEG_1_FILLED'
  | 'LEG_2_FILLED'
  | 'LEG_3_FILLED'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'PARTIAL_FILL'
  | 'ERROR';

export interface LegExecutionFill {
  step: 1 | 2 | 3;
  pair: string;
  side: 'BUY' | 'SELL';
  orderId?: string;
  clientOrderId?: string;
  requestedPrice: number;
  actualPrice: number;
  requestedSize: number;
  filledSize: number;
  filledAmount: number;
  feeAmount: number;
  feeCurrency: string;
  status: 'PENDING' | 'FILLED' | 'PARTIALLY_FILLED' | 'FAILED' | 'SKIPPED';
  timestamp: number;
  error?: string;
}

export interface ExecutionRecord {
  id: string;
  timestamp: number;
  completedAt?: number;
  routeId: string;
  routeDescription: string;
  baseCurrency: string;
  startingAmount: number;
  legs: LegExecutionFill[];
  estimatedNetProfitPercent: number;
  estimatedProfitUsd: number;
  actualFinalAmount: number;
  actualNetProfit: number;
  actualNetProfitPercent: number;
  actualFeesTotal: number;
  status: ExecutionCycleStatus;
  isSimulated?: boolean;
  failureReason?: string;
  executionMode: 'MANUAL' | 'AUTOMATIC';
}

export type BotEngineState = 'RUNNING' | 'DEGRADED' | 'RECONNECTING' | 'STOPPED' | 'ERROR';

export interface EngineStats {
  status: 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'STALE_DATA' | 'ERROR';
  engineHealthState: BotEngineState;
  wsStatus: 'OPEN' | 'CONNECTING' | 'CLOSED' | 'ERROR';
  restStatus: 'OK' | 'FALLBACK_ACTIVE' | 'DEGRADED' | 'ERROR';
  bootTime: number;
  serverUptimeSeconds: number;
  serverUptimeFormatted: string;
  lastMarketUpdate: number;
  lastCalcTimestamp: number;
  dataAgeMs: number;
  isStale: boolean;
  totalSymbolsAvailable: number;
  activeSymbolsSubscribed: number;
  tickersWithBidAsk: number;
  tickersStale: number;
  totalValidTriangles: number;
  completeRoutesCount: number;
  incompleteRoutesCount: number;
  calculationsPerSecond: number;
  uniqueRoutesPerSec: number;
  repeatedEvaluationsPerSec: number;
  calculationsPerMinute: number;
  totalCalculations: number;
  opportunitiesFoundTotal: number;
  opportunitiesAboveThreshold: number;
  rejectedOpportunities: number;
  rejectedBelowThreshold: number;
  rejectedMissingData: number;
  rejectedStaleData: number;
  rejectedInsufficientLiquidity: number;
  expiredOpportunities: number;
  activeOpportunitiesCount: number;
  selectedOpportunitiesCount: number;
  minNetProfitPercent?: number;
  bestOpportunity: ArbitrageOpportunity | null;
  lastQualifyingOpportunity?: ArbitrageOpportunity | null;
  lastError?: string | null;
  uptimeSeconds: number;
  hasApiCredentials: boolean;
  apiCredentialsStatus: 'UNCONFIGURED' | 'VALID' | 'INVALID' | 'TESTING';
  autoExecutionEnabled: boolean;
  emergencyStopActive: boolean;
  activeExecutionsCount: number;
  totalCompletedExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  totalRealizedNetProfit: number;
  todayLossUsd: number;
  missingTickerList?: { routeId: string; missingPair: string; reason?: string }[];
}

export interface SystemLog {
  id: string;
  timestamp: number;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  category: 'CONNECTION' | 'SUBSCRIPTION' | 'SCANNER' | 'API' | 'STALE' | 'CONFIG' | 'ACCOUNT' | 'EXECUTION';
  message: string;
  details?: Record<string, unknown>;
}

export interface AppSettings {
  minNetProfitPercent: number; // default 1.50%
  startingAmount: number; // default 50 USDT
  tradingFeePercent: number; // default 0.05% per leg (Pionex standard spot maker/taker is 0.05%)
  slippagePercent: number; // default 0.05% per leg
  dataFreshnessLimitMs: number; // default 4000ms
  scannerEnabled: boolean; // default true
  targetBaseCurrencies: string[]; // default ['USDT', 'BTC', 'ETH', 'USDC']
  maxDisplayOpportunities: number; // default 50
  soundAlerts: boolean; // default false
  theme: 'dark' | 'light';

  // Execution Safety Settings
  autoExecution: boolean; // default false (OFF by default)
  maxCapitalPerCycle: number; // default 50 USDT
  maxDailyLoss: number; // default 20 USDT
  maxConcurrentExecutions: number; // default 1
  maxSlippagePercent: number; // default 0.10%
  emergencyStop: boolean; // default false
}
