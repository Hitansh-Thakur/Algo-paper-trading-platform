import React, { useState, useEffect, useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { OptionFinancialChart } from '../Charts/OptionFinancialChart';
import { OptionPayoffChart } from './OptionPayoffChart';
import { api } from '../../services/api';
import { CandleData, OrderSide, calculateOrderCharges } from '../../types/trading';
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Clock,
  Shield,
  Layers,
  Zap,
  Info,
  CheckCircle2,
  AlertTriangle,
  Target,
  ShieldAlert,
  Edit3,
  Receipt,
} from 'lucide-react';

export const OptionDetailPage: React.FC = () => {
  const {
    selectedOption,
    clearSelectedOption,
    optionChain,
    portfolio,
    indices,
    executeOrder,
    closePosition,
    updatePositionSlTp,
  } = useTrading();

  if (!selectedOption) {
    return (
      <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-2xl">
        <p className="text-slate-400 mb-4">No option selected.</p>
        <button
          onClick={clearSelectedOption}
          className="px-4 py-2 bg-blue-600 rounded-xl text-white text-xs font-semibold"
        >
          Return to Option Chain
        </button>
      </div>
    );
  }

  const { symbol, strike, optionType, expiry } = selectedOption;

  // Retrieve contract from chain or default
  const strikeRow = optionChain?.strikes.find((s) => s.strikePrice === strike);
  const contract =
    optionType === 'CE' ? strikeRow?.CE || selectedOption.contract : strikeRow?.PE || selectedOption.contract;

  const spot = optionChain?.spot_price || 23750;
  const ltp = contract?.lastPrice || 150.0;
  const iv = contract?.impliedVolatility || 14.5;
  const oi = contract?.openInterest || 50000;
  const oiChange = contract?.changeinOpenInterest || 0;
  const volume = contract?.totalTradedVolume || 200000;
  const buyPrice = contract?.buyPrice || ltp - 0.25;
  const sellPrice = contract?.sellPrice || ltp + 0.25;

  const lotSize = indices.find((i) => i.symbol === symbol)?.lot_size || 25;

  // Moneyness
  const isCe = optionType === 'CE';
  const isItm = isCe ? strike < spot : strike > spot;
  const isAtm = strikeRow?.is_atm || Math.abs(strike - spot) <= 25;
  const moneyness = isAtm ? 'ATM' : isItm ? 'ITM' : 'OTM';

  // Intrinsic & Time Value
  const intrinsicValue = Math.max(0, isCe ? spot - strike : strike - spot);
  const timeValue = Math.max(0, ltp - intrinsicValue);

  // Greek approximations
  const d1 = (spot - strike) / (spot * 0.02 || 1);
  const delta = isCe
    ? isAtm ? 0.5 : isItm ? Math.min(0.95, 0.5 + d1 * 0.2) : Math.max(0.05, 0.5 + d1 * 0.2)
    : isAtm ? -0.5 : isItm ? Math.max(-0.95, -0.5 + d1 * 0.2) : Math.min(-0.05, -0.5 + d1 * 0.2);
  const theta = -Math.round((ltp * 0.08 + 2.5) * 10) / 10;
  const gamma = Math.round((0.0025 / (1 + Math.abs(spot - strike) * 0.02)) * 10000) / 10000;

  // Candle data state for React Financial Charts
  const [candles, setCandles] = useState<CandleData[]>([]);
  const [timeframe, setTimeframe] = useState<'1m' | '5m' | '15m'>('5m');
  const [chartView, setChartView] = useState<'candlestick' | 'payoff'>('candlestick');

  // Order panel state
  const [orderSide, setOrderSide] = useState<OrderSide>('BUY');
  const [lots, setLots] = useState<number>(1);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [limitPrice, setLimitPrice] = useState<number>(ltp);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Stop Loss & Target state for new orders
  const [useStopLoss, setUseStopLoss] = useState<boolean>(false);
  const [stopLossPrice, setStopLossPrice] = useState<number>(() => {
    return Math.max(0.5, orderSide === 'BUY' ? Math.round((ltp - 20) * 10) / 10 : Math.round((ltp + 20) * 10) / 10);
  });
  const [useTarget, setUseTarget] = useState<boolean>(false);
  const [targetPrice, setTargetPrice] = useState<number>(() => {
    return Math.max(0.5, orderSide === 'BUY' ? Math.round((ltp + 30) * 10) / 10 : Math.round((ltp - 30) * 10) / 10);
  });

  // State for editing active position's SL/Target
  const [isEditingPositionSlTp, setIsEditingPositionSlTp] = useState(false);
  const [activeSlInput, setActiveSlInput] = useState<string>('');
  const [activeTpInput, setActiveTpInput] = useState<string>('');
  const [isUpdatingSlTp, setIsUpdatingSlTp] = useState(false);

  // Handle switching order side to adjust default SL / Target
  const handleSideChange = (newSide: OrderSide) => {
    setOrderSide(newSide);
    const base = orderType === 'MARKET' ? ltp : limitPrice;
    if (newSide === 'BUY') {
      setStopLossPrice(Math.max(0.5, Math.round((base - 20) * 10) / 10));
      setTargetPrice(Math.round((base + 30) * 10) / 10);
    } else {
      setStopLossPrice(Math.round((base + 20) * 10) / 10);
      setTargetPrice(Math.max(0.5, Math.round((base - 30) * 10) / 10));
    }
  };

  // Fetch real candle history on contract/timeframe change
  useEffect(() => {
    let isCancelled = false;
    const loadCandles = async () => {
      try {
        const history = await api.fetchOptionCandles(strike, optionType, undefined, expiry, timeframe);
        if (!isCancelled && history && history.length > 0) {
          setCandles(history);
        }
      } catch (err) {
        console.error('Failed to load real candles:', err);
      }
    };
    loadCandles();
    return () => {
      isCancelled = true;
    };
  }, [symbol, strike, optionType, expiry, timeframe]);

  // Update last candle as LTP ticks
  useEffect(() => {
    if (candles.length === 0) return;
    setCandles((prev) => {
      if (prev.length === 0) return prev;
      const last = { ...prev[prev.length - 1] };
      last.close = ltp;
      last.high = Math.max(last.high, ltp);
      last.low = Math.min(last.low, ltp);
      return [...prev.slice(0, -1), last];
    });
  }, [ltp]);

  // Check if user has an active position in this contract
  const activePosition = useMemo(() => {
    return portfolio?.positions.find(
      (p) =>
        p.symbol === symbol &&
        p.strike === strike &&
        p.option_type === optionType &&
        p.expiry === expiry
    );
  }, [portfolio?.positions, symbol, strike, optionType, expiry]);

  // Sync active position SL & TP input values
  useEffect(() => {
    if (activePosition) {
      setActiveSlInput(activePosition.stop_loss ? String(activePosition.stop_loss) : '');
      setActiveTpInput(activePosition.target ? String(activePosition.target) : '');
    } else {
      setIsEditingPositionSlTp(false);
    }
  }, [activePosition?.id, activePosition?.stop_loss, activePosition?.target]);

  const quantity = lots * lotSize;
  const executionPrice = orderType === 'MARKET' ? ltp : limitPrice;
  const totalValue = quantity * executionPrice;
  const brokerage = portfolio?.brokerage_per_order ?? 20;

  // Calculate statutory order charges based on premium value
  const charges = calculateOrderCharges(orderSide, executionPrice, quantity, brokerage);
  const requiredMargin = orderSide === 'BUY' ? totalValue + charges.total : lots * 100000; // ₹1,00,000 margin per lot for selling
  const availableMargin = portfolio?.available_margin ?? 1000000;
  const hasSufficientMargin = availableMargin >= requiredMargin;

  // Risk and Reward calculations for Fast Order panel
  const riskPerUnit = useStopLoss ? Math.abs(executionPrice - stopLossPrice) : executionPrice;
  const rewardPerUnit = useTarget ? Math.abs(targetPrice - executionPrice) : 0;
  const totalRisk = riskPerUnit * quantity;
  const totalReward = rewardPerUnit * quantity;
  const rrRatio = totalRisk > 0 && totalReward > 0 ? (totalReward / totalRisk).toFixed(1) : null;

  const handlePlaceOrder = async () => {
    if (!hasSufficientMargin) return;
    setIsSubmitting(true);
    try {
      await executeOrder({
        symbol,
        expiry,
        strike,
        option_type: optionType,
        side: orderSide,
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

  const handleSaveActivePositionSlTp = async () => {
    if (!activePosition) return;
    setIsUpdatingSlTp(true);
    try {
      const slNum = activeSlInput.trim() ? parseFloat(activeSlInput) : undefined;
      const tpNum = activeTpInput.trim() ? parseFloat(activeTpInput) : undefined;
      await updatePositionSlTp(activePosition.id, slNum, tpNum);
      setIsEditingPositionSlTp(false);
    } finally {
      setIsUpdatingSlTp(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb & Contract Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={clearSelectedOption}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5 text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back to Option Chain</span>
          </button>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold font-mono text-white">
                {symbol} {strike} {optionType}
              </h1>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                {expiry}
              </span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                  moneyness === 'ATM'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : moneyness === 'ITM'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {moneyness}
              </span>
            </div>
            <div className="text-xs text-slate-400 font-mono mt-0.5 flex items-center gap-3">
              <span>Spot: ₹{spot.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              <span>•</span>
              <span>Lot Size: {lotSize}</span>
            </div>
          </div>
        </div>

        {/* Live LTP & Change */}
        <div className="flex items-center gap-4 bg-slate-950/80 px-4 py-2 rounded-xl border border-slate-800">
          <div className="flex flex-col text-right">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Live LTP</span>
            <span
              className={`text-2xl font-bold font-mono flex items-center gap-1 ${
                isCe ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              ₹{ltp.toFixed(2)}
            </span>
          </div>
          <div className="h-8 w-px bg-slate-800"></div>
          <div className="flex flex-col text-right">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Spread</span>
            <span className="text-xs font-mono text-slate-300">
              {buyPrice.toFixed(2)} / {sellPrice.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Main Grid: Left Chart + Right Order Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Left Column: Candlestick Chart (React Financial Charts) & Analytics (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          
          {/* Chart Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
            {/* Chart Toolbar & Switcher */}
            <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-slate-800/80 flex-wrap">
              {/* Switch between Financial Candlestick Chart and Max Loss/Profit Payoff Simulator */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setChartView('candlestick')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    chartView === 'candlestick'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  📊 Candlestick (RFC)
                </button>
                <button
                  type="button"
                  onClick={() => setChartView('payoff')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    chartView === 'payoff'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  📈 Max Loss &amp; Profit Payoff (Switch Days)
                </button>
              </div>

              {/* Timeframe selector when in Candlestick view */}
              {chartView === 'candlestick' ? (
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                  {(['1m', '5m', '15m'] as const).map((tf) => (
                    <button
                      key={tf}
                      onClick={() => setTimeframe(tf)}
                      className={`px-2.5 py-1 rounded text-xs font-mono font-medium transition-colors ${
                        timeframe === tf
                          ? 'bg-blue-600 text-white font-bold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] font-mono text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-2.5 py-1 rounded-lg">
                  Theta Decay &amp; Expiry Simulator
                </div>
              )}
            </div>

            {/* View 1: React Financial Charts Candlestick */}
            {chartView === 'candlestick' ? (
              <>
                <OptionFinancialChart
                  data={candles}
                  symbol={symbol}
                  strike={strike}
                  optionType={optionType}
                  expiry={expiry}
                  height={440}
                />
                <div className="mt-2 text-right text-[10px] text-slate-500 font-mono">
                  Hover over chart to view OHLC values, Volume, and Crosshairs. Drag to pan.
                </div>
              </>
            ) : (
              /* View 2: Max Loss & Profit Payoff Simulator with Switchable Days */
              <OptionPayoffChart
                symbol={symbol}
                strike={strike}
                optionType={optionType}
                expiry={expiry}
                currentSpot={spot}
                currentLtp={ltp}
                iv={iv}
                side={orderSide}
                quantity={quantity}
                lotSize={lotSize}
                brokerage={portfolio?.brokerage_per_order ?? 20}
                tax={portfolio?.tax_per_order ?? 10}
              />
            )}
          </div>

          {/* Option Greeks & Value Breakdown */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1">
                Implied Volatility
              </span>
              <span className="text-base font-mono font-bold text-amber-400">
                {iv > 0 ? `${iv.toFixed(2)}%` : '14.2%'}
              </span>
            </div>

            <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1">
                Estimated Delta (Δ)
              </span>
              <span className="text-base font-mono font-bold text-slate-200">
                {delta.toFixed(2)}
              </span>
            </div>

            <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1">
                Theta Decay (Θ / day)
              </span>
              <span className="text-base font-mono font-bold text-rose-400">
                ₹{theta.toFixed(2)}
              </span>
            </div>

            <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1">
                Open Interest (OI)
              </span>
              <span className="text-base font-mono font-bold text-slate-200">
                {oi.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Intrinsic vs Time Value Bar */}
            <div className="col-span-2 sm:col-span-4 bg-slate-950/70 p-3 rounded-xl border border-slate-800">
              <div className="flex items-center justify-between text-xs font-mono text-slate-300 mb-2">
                <span>
                  Intrinsic Value: <b className="text-emerald-400">₹{intrinsicValue.toFixed(2)}</b>
                </span>
                <span>
                  Extrinsic / Time Value: <b className="text-sky-400">₹{timeValue.toFixed(2)}</b>
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
                <div
                  style={{ width: `${Math.min(100, (intrinsicValue / (ltp || 1)) * 100)}%` }}
                  className="bg-emerald-500 h-full transition-all"
                  title={`Intrinsic: ₹${intrinsicValue.toFixed(2)}`}
                ></div>
                <div
                  style={{ width: `${Math.min(100, (timeValue / (ltp || 1)) * 100)}%` }}
                  className="bg-sky-500 h-full transition-all"
                  title={`Time Value: ₹${timeValue.toFixed(2)}`}
                ></div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Order Execution Panel & Active Position Card (1 Col) */}
        <div className="space-y-4">
          
          {/* Order Placement Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h2 className="text-base font-bold text-white mb-3 flex items-center justify-between">
              <span>Fast Order Execution</span>
              <span className="text-xs font-mono text-slate-400">Paper Trading</span>
            </h2>

            {/* Buy / Sell Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-4">
              <button
                type="button"
                onClick={() => handleSideChange('BUY')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  orderSide === 'BUY'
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
                  orderSide === 'SELL'
                    ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                SELL (Short / Write)
              </button>
            </div>

            {/* Lots & Quantity */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-slate-300 font-medium mb-1.5">
                <span>Lots (1 lot = {lotSize} Qty)</span>
                <span className="font-mono text-slate-400">{quantity} Total Qty</span>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={lots}
                  onChange={(e) => setLots(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Quick Lots Buttons */}
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 4, 10].map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLots(l)}
                    className={`py-1 text-xs font-mono rounded-lg border transition-colors ${
                      lots === l
                        ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {l}x ({l * lotSize})
                  </button>
                ))}
              </div>
            </div>

            {/* Order Type: Market / Limit */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-slate-300 font-medium mb-1.5">
                <span>Order Type</span>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setOrderType('MARKET')}
                  className={`py-1.5 rounded-lg text-xs font-mono transition-colors border ${
                    orderType === 'MARKET'
                      ? 'bg-slate-800 border-slate-600 text-white font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Market (LTP ₹{ltp.toFixed(2)})
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType('LIMIT')}
                  className={`py-1.5 rounded-lg text-xs font-mono transition-colors border ${
                    orderType === 'LIMIT'
                      ? 'bg-slate-800 border-slate-600 text-white font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Limit Price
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

            {/* 🛑 STOP LOSS & 🎯 TARGET RISK MANAGEMENT */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-3 mb-4">
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                Risk Management (SL &amp; Target)
              </span>

              {/* Stop Loss Toggle & Controls */}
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
                      Risk: ~₹{totalRisk.toFixed(0)}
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
                        const calcVal = orderSide === 'BUY' ? Math.max(0.5, executionPrice - pts) : executionPrice + pts;
                        return (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => setStopLossPrice(Math.round(calcVal * 10) / 10)}
                            className="px-2 py-1 text-[10px] font-mono rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                          >
                            {orderSide === 'BUY' ? '-' : '+'}{pts}pt
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Target Toggle & Controls */}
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
                      Target Profit: ~₹{totalReward.toFixed(0)}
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
                        const calcVal = orderSide === 'BUY' ? executionPrice + pts : Math.max(0.5, executionPrice - pts);
                        return (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => setTargetPrice(Math.round(calcVal * 10) / 10)}
                            className="px-2 py-1 text-[10px] font-mono rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                          >
                            {orderSide === 'BUY' ? '+' : '-'}{pts}pt
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* R:R Ratio Preview */}
              {rrRatio && (
                <div className="text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/60 flex items-center justify-between">
                  <span>Risk : Reward Ratio:</span>
                  <span className="font-bold text-amber-400">1 : {rrRatio}</span>
                </div>
              )}
            </div>

            {/* Capital / Margin Requirement summary */}
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs font-mono mb-4">
              <div className="flex justify-between text-slate-400">
                <span>Premium Value ({quantity} Qty × ₹{executionPrice.toFixed(2)}):</span>
                <span className="text-slate-200">
                  ₹{totalValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{orderSide === 'BUY' ? 'Total Cash (Premium + Charges):' : 'Required Margin:'}</span>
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

              {/* Statutory Individual Order Charges */}
              <div className="pt-2 border-t border-slate-800/70 space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-300 font-semibold">
                  <span className="flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-amber-400" />
                    Statutory Charges for this Order:
                  </span>
                  <span className="text-amber-400 font-bold">₹{charges.total.toFixed(2)}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-400 pl-1">
                  <div className="flex justify-between">
                    <span>Brokerage:</span>
                    <span className="text-slate-200">₹{charges.brokerage.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Exchange Txn (0.0355%):</span>
                    <span className="text-slate-200">₹{charges.exchange_txn.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>STT ({orderSide === 'SELL' ? '0.15%' : '0%'}):</span>
                    <span className={charges.stt > 0 ? 'text-amber-300' : 'text-slate-400'}>₹{charges.stt.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Stamp Duty ({orderSide === 'BUY' ? '0.003%' : '0%'}):</span>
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
              <div className="p-2 mb-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-[11px] text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                Insufficient virtual margin. Please reduce quantity or reset capital.
              </div>
            )}

            {/* Execute Order Button */}
            <button
              type="button"
              disabled={!hasSufficientMargin || isSubmitting}
              onClick={handlePlaceOrder}
              className={`w-full py-3 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-lg ${
                orderSide === 'BUY'
                  ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
                  : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              {isSubmitting
                ? 'Submitting...'
                : `${orderSide} ${quantity} Qty @ ${orderType === 'MARKET' ? 'MARKET' : `₹${limitPrice}`}`}
            </button>
          </div>

          {/* Active Position in this Option Card */}
          {activePosition ? (
            <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 shadow-xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Your Active Position
                </span>
                <span
                  className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                    activePosition.side === 'BUY'
                      ? 'bg-blue-500/20 text-blue-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {activePosition.side} {activePosition.quantity} Qty
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono mb-3">
                <div className="bg-slate-950 p-2 rounded-lg">
                  <span className="text-[10px] text-slate-400 block">Avg Price</span>
                  <span className="text-slate-200">₹{activePosition.avg_price.toFixed(2)}</span>
                </div>
                <div className="bg-slate-950 p-2 rounded-lg">
                  <span className="text-[10px] text-slate-400 block">Current LTP</span>
                  <span className="text-slate-200">₹{activePosition.current_ltp.toFixed(2)}</span>
                </div>
              </div>

              {/* Stop Loss & Target Display / Editor */}
              <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 space-y-2 mb-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Position SL &amp; Target
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingPositionSlTp(!isEditingPositionSlTp)}
                    className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1 font-mono font-semibold"
                  >
                    <Edit3 className="w-3 h-3" />
                    {isEditingPositionSlTp ? 'Cancel' : 'Edit SL / Target'}
                  </button>
                </div>

                {!isEditingPositionSlTp ? (
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="bg-slate-900/80 p-1.5 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-rose-400 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" /> Stop Loss:
                      </span>
                      <span className="text-slate-200 font-bold">
                        {activePosition.stop_loss ? `₹${activePosition.stop_loss.toFixed(2)}` : 'None'}
                      </span>
                    </div>
                    <div className="bg-slate-900/80 p-1.5 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                        <Target className="w-3 h-3" /> Target:
                      </span>
                      <span className="text-slate-200 font-bold">
                        {activePosition.target ? `₹${activePosition.target.toFixed(2)}` : 'None'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1 font-mono">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-rose-400 block mb-0.5">Stop Loss (₹)</label>
                        <input
                          type="number"
                          step="0.5"
                          placeholder="None"
                          value={activeSlInput}
                          onChange={(e) => setActiveSlInput(e.target.value)}
                          className="w-full bg-slate-900 border border-rose-500/40 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-rose-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-emerald-400 block mb-0.5">Target (₹)</label>
                        <input
                          type="number"
                          step="0.5"
                          placeholder="None"
                          value={activeTpInput}
                          onChange={(e) => setActiveTpInput(e.target.value)}
                          className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isUpdatingSlTp}
                      onClick={handleSaveActivePositionSlTp}
                      className="w-full py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {isUpdatingSlTp ? 'Saving...' : 'Update SL & Target'}
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between font-mono mb-3">
                <span className="text-xs text-slate-400">Unrealized P&L:</span>
                <span
                  className={`text-sm font-bold flex items-center gap-1 ${
                    activePosition.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {activePosition.unrealized_pnl >= 0 ? '+' : ''}₹{activePosition.unrealized_pnl.toFixed(2)}
                  <span className="text-[11px] font-normal">
                    ({activePosition.unrealized_pnl >= 0 ? '+' : ''}{activePosition.pnl_pct.toFixed(2)}%)
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => closePosition(activePosition.id)}
                className="w-full py-2 bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-300 rounded-xl text-xs font-bold transition-colors"
              >
                Square Off / Exit Position
              </button>
            </div>
          ) : (
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 text-center text-xs text-slate-400 font-mono">
              No open position in this contract currently.
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

