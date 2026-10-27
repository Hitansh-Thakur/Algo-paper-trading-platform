import React, { useState, useEffect } from 'react';
import { useTrading } from '../context/TradingContext';
import { X, TrendingUp, TrendingDown, AlertTriangle, ShieldCheck, Target, ShieldAlert, Receipt } from 'lucide-react';
import { OrderSide, calculateOrderCharges } from '../types/trading';

export const OrderModal: React.FC = () => {
  const { orderModal, closeOrderModal, executeOrder, portfolio } = useTrading();

  if (!orderModal.isOpen) return null;

  const { symbol, strike, optionType, expiry, ltp, lotSize } = orderModal;
  const [side, setSide] = useState<OrderSide>(orderModal.side);
  const [lots, setLots] = useState(1);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [limitPrice, setLimitPrice] = useState(ltp);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Stop Loss & Target state
  const [useStopLoss, setUseStopLoss] = useState(Boolean(orderModal.stopLoss));
  const [stopLossPrice, setStopLossPrice] = useState<number>(() => {
    if (orderModal.stopLoss) return orderModal.stopLoss;
    return Math.max(0.5, side === 'BUY' ? Math.round((ltp - 20) * 10) / 10 : Math.round((ltp + 20) * 10) / 10);
  });

  const [useTarget, setUseTarget] = useState(Boolean(orderModal.target));
  const [targetPrice, setTargetPrice] = useState<number>(() => {
    if (orderModal.target) return orderModal.target;
    return Math.max(0.5, side === 'BUY' ? Math.round((ltp + 30) * 10) / 10 : Math.round((ltp - 30) * 10) / 10);
  });

  useEffect(() => {
    setSide(orderModal.side);
    setLimitPrice(orderModal.ltp);
    setLots(1);
    setUseStopLoss(Boolean(orderModal.stopLoss));
    setStopLossPrice(orderModal.stopLoss || (orderModal.side === 'BUY' ? Math.max(0.5, Math.round((orderModal.ltp - 20) * 10) / 10) : Math.round((orderModal.ltp + 20) * 10) / 10));
    setUseTarget(Boolean(orderModal.target));
    setTargetPrice(orderModal.target || (orderModal.side === 'BUY' ? Math.round((orderModal.ltp + 30) * 10) / 10 : Math.max(0.5, Math.round((orderModal.ltp - 30) * 10) / 10)));
  }, [orderModal]);

  // Adjust default SL/Target when side switches
  const handleSideChange = (newSide: OrderSide) => {
    setSide(newSide);
    const base = executionPrice;
    if (newSide === 'BUY') {
      setStopLossPrice(Math.max(0.5, Math.round((base - 20) * 10) / 10));
      setTargetPrice(Math.round((base + 30) * 10) / 10);
    } else {
      setStopLossPrice(Math.round((base + 20) * 10) / 10);
      setTargetPrice(Math.max(0.5, Math.round((base - 30) * 10) / 10));
    }
  };

  const quantity = lots * (lotSize || 25);
  const executionPrice = orderType === 'MARKET' ? ltp : limitPrice;
  const orderValue = quantity * executionPrice;
  const brokerage = portfolio?.brokerage_per_order ?? 20;

  // Calculate statutory individual order charges based on premium value
  const charges = calculateOrderCharges(side, executionPrice, quantity, brokerage);
  const orderCharges = charges.total;

  const requiredMargin = side === 'BUY' ? orderValue + orderCharges : lots * 100000;
  const availableMargin = portfolio?.available_margin ?? 1000000;
  const hasSufficientMargin = availableMargin >= requiredMargin;

  // Risk & Reward calculation
  const riskPerUnit = useStopLoss ? Math.abs(executionPrice - stopLossPrice) : executionPrice;
  const rewardPerUnit = useTarget ? Math.abs(targetPrice - executionPrice) : 0;
  const totalRisk = riskPerUnit * quantity;
  const totalReward = rewardPerUnit * quantity;
  const rrRatio = totalRisk > 0 && totalReward > 0 ? (totalReward / totalRisk).toFixed(1) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasSufficientMargin) return;

    setIsSubmitting(true);
    try {
      await executeOrder({
        symbol,
        expiry,
        strike,
        option_type: optionType,
        side,
        quantity,
        lot_size: lotSize,
        order_price: executionPrice,
        stop_loss: useStopLoss ? stopLossPrice : undefined,
        target: useTarget ? targetPrice : undefined,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150 relative my-6">
        {/* Close Button */}
        <button
          onClick={closeOrderModal}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Contract Title */}
        <div className="mb-4">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-white font-mono">
              {symbol} {strike} {optionType}
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {expiry}
            </span>
          </div>
          <div className="text-xs text-slate-400 font-mono mt-0.5 flex items-center gap-2">
            <span>Market LTP:</span>
            <span className="text-slate-100 font-bold">₹{ltp.toFixed(2)}</span>
            <span>•</span>
            <span>Lot Size: {lotSize}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Side Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => handleSideChange('BUY')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                side === 'BUY'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              BUY (Long)
            </button>
            <button
              type="button"
              onClick={() => handleSideChange('SELL')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                side === 'SELL'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              SELL (Short)
            </button>
          </div>

          {/* Lots & Quantity */}
          <div>
            <div className="flex justify-between text-xs text-slate-300 font-medium mb-1">
              <span>Lots (Multiplier: {lotSize})</span>
              <span className="font-mono text-slate-400">{quantity} Total Quantity</span>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-2">
              {[1, 2, 4, 10].map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLots(l)}
                  className={`py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                    lots === l
                      ? 'bg-blue-500/20 border-blue-500 text-blue-300 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {l}x ({l * lotSize})
                </button>
              ))}
            </div>
          </div>

          {/* Order Type */}
          <div>
            <div className="flex justify-between text-xs text-slate-300 font-medium mb-1">
              <span>Execution Type</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOrderType('MARKET')}
                className={`py-2 rounded-lg text-xs font-mono border transition-colors ${
                  orderType === 'MARKET'
                    ? 'bg-slate-800 border-slate-600 text-white font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Market (₹{ltp.toFixed(2)})
              </button>
              <button
                type="button"
                onClick={() => setOrderType('LIMIT')}
                className={`py-2 rounded-lg text-xs font-mono border transition-colors ${
                  orderType === 'LIMIT'
                    ? 'bg-slate-800 border-slate-600 text-white font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Limit Order
              </button>
            </div>

            {orderType === 'LIMIT' && (
              <div className="relative mt-2">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  ₹
                </span>
                <input
                  type="number"
                  step="0.05"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-7 pr-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            )}
          </div>

          {/* 🛑 STOP LOSS & 🎯 TARGET FEATURE */}
          <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 space-y-3">
            <span className="text-xs font-bold text-slate-200 uppercase tracking-wider block">
              Risk Management (SL &amp; Target)
            </span>

            {/* Stop Loss Row */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useStopLoss}
                    onChange={(e) => setUseStopLoss(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-rose-500 focus:ring-0"
                  />
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                  <span className="font-semibold text-rose-300">Stop Loss</span>
                </label>
                {useStopLoss && (
                  <span className="text-[11px] font-mono text-rose-400">
                    Max Loss: ~₹{totalRisk.toFixed(0)}
                  </span>
                )}
              </div>

              {useStopLoss && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      value={stopLossPrice}
                      onChange={(e) => setStopLossPrice(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-rose-500/40 rounded-lg pl-6 pr-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {[10, 20, 30].map((pts) => {
                      const calcVal = side === 'BUY' ? Math.max(0.5, executionPrice - pts) : executionPrice + pts;
                      return (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => setStopLossPrice(Math.round(calcVal * 10) / 10)}
                          className="px-2 py-1 text-[10px] font-mono rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                        >
                          {side === 'BUY' ? '-' : '+'}{pts}pt
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Target Row */}
            <div className="space-y-1.5 pt-2 border-t border-slate-800/60">
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useTarget}
                    onChange={(e) => setUseTarget(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-emerald-500 focus:ring-0"
                  />
                  <Target className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="font-semibold text-emerald-300">Target (Take Profit)</span>
                </label>
                {useTarget && (
                  <span className="text-[11px] font-mono text-emerald-400">
                    Est. Profit: ~₹{totalReward.toFixed(0)}
                  </span>
                )}
              </div>

              {useTarget && (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg pl-6 pr-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {[15, 30, 50].map((pts) => {
                      const calcVal = side === 'BUY' ? executionPrice + pts : Math.max(0.5, executionPrice - pts);
                      return (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => setTargetPrice(Math.round(calcVal * 10) / 10)}
                          className="px-2 py-1 text-[10px] font-mono rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                        >
                          {side === 'BUY' ? '+' : '-'}{pts}pt
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* R:R Preview if both set */}
            {useStopLoss && useTarget && rrRatio && (
              <div className="text-[11px] font-mono text-slate-300 bg-slate-900 px-2 py-1 rounded flex justify-between">
                <span>Risk:Reward Ratio:</span>
                <span className="font-bold text-sky-400">1 : {rrRatio}</span>
              </div>
            )}
          </div>

          {/* Capital requirement & Statutory Charges Breakdown */}
          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs font-mono">
            <div className="flex justify-between text-slate-400">
              <span>Premium Value ({quantity} Qty × ₹{executionPrice.toFixed(2)}):</span>
              <span className="text-slate-200">
                ₹{orderValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex justify-between text-slate-400">
              <span>{side === 'BUY' ? 'Total Cash Required (Premium + Charges):' : 'Margin Required:'}</span>
              <span className={`font-bold ${hasSufficientMargin ? 'text-slate-100' : 'text-rose-400'}`}>
                ₹{requiredMargin.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex justify-between text-slate-400">
              <span>Available Margin:</span>
              <span className="text-slate-200">
                ₹{availableMargin.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            {/* Statutory Charges Breakdown for this Order */}
            <div className="pt-2 border-t border-slate-800/70 space-y-1 text-[11px] text-slate-400">
              <div className="flex justify-between text-slate-300 font-semibold text-xs">
                <span className="flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5 text-amber-400" />
                  Statutory Charges for this Order:
                </span>
                <span className="text-amber-400 font-bold">₹{charges.total.toFixed(2)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] text-slate-400 pl-1">
                <div className="flex justify-between">
                  <span>Brokerage:</span>
                  <span className="text-slate-200">₹{charges.brokerage.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Exchange Txn (0.0355%):</span>
                  <span className="text-slate-200">₹{charges.exchange_txn.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>STT ({side === 'SELL' ? '0.15%' : '0%'}):</span>
                  <span className={charges.stt > 0 ? 'text-amber-300' : 'text-slate-400'}>₹{charges.stt.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Stamp Duty ({side === 'BUY' ? '0.003%' : '0%'}):</span>
                  <span className={charges.stamp_duty > 0 ? 'text-amber-300' : 'text-slate-400'}>₹{charges.stamp_duty.toFixed(2)}</span>
                </div>
                <div className="flex justify-between col-span-2">
                  <span>GST (18% on Brokerage+Txn+SEBI):</span>
                  <span className="text-slate-200">₹{charges.gst.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {!hasSufficientMargin && (
            <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              Insufficient paper capital. Available: ₹{availableMargin.toLocaleString('en-IN')}.
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!hasSufficientMargin || isSubmitting}
            className={`w-full py-3 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-lg ${
              side === 'BUY'
                ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
                : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {isSubmitting
              ? 'Executing Order...'
              : `Confirm ${side} ${quantity} Qty @ ${orderType === 'MARKET' ? 'Market' : `₹${limitPrice}`}`}
          </button>
        </form>
      </div>
    </div>
  );
};
