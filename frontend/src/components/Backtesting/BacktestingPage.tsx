import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../services/api';
import { BacktestStrategy, BacktestResults, CacheStatus, BacktestTrade } from '../../types/backtest';
import {
  BarChart3,
  Play,
  RotateCcw,
  Download,
  Calendar,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Zap,
  Info,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  Search,
  Filter,
  Layers,
  ChevronRight,
  Clock,
  Target,
  ShieldAlert,
} from 'lucide-react';

export const BacktestingPage: React.FC = () => {
  const [strategies, setStrategies] = useState<BacktestStrategy[]>([]);
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>('NIFTY_917_MOMENTUM_CALL');
  const [cacheStatus, setCacheStatus] = useState<CacheStatus | null>(null);

  // Form params: strictly restricted to downloaded 2024 range
  const [initialCapital, setInitialCapital] = useState<number>(200000);
  const [brokerage, setBrokerage] = useState<number>(20);
  const [periodPreset, setPeriodPreset] = useState<'ALL' | 'H1' | 'H2' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'CUSTOM'>('ALL');
  const [startDate, setStartDate] = useState<string>('2024-01-01');
  const [endDate, setEndDate] = useState<string>('2024-12-31');

  // Strategy specific custom params
  const [stopLossPct, setStopLossPct] = useState<number>(30);
  const [targetPct, setTargetPct] = useState<number>(60);
  const [otmOffset, setOtmOffset] = useState<number>(200);
  const [fastEma, setFastEma] = useState<number>(9);
  const [slowEma, setSlowEma] = useState<number>(21);

  // 9:17 AM Momentum Call Strategy params (V2)
  const [targetProfitInr, setTargetProfitInr] = useState<number>(1500);
  const [stopLossInr, setStopLossInr] = useState<number>(1000);
  const [lots, setLots] = useState<number>(1);
  const [strikeSelection, setStrikeSelection] = useState<'ATM' | 'ITM'>('ATM');
  const [candleStrengthPct, setCandleStrengthPct] = useState<number>(75);
  const [maxEntryTime, setMaxEntryTime] = useState<string>('09:25');
  const [slippagePts, setSlippagePts] = useState<number>(0.0);
  const [isExecutingLive, setIsExecutingLive] = useState<boolean>(false);
  const [liveSuccessMsg, setLiveSuccessMsg] = useState<string | null>(null);

  // Execution state
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isFetchingData, setIsFetchingData] = useState<boolean>(false);
  const [results, setResults] = useState<BacktestResults | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Trades table filter & search
  const [tradeFilter, setTradeFilter] = useState<'ALL' | 'WIN' | 'LOSS'>('ALL');
  const [tradeSearch, setTradeSearch] = useState<string>('');

  // Load strategies and cache status on mount
  useEffect(() => {
    loadMetadata();
  }, []);

  const loadMetadata = async () => {
    try {
      const [strats, cache] = await Promise.all([
        api.getBacktestStrategies(),
        api.getBacktestDataStatus(),
      ]);
      setStrategies(strats);
      setCacheStatus(cache);

      if (strats.length > 0) {
        const mom = strats.find((s) => s.id === 'NIFTY_917_MOMENTUM_CALL' || s.id === 'NIFTY_916_MOMENTUM_CALL');
        if (mom) {
          setSelectedStrategyId(mom.id);
          setInitialCapital(200000);
        }
      }

      setStartDate('2024-01-01');
      setEndDate('2024-12-31');
    } catch (err: any) {
      console.error('Error loading backtest metadata:', err);
    }
  };

  const selectedStrategy = useMemo(() => {
    return strategies.find((s) => s.id === selectedStrategyId) || strategies[0];
  }, [strategies, selectedStrategyId]);

  // Adjust date range based on period preset within 2024
  useEffect(() => {
    if (periodPreset === 'CUSTOM') return;

    if (periodPreset === 'ALL') {
      setStartDate('2024-01-01');
      setEndDate('2024-12-31');
    } else if (periodPreset === 'H1') {
      setStartDate('2024-01-01');
      setEndDate('2024-06-28');
    } else if (periodPreset === 'H2') {
      setStartDate('2024-07-01');
      setEndDate('2024-12-31');
    } else if (periodPreset === 'Q1') {
      setStartDate('2024-01-01');
      setEndDate('2024-03-28');
    } else if (periodPreset === 'Q2') {
      setStartDate('2024-04-01');
      setEndDate('2024-06-28');
    } else if (periodPreset === 'Q3') {
      setStartDate('2024-07-01');
      setEndDate('2024-09-30');
    } else if (periodPreset === 'Q4') {
      setStartDate('2024-10-01');
      setEndDate('2024-12-31');
    }
  }, [periodPreset]);

  const handleReloadData = async () => {
    setIsFetchingData(true);
    setErrorMsg(null);
    try {
      await api.fetchBacktestData(1, true);
      await loadMetadata();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to reload 2024 dataset');
    } finally {
      setIsFetchingData(false);
    }
  };

  const handleExecuteLive916 = async () => {
    setIsExecutingLive(true);
    setLiveSuccessMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.execute917Strategy({
        lots: lots,
        target_profit_inr: targetProfitInr,
        stop_loss_inr: stopLossInr,
      });
      if (res.status === 'success') {
        setLiveSuccessMsg(res.message || 'Successfully placed 9:17 AM Momentum Call paper trade!');
      } else {
        setErrorMsg(res.message || 'Failed to place live paper trade order');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to execute live paper trade order');
    } finally {
      setIsExecutingLive(false);
    }
  };

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStrategy) return;

    if (startDate && (startDate < '2024-01-01' || startDate > '2024-12-31')) {
      setErrorMsg(`Start date '${startDate}' is outside the 2024 dataset. Only dates between 2024-01-01 and 2024-12-31 are permitted.`);
      return;
    }
    if (endDate && (endDate < '2024-01-01' || endDate > '2024-12-31')) {
      setErrorMsg(`End date '${endDate}' is outside the 2024 dataset. Only dates between 2024-01-01 and 2024-12-31 are permitted.`);
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      setErrorMsg('Start date must be earlier than or equal to end date.');
      return;
    }

    setIsRunning(true);
    setErrorMsg(null);

    const params: Record<string, any> = {
      initial_capital: initialCapital,
      brokerage: brokerage,
      lot_size: 25,
      lots: lots,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      stop_loss_pct: stopLossPct,
      target_decay_pct: targetPct,
      target_pct: targetPct,
      otm_offset: otmOffset,
      fast_ema: fastEma,
      slow_ema: slowEma,
      target_profit_inr: targetProfitInr,
      stop_loss_inr: stopLossInr,
      strike_selection: strikeSelection,
      candle_strength_pct: candleStrengthPct,
      entry_start_time: '09:17',
      max_entry_time: maxEntryTime,
      slippage_pts: slippagePts,
    };

    try {
      const res = await api.runBacktest(selectedStrategy.id, params);
      setResults(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Backtest failed to execute');
    } finally {
      setIsRunning(false);
    }
  };

  // Filtered trades
  const filteredTrades = useMemo(() => {
    if (!results?.trades) return [];
    return results.trades.filter((t) => {
      const matchesFilter =
        tradeFilter === 'ALL'
          ? true
          : tradeFilter === 'WIN'
          ? t.net_pnl > 0
          : t.net_pnl <= 0;
      const matchesSearch =
        tradeSearch.trim() === '' ||
        t.trade_id.toLowerCase().includes(tradeSearch.toLowerCase()) ||
        t.strategy.toLowerCase().includes(tradeSearch.toLowerCase()) ||
        String(t.strike).toLowerCase().includes(tradeSearch.toLowerCase()) ||
        t.exit_reason.toLowerCase().includes(tradeSearch.toLowerCase()) ||
        t.entry_date.includes(tradeSearch);
      return matchesFilter && matchesSearch;
    });
  }, [results?.trades, tradeFilter, tradeSearch]);

  // SVG Chart Dimensions & Scaling
  const chartSvg = useMemo(() => {
    if (!results?.equity_curve || results.equity_curve.length < 2) return null;

    const curve = results.equity_curve;
    const width = 1100;
    const height = 300;
    const padding = 50;

    const values = curve.map((c) => c.portfolio_value);
    const benchValues = curve.map((c) => c.benchmark_value);
    const allVals = [...values, ...benchValues];

    const minVal = Math.min(...allVals) * 0.96;
    const maxVal = Math.max(...allVals) * 1.04;
    const valRange = maxVal - minVal || 1;

    const getX = (idx: number) => padding + (idx / (curve.length - 1)) * (width - 2 * padding);
    const getY = (val: number) => height - padding - ((val - minVal) / valRange) * (height - 2 * padding);

    // Strategy Path
    const pathD = curve.reduce((acc, pt, i) => {
      const x = getX(i);
      const y = getY(pt.portfolio_value);
      return i === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
    }, '');

    // Benchmark Path
    const benchD = curve.reduce((acc, pt, i) => {
      const x = getX(i);
      const y = getY(pt.benchmark_value);
      return i === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
    }, '');

    // Area fill below strategy path
    const areaD = `${pathD} L ${getX(curve.length - 1)} ${height - padding} L ${getX(0)} ${height - padding} Z`;

    const isProfitable = (results.total_pnl || 0) >= 0;

    return {
      width,
      height,
      padding,
      pathD,
      benchD,
      areaD,
      minVal,
      maxVal,
      isProfitable,
      firstDate: curve[0].date,
      lastDate: curve[curve.length - 1].date,
    };
  }, [results?.equity_curve, results?.total_pnl]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Top Banner & Status Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-mono text-white flex items-center gap-2">
                NIFTY 50 Strategy Backtesting Engine
                <span className="text-xs font-mono font-normal px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  pnsea Multi-Year
                </span>
              </h1>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Simulate systematic option selling, directional buying, and indicator models with exact statutory charges
              </p>
            </div>
          </div>
        </div>

        {/* 100% Real 2024 Downloaded Dataset Badge */}
        <div className="flex items-center gap-3 bg-slate-950/80 px-4 py-2.5 rounded-xl border border-slate-800">
          <div className="text-right">
            <span className="text-[10px] uppercase font-semibold text-emerald-400 flex items-center gap-1 justify-end">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              100% Real 2024 Dataset
            </span>
            <div className="text-xs font-mono">
              <span className="text-slate-300 font-bold block">
                {cacheStatus?.total_records || 245} Daily Sessions (data/2024)
              </span>
              <span className="text-[10px] text-slate-500 block">
                2024-01-01 to 2024-12-31 • 1,402 Option Files
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleReloadData()}
              disabled={isFetchingData}
              title="Reload data directly from local data/2024 folder"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold font-mono transition-colors disabled:opacity-50 border border-slate-700"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isFetchingData ? 'animate-spin' : ''}`} />
              {isFetchingData ? 'Reloading...' : 'Reload 2024 Data'}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Grid: Left Controls (1 Col) + Right Analytics Dashboard (2 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column: Strategy Selector & Parameter Configuration */}
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2 border-b border-slate-800 pb-2">
              <Zap className="w-4 h-4 text-amber-400" />
              Strategy Configuration
            </h2>

            <form onSubmit={handleRunBacktest} className="space-y-4 font-mono text-xs">
              {/* Strategy Selector */}
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Select Strategy
                </label>
                <select
                  value={selectedStrategyId}
                  onChange={(e) => setSelectedStrategyId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                >
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.category}] {s.name}
                    </option>
                  ))}
                </select>
                {selectedStrategy && (
                  <p className="text-[11px] text-slate-400 mt-1.5 font-sans leading-relaxed bg-slate-950/60 p-2 rounded-lg border border-slate-800/60">
                    {selectedStrategy.description}
                  </p>
                )}
              </div>

              {/* Period Quick Presets (Strictly 2024 Range) */}
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1 flex items-center justify-between">
                  <span>Backtest Date Range (2024 Only)</span>
                  <span className="text-[10px] text-emerald-400 font-mono">100% Real Data</span>
                </label>
                <div className="grid grid-cols-4 gap-1 mb-2">
                  {[
                    { id: 'ALL', label: 'Full 2024' },
                    { id: 'H1', label: 'H1 (Jan-Jun)' },
                    { id: 'H2', label: 'H2 (Jul-Dec)' },
                    { id: 'Q1', label: 'Q1' },
                    { id: 'Q2', label: 'Q2' },
                    { id: 'Q3', label: 'Q3' },
                    { id: 'Q4', label: 'Q4' },
                    { id: 'CUSTOM', label: 'Custom' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPeriodPreset(p.id as any)}
                      className={`py-1 rounded-lg border text-[10px] font-semibold transition-colors ${
                        periodPreset === p.id
                          ? 'bg-purple-600/30 border-purple-500 text-purple-300 font-bold'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Start Date (2024)</span>
                    <input
                      type="date"
                      min="2024-01-01"
                      max="2024-12-31"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setPeriodPreset('CUSTOM');
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">End Date (2024)</span>
                    <input
                      type="date"
                      min="2024-01-01"
                      max="2024-12-31"
                      value={endDate}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setPeriodPreset('CUSTOM');
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                {startDate && endDate && startDate === endDate && (
                  <div className="mt-1.5 px-2 py-1 rounded bg-blue-950/40 border border-blue-500/30 text-[10px] text-blue-300 flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-blue-400" />
                    <span>Single-Day Session Evaluation: <strong>{startDate}</strong></span>
                  </div>
                )}
              </div>

              {/* Capital & Brokerage */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Initial Capital (₹)</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    placeholder="Any positive capital (e.g. 10000, 50000)"
                    value={initialCapital > 0 ? initialCapital : ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setInitialCapital(isNaN(v) ? 0 : v);
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-white font-bold focus:outline-none focus:border-purple-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Brokerage/Order (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={brokerage}
                    onChange={(e) => setBrokerage(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-white font-bold focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Dynamic Strategy Specific Parameters */}
              <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                <span className="text-[11px] font-semibold text-slate-300 block">
                  Strategy Parameters
                </span>

                {(selectedStrategyId === 'NIFTY_917_MOMENTUM_CALL' || selectedStrategyId === 'NIFTY_916_MOMENTUM_CALL') && (
                  <div className="space-y-3 bg-slate-950/70 p-3 rounded-xl border border-purple-500/30">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-emerald-400 block mb-0.5 font-bold">
                          Target Profit (₹)
                        </label>
                        <input
                          type="number"
                          step="100"
                          value={targetProfitInr}
                          onChange={(e) => setTargetProfitInr(parseFloat(e.target.value) || 0)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono font-bold focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-rose-400 block mb-0.5 font-bold">
                          Stop Loss (₹)
                        </label>
                        <input
                          type="number"
                          step="100"
                          value={stopLossInr}
                          onChange={(e) => setStopLossInr(parseFloat(e.target.value) || 0)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono font-bold focus:outline-none focus:border-rose-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          Position Lots
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={lots}
                          onChange={(e) => setLots(parseInt(e.target.value) || 1)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-purple-400 block mb-0.5">
                          Strike Selection
                        </label>
                        <select
                          value={strikeSelection}
                          onChange={(e) => setStrikeSelection(e.target.value as 'ATM' | 'ITM')}
                          className="w-full bg-slate-900 border border-purple-800/40 rounded-lg px-2 py-1 text-xs text-purple-300 font-mono focus:outline-none focus:border-purple-500"
                        >
                          <option value="ATM">ATM CE (At-The-Money)</option>
                          <option value="ITM">1-Strike ITM CE (In-The-Money)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          Candle Strength (%)
                        </label>
                        <input
                          type="number"
                          min="50"
                          max="100"
                          step="5"
                          value={candleStrengthPct}
                          onChange={(e) => setCandleStrengthPct(parseFloat(e.target.value) || 75)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          Max Entry Time
                        </label>
                        <select
                          value={maxEntryTime}
                          onChange={(e) => setMaxEntryTime(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono focus:outline-none"
                        >
                          <option value="09:20">09:20 AM</option>
                          <option value="09:25">09:25 AM (Default)</option>
                          <option value="09:28">09:28 AM</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          Slippage / Spread (pts)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.25"
                          value={slippagePts}
                          onChange={(e) => setSlippagePts(parseFloat(e.target.value) || 0)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-mono"
                        />
                      </div>
                      <div className="flex items-center text-[10px] text-slate-500 pt-3">
                        Applied to entry &amp; exit
                      </div>
                    </div>

                    {/* Rule summary pill */}
                    <div className="p-2 rounded-lg bg-purple-950/40 border border-purple-500/20 text-[10px] text-purple-200 space-y-0.5">
                      <div className="font-bold flex items-center gap-1 text-purple-300">
                        <Clock className="w-3 h-3 text-purple-400" />
                        V2 Rules: 2 Green Candles • ORH Breakout • 09:30 AM Cutoff
                      </div>
                      <div className="text-slate-300">
                        • Trigger: 09:15 &amp; 09:16 green, C2 close &gt; C1 close, C2 close in upper 25% of range
                      </div>
                      <div className="text-slate-300">
                        • Breakout: Completed spot candle closes above ORH between 09:17 and {maxEntryTime}
                      </div>
                      <div className="text-slate-300">
                        • Strict Cutoff: Closes at 09:30 AM (last executable bar: 09:29 close)
                      </div>
                      <div className="text-slate-300">
                        • SL / Target: ₹{stopLossInr.toLocaleString('en-IN')} SL / ₹{targetProfitInr.toLocaleString('en-IN')} Target (Conservative collision resolution)
                      </div>
                    </div>

                    {/* Live Paper Execution Trigger */}
                    <button
                      type="button"
                      onClick={handleExecuteLive916}
                      disabled={isExecutingLive}
                      className="w-full py-1.5 px-3 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Zap className="w-3.5 h-3.5 text-emerald-400" />
                      {isExecutingLive ? 'Placing Paper Trade...' : 'Execute Live in Paper Trading Account'}
                    </button>
                    {liveSuccessMsg && (
                      <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-[10px] text-emerald-300">
                        {liveSuccessMsg}
                      </div>
                    )}
                  </div>
                )}

                {selectedStrategyId === 'SHORT_STRADDLE_WEEKLY' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-rose-400 block mb-0.5">Leg SL (% Premium)</label>
                      <input
                        type="number"
                        value={stopLossPct}
                        onChange={(e) => setStopLossPct(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-emerald-400 block mb-0.5">Target Decay (%)</label>
                      <input
                        type="number"
                        value={targetPct}
                        onChange={(e) => setTargetPct(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                  </div>
                )}

                {selectedStrategyId === 'SHORT_STRANGLE_WEEKLY' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-amber-400 block mb-0.5">OTM Offset (pts)</label>
                      <input
                        type="number"
                        step="50"
                        value={otmOffset}
                        onChange={(e) => setOtmOffset(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-rose-400 block mb-0.5">Leg SL (%)</label>
                      <input
                        type="number"
                        value={stopLossPct}
                        onChange={(e) => setStopLossPct(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                  </div>
                )}

                {selectedStrategyId === 'TREND_OPTION_BUYING' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-emerald-400 block mb-0.5">Option Target (%)</label>
                      <input
                        type="number"
                        value={targetPct}
                        onChange={(e) => setTargetPct(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-rose-400 block mb-0.5">Option SL (%)</label>
                      <input
                        type="number"
                        value={stopLossPct}
                        onChange={(e) => setStopLossPct(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                  </div>
                )}

                {(selectedStrategyId === 'EMA_CROSSOVER' || selectedStrategyId === 'TREND_OPTION_BUYING') && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Fast EMA Period</label>
                      <input
                        type="number"
                        value={fastEma}
                        onChange={(e) => setFastEma(parseInt(e.target.value) || 9)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Slow EMA Period</label>
                      <input
                        type="number"
                        value={slowEma}
                        onChange={(e) => setSlowEma(parseInt(e.target.value) || 21)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Statutory Fee Notice */}
              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[10px] text-slate-400 space-y-1">
                <div className="flex items-center gap-1 text-slate-300 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Statutory Deductions Applied:
                </div>
                <div>STT 0.15% (Sell) • Exch 0.0355% • Stamp 0.003% • GST 18%</div>
              </div>

              {/* Run Button */}
              <button
                type="submit"
                disabled={isRunning}
                className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold font-mono text-xs uppercase tracking-wider transition-all shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Play className={`w-4 h-4 fill-current ${isRunning ? 'animate-spin' : ''}`} />
                {isRunning ? 'Simulating Strategy...' : 'Run Backtest'}
              </button>
            </form>
          </div>
        </div>

        {/* Right Columns: Backtest Results Dashboard (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          {!results ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 font-mono shadow-xl">
              <div className="w-14 h-14 rounded-2xl bg-purple-600/10 border border-purple-500/20 mx-auto flex items-center justify-center mb-4 text-purple-400">
                <BarChart3 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-white mb-1">No Backtest Executed Yet</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mb-5 font-sans">
                Select a strategy on the left, configure the time horizon and risk parameters, and click &quot;Run Backtest&quot; to simulate multi-year trading performance against the NIFTY 50 benchmark.
              </p>
              <button
                onClick={handleRunBacktest}
                disabled={isRunning}
                className="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-purple-600/30 font-mono"
              >
                Run Default Short Straddle Backtest
              </button>
            </div>
          ) : (
            <>
              {/* KPI Performance Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Net P&L Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Net Strategy P&amp;L
                  </span>
                  <div
                    className={`text-lg font-mono font-bold flex items-center gap-1 ${
                      results.total_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {results.total_pnl >= 0 ? '+' : ''}₹{results.total_pnl.toLocaleString('en-IN')}
                  </div>
                  <div
                    className={`text-[11px] font-mono mt-0.5 ${
                      results.total_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {results.total_pnl >= 0 ? '+' : ''}{results.total_pnl_pct.toFixed(2)}% return
                  </div>
                </div>

                {/* Win Rate Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Win Rate
                  </span>
                  <div className="text-lg font-mono font-bold text-white">
                    {results.win_rate_pct.toFixed(1)}%
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {results.winning_trades_count}W / {results.losing_trades_count}L ({results.total_trades} executed)
                    {results.skipped_trades_count ? (
                      <span className="text-amber-400 ml-1 block text-[10px]">
                        ⚠️ {results.skipped_trades_count} skipped (insufficient funds)
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Profit Factor & Sharpe */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Profit Factor / Sharpe
                  </span>
                  <div className="text-lg font-mono font-bold text-cyan-400">
                    {results.profit_factor.toFixed(2)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Sharpe: {results.sharpe_ratio.toFixed(2)}
                  </div>
                </div>

                {/* Max Drawdown */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Max Drawdown
                  </span>
                  <div className="text-lg font-mono font-bold text-rose-400">
                    -{results.max_drawdown_pct.toFixed(2)}%
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    -₹{results.max_drawdown_amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                </div>
              </div>

              {/* Additional Secondary Metrics */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 shadow-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono text-slate-300">
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Benchmark (NIFTY B&amp;H)</span>
                  <span className={results.benchmark_pnl >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {results.benchmark_pnl >= 0 ? '+' : ''}₹{results.benchmark_pnl.toLocaleString('en-IN')} ({results.benchmark_pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Avg Win / Avg Loss</span>
                  <span className="text-slate-200 font-bold">
                    +₹{results.avg_win.toFixed(0)} / -₹{results.avg_loss.toFixed(0)}
                  </span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Total Deducted Charges</span>
                  <span className="text-amber-400 font-bold">
                    ₹{results.total_charges.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block">Horizon &amp; Sessions</span>
                  <span className="text-slate-200 font-bold">
                    {results.total_sessions} Trading Days
                  </span>
                </div>
              </div>

              {/* Equity Curve Chart vs Nifty 50 Benchmark */}
              {chartSvg && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
                  <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5 font-mono">
                      <TrendingUp className="w-4 h-4 text-purple-400" />
                      Strategy Equity Curve vs NIFTY 50 Benchmark
                    </span>
                    <div className="flex items-center gap-4 text-[11px] font-mono">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-1 bg-purple-500 rounded-full"></span>
                        <span className="text-purple-300 font-bold">Strategy Capital</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-1 bg-slate-500 rounded-full border border-dashed border-slate-400"></span>
                        <span className="text-slate-400">NIFTY 50 Buy &amp; Hold</span>
                      </div>
                    </div>
                  </div>

                  {/* SVG Chart */}
                  <div className="w-full overflow-hidden">
                    <svg
                      viewBox={`0 0 ${chartSvg.width} ${chartSvg.height}`}
                      className="w-full h-auto overflow-visible select-none"
                    >
                      <defs>
                        <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#a855f7" stopOpacity="0.25" />
                          <stop offset="100%" stopColor="#a855f7" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {/* Horizontal Grid lines */}
                      {[0.25, 0.5, 0.75].map((pct, i) => {
                        const y = chartSvg.padding + pct * (chartSvg.height - 2 * chartSvg.padding);
                        const val = chartSvg.maxVal - pct * (chartSvg.maxVal - chartSvg.minVal);
                        return (
                          <g key={i}>
                            <line
                              x1={chartSvg.padding}
                              y1={y}
                              x2={chartSvg.width - chartSvg.padding}
                              y2={y}
                              stroke="#1e293b"
                              strokeDasharray="4 4"
                            />
                            <text
                              x={chartSvg.padding - 8}
                              y={y + 3}
                              fill="#64748b"
                              fontSize="10"
                              textAnchor="end"
                              fontFamily="monospace"
                            >
                              ₹{(val / 1000).toFixed(0)}k
                            </text>
                          </g>
                        );
                      })}

                      {/* Area Fill */}
                      <path d={chartSvg.areaD} fill="url(#equityFill)" />

                      {/* Benchmark Line (Dashed) */}
                      <path
                        d={chartSvg.benchD}
                        fill="none"
                        stroke="#64748b"
                        strokeWidth="1.5"
                        strokeDasharray="5 5"
                      />

                      {/* Strategy Equity Path */}
                      <path
                        d={chartSvg.pathD}
                        fill="none"
                        stroke="#c084fc"
                        strokeWidth="2.5"
                      />

                      {/* Dates at bottom */}
                      <text
                        x={chartSvg.padding}
                        y={chartSvg.height - 10}
                        fill="#64748b"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {chartSvg.firstDate}
                      </text>
                      <text
                        x={chartSvg.width - chartSvg.padding}
                        y={chartSvg.height - 10}
                        fill="#64748b"
                        fontSize="10"
                        textAnchor="end"
                        fontFamily="monospace"
                      >
                        {chartSvg.lastDate}
                      </text>
                    </svg>
                  </div>
                </div>
              )}

              {/* Trade Log Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                <div className="p-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-purple-400" />
                    <h3 className="text-sm font-bold text-white">Backtest Trade Log</h3>
                    <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30">
                      {filteredTrades.length} Trades
                    </span>
                  </div>

                  {/* Filter and Search */}
                  <div className="flex items-center gap-2 font-mono">
                    <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                      {(['ALL', 'WIN', 'LOSS'] as const).map((f) => (
                        <button
                          key={f}
                          onClick={() => setTradeFilter(f)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                            tradeFilter === f
                              ? 'bg-purple-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search trades..."
                        value={tradeSearch}
                        onChange={(e) => setTradeSearch(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-2 py-1 text-xs text-white focus:outline-none w-36"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                  <table className="w-full text-xs text-left border-collapse select-none">
                    <thead className="sticky top-0 bg-slate-950 z-10 border-b border-slate-800">
                      <tr className="text-slate-400 font-mono text-[10px] uppercase">
                        <th className="py-2.5 px-4">Trade ID</th>
                        <th className="py-2.5 px-3">Entry Date</th>
                        <th className="py-2.5 px-3">Exit Date</th>
                        <th className="py-2.5 px-3">Contract / Strike</th>
                        <th className="py-2.5 px-3 text-right">Entry Prem</th>
                        <th className="py-2.5 px-3 text-right">Exit Prem</th>
                        <th className="py-2.5 px-3 text-center">Exit Trigger</th>
                        <th className="py-2.5 px-3 text-right">Charges</th>
                        <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                        <th className="py-2.5 px-4 text-right">Account Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                      {filteredTrades.map((t) => {
                        if (t.trade_id === 'NO_ENTRY') {
                          return (
                            <tr key={t.trade_id} className="bg-amber-950/25 border-l-4 border-amber-500">
                              <td className="py-3 px-4 font-bold text-amber-400">NO ENTRY</td>
                              <td className="py-3 px-3 text-slate-300">{t.entry_date}</td>
                              <td colSpan={8} className="py-3 px-3 text-amber-200">
                                <span className="font-semibold text-amber-400 mr-2">Condition Check:</span>
                                {t.exit_reason}
                              </td>
                            </tr>
                          );
                        }
                        if (t.trade_id.startsWith('SKIP')) {
                          return (
                            <tr key={t.trade_id} className="bg-rose-950/20 border-l-4 border-rose-500">
                              <td className="py-3 px-4 font-bold text-rose-400">{t.trade_id}</td>
                              <td className="py-3 px-3 text-slate-300">{t.entry_date}</td>
                              <td colSpan={7} className="py-3 px-3 text-rose-300">
                                <span className="font-semibold text-rose-400 mr-2">Trade Skipped:</span>
                                {t.exit_reason}
                              </td>
                              <td className="py-3 px-4 text-right font-bold text-slate-300 font-mono">
                                ₹{t.balance_after_trade?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        }
                        const isProfit = t.net_pnl > 0;
                        return (
                          <tr key={t.trade_id} className="hover:bg-slate-800/40 transition-colors">
                            <td className="py-2.5 px-4 text-slate-400 font-bold">{t.trade_id}</td>
                            <td className="py-2.5 px-3 text-slate-300">{t.entry_date}</td>
                            <td className="py-2.5 px-3 text-slate-300">{t.exit_date}</td>
                            <td className="py-2.5 px-3 font-bold text-white">{t.strike}</td>
                            <td className="py-2.5 px-3 text-right text-slate-300">₹{t.entry_premium.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right text-slate-300">₹{t.exit_premium.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700">
                                {t.exit_reason}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right text-slate-400">₹{t.charges.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right">
                              <span className={`font-bold ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {isProfit ? '+' : ''}₹{t.net_pnl.toFixed(2)} ({isProfit ? '+' : ''}{t.pnl_pct.toFixed(1)}%)
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold text-purple-300 font-mono">
                              ₹{t.balance_after_trade?.toLocaleString('en-IN', { minimumFractionDigits: 2 }) ?? '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

