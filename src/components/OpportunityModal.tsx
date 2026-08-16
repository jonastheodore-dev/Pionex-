import { useState } from 'react';
import {
  X,
  ArrowRight,
  ShieldCheck,
  Clock,
  DollarSign,
  Percent,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Sparkles,
  Play,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ArbitrageOpportunity, ExecutionRecord, PreExecutionVerification } from '../types';
import { executeOpportunity, verifyOpportunityBeforeExecution } from '../services/api';

interface Props {
  opportunity: ArbitrageOpportunity | null;
  onClose: () => void;
  onExecutionCompleted?: (record: ExecutionRecord) => void;
}

export function OpportunityModal({ opportunity, onClose, onExecutionCompleted }: Props) {
  const [copiedStep, setCopiedStep] = useState<number | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<PreExecutionVerification | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<ExecutionRecord | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  if (!opportunity) return null;

  const copyToClipboard = (text: string, stepNumber: number) => {
    navigator.clipboard.writeText(text);
    setCopiedStep(stepNumber);
    setTimeout(() => setCopiedStep(null), 2000);
  };

  const handleVerify = async () => {
    try {
      setIsVerifying(true);
      setExecutionError(null);
      const result = await verifyOpportunityBeforeExecution(opportunity);
      setVerificationResult(result);
    } catch (err) {
      setExecutionError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleExecute = async () => {
    try {
      setIsExecuting(true);
      setExecutionError(null);
      const result = await executeOpportunity(opportunity, 'MANUAL');
      setExecutionResult(result);
      if (result.status === 'COMPLETED') {
        onExecutionCompleted?.(result);
      } else {
        setExecutionError(result.failureReason || `Execution finished with status: ${result.status}`);
      }
    } catch (err) {
      setExecutionError(err instanceof Error ? err.message : 'Execution failed');
    } finally {
      setIsExecuting(false);
    }
  };

  const isLive = opportunity.status === 'LIVE';
  const isProfitable = opportunity.netProfit > 0;

  return (
    <div
      id="opportunity-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="opportunity-modal-content"
        className="bg-slate-900 border border-slate-700/80 rounded-xl max-w-3xl w-full shadow-2xl overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-lg ${
                isProfitable ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-400'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white font-mono">
                  {opportunity.routeDescription}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                    isLive
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      : 'bg-amber-950 text-amber-400 border border-amber-800'
                  }`}
                >
                  {opportunity.status}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                Verified Pionex Spot Arbitrage Route &bull; {new Date(opportunity.timestamp).toLocaleTimeString()} (
                {Math.round(opportunity.dataFreshnessMs)}ms freshness)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono uppercase">Starting Capital</span>
              <p className="text-base font-bold text-white font-mono mt-0.5">
                {opportunity.startingAmount.toLocaleString()} {opportunity.baseCurrency}
              </p>
            </div>

            <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono uppercase">Gross Return</span>
              <p className="text-base font-bold text-slate-200 font-mono mt-0.5">
                {opportunity.grossProfitPercent >= 0 ? '+' : ''}
                {opportunity.grossProfitPercent.toFixed(3)}%
              </p>
            </div>

            <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono uppercase">Est. Total Fees &amp; Slip</span>
              <p className="text-base font-bold text-amber-400/90 font-mono mt-0.5">
                -{(opportunity.feePercentTotal + opportunity.slippagePercent).toFixed(2)}%
              </p>
            </div>

            <div
              className={`p-3 rounded-lg border font-mono ${
                opportunity.netProfitPercent >= 1.5
                  ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                  : isProfitable
                  ? 'bg-emerald-950/40 border-emerald-800/40 text-emerald-400'
                  : 'bg-rose-950/40 border-rose-800/40 text-rose-400'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase opacity-80">Estimated Net Profit</span>
              <p className="text-lg font-extrabold mt-0.5">
                {opportunity.netProfitPercent >= 0 ? '+' : ''}
                {opportunity.netProfitPercent.toFixed(3)}%
              </p>
              <span className="text-[11px] font-mono opacity-90 block">
                (&asymp; {opportunity.netProfit >= 0 ? '+' : ''}${opportunity.netProfit.toFixed(2)}{' '}
                {opportunity.baseCurrency})
              </span>
            </div>
          </div>

          {/* STAGE 3 & 4: PRE-EXECUTION VERIFICATION & EXECUTION */}
          <div className="bg-slate-950 p-4 rounded-xl border border-cyan-900/40 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  Stage 3 &amp; 4: Verification &amp; Safe Execution
                </h4>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                  Pre-check live order book &amp; balance, then execute 3 legs server-side.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  id="modal-verify-btn"
                  onClick={handleVerify}
                  disabled={isVerifying || isExecuting}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors"
                >
                  {isVerifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>{isVerifying ? 'Checking...' : 'Pre-Check Route'}</span>
                </button>

                <button
                  id="modal-execute-btn"
                  onClick={handleExecute}
                  disabled={isExecuting || isVerifying}
                  className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  {isExecuting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-slate-950" />}
                  <span>{isExecuting ? 'Executing 3 Legs...' : 'Execute Arbitrage'}</span>
                </button>
              </div>
            </div>

            {/* Verification Result Feedback */}
            {verificationResult && (
              <div
                className={`p-3 rounded-lg border text-xs font-mono space-y-2 ${
                  verificationResult.verified
                    ? 'bg-emerald-950/50 border-emerald-800 text-emerald-300'
                    : 'bg-rose-950/50 border-rose-800 text-rose-300'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Pre-Check: {verificationResult.verified ? 'READY TO EXECUTE' : 'VERIFICATION FAILED'}</span>
                  <span>Live Net: {verificationResult.currentNetPercent.toFixed(2)}%</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-300 pt-1 border-t border-slate-800">
                  <div>Freshness: {verificationResult.freshnessOk ? '✅ Fresh' : '❌ Stale'}</div>
                  <div>Liquidity: {verificationResult.liquidityOk ? '✅ Adequate' : '❌ Low'}</div>
                  <div>Balance: {verificationResult.balanceOk ? `✅ ${verificationResult.availableBalance.toFixed(2)}` : '❌ Low'}</div>
                  <div>Threshold (&ge;1.5%): {verificationResult.currentNetPercent >= 1.5 ? '✅ Met' : '❌ Below'}</div>
                </div>
                {verificationResult.failureReason && (
                  <p className="text-rose-400 font-semibold pt-1">Reason: {verificationResult.failureReason}</p>
                )}
              </div>
            )}

            {/* Execution Result Feedback */}
            {executionResult && (
              <div
                className={`p-3.5 rounded-lg border text-xs font-mono space-y-2 ${
                  executionResult.status === 'COMPLETED'
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300'
                    : 'bg-amber-950/80 border-amber-600 text-amber-300'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-sm">
                  <span>Status: {executionResult.status}</span>
                  <span>Realized Profit: {executionResult.actualNetProfit >= 0 ? '+' : ''}${executionResult.actualNetProfit.toFixed(4)} ({executionResult.actualNetProfitPercent.toFixed(2)}%)</span>
                </div>
                <div className="space-y-1 text-[11px] text-slate-300 pt-1 border-t border-slate-800">
                  <div>Estimated Net: {executionResult.estimatedNetProfitPercent.toFixed(2)}% | Actual Realized: {executionResult.actualNetProfitPercent.toFixed(2)}%</div>
                  <div>Legs Filled: {executionResult.legs.filter((l) => l.status === 'FILLED').length}/3</div>
                </div>
              </div>
            )}

            {executionError && !executionResult && (
              <div className="p-2.5 rounded bg-rose-950/60 border border-rose-800 text-rose-300 text-xs font-mono flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{executionError}</span>
              </div>
            )}
          </div>

          {/* 3-Leg Execution Breakdown */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-400" />
                Execution Breakdown (3 Legs on Pionex)
              </h4>
              <span className="text-[11px] text-slate-400 font-mono">
                Formula: Final = Start &times; Leg1 &times; Leg2 &times; Leg3 &minus; Costs
              </span>
            </div>

            <div className="space-y-3">
              {opportunity.legs.map((leg) => (
                <div
                  key={leg.step}
                  className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="h-7 w-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-mono font-bold text-xs text-emerald-400 shrink-0">
                      {leg.step}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                            leg.action === 'BUY'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : 'bg-purple-950 text-purple-400 border border-purple-800'
                          }`}
                        >
                          {leg.action}
                        </span>
                        <span className="font-mono font-bold text-white text-sm">{leg.pair}</span>
                        <span className="text-xs text-slate-400 font-mono">
                          ({leg.fromCurrency} &rarr; {leg.toCurrency})
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 font-mono mt-1">
                        Execution Price:{' '}
                        <span className="text-slate-200 font-semibold">
                          {leg.price < 0.01 ? leg.price.toFixed(8) : leg.price.toFixed(4)}
                        </span>{' '}
                        <span className="text-[10px] text-slate-500">({leg.priceType})</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-500 font-mono block">Converted Amount</span>
                      <span className="text-xs font-mono font-bold text-emerald-400">
                        &rarr; {leg.outputAmount < 1 ? leg.outputAmount.toFixed(6) : leg.outputAmount.toFixed(4)}{' '}
                        {leg.toCurrency}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        copyToClipboard(
                          `Pionex ${leg.action} ${leg.pair} @ ${leg.price} (Qty: ${leg.outputAmount})`,
                          leg.step
                        )
                      }
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-mono flex items-center gap-1 transition-colors"
                      title="Copy Leg Order Details"
                    >
                      {copiedStep === leg.step ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-mono">
            ID: <span className="text-slate-400">{opportunity.id}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono transition-colors"
            >
              Close
            </button>
            <a
              href="https://www.pionex.com/en/trade"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-mono flex items-center gap-1.5 transition-colors border border-slate-700"
            >
              <span>Pionex Web Trade</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
