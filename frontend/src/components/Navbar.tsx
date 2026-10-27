import React, { useState } from 'react';
import { useTrading } from '../context/TradingContext';
import {
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Wallet,
  RotateCcw,
  Layers,
  ListOrdered,
  Activity,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Settings,
  BarChart3,
  Clock,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const {
    selectedSymbol,
    optionChain,
    portfolio,
    activeView,
    setActiveView,
    autoRefresh,
    setAutoRefresh,
    countdown,
    refreshChain,
    refreshPortfolio,
    backendOnline,
    resetAccount,
    openSettingsModal,
    isMarketOpen,
    marketSession,
    marketHoursOnly,
    showToast,
  } = useTrading();

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetCapital, setResetCapital] = useState(1000000);

  const spot = optionChain?.spot_price || 23750;
  const atm = optionChain?.atm_strike || 23750;
  const totalPnl = portfolio?.total_pnl ?? 0;
  const totalPnlPct = portfolio?.total_pnl_pct ?? 0;
  const cash = portfolio?.cash_balance ?? 1000000;
  const openPosCount = portfolio?.positions_count ?? 0;

  const isProfit = totalPnl >= 0;

  return (
    <>
      <header className="sticky top-0 z-40 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 text-slate-100">
        <div className="max-w-[1600px] mx-auto px-4 py-2.5 flex items-center justify-between gap-4 flex-wrap">
          
          {/* Logo & Spot Price */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20 font-bold text-white text-lg">
                ⚡
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-base tracking-tight text-white">NIFTY 50</span>
                  <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                    pnsea
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">Paper Trading Terminal</div>
              </div>
            </div>

            {/* Live Spot Widget */}
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1 rounded-lg bg-slate-950/70 border border-slate-800">
              <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Spot Price</span>
                <span className="text-sm font-bold font-mono text-white flex items-center gap-1">
                  ₹{spot.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  {isMarketOpen ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" title="Market Closed"></span>
                  )}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-800"></div>
              <div className="flex flex-col">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">ATM Strike</span>
                <span className="text-sm font-semibold font-mono text-amber-400">{atm}</span>
              </div>
            </div>

            {/* Market Session Status Badge */}
            <div
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-colors ${
                isMarketOpen
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
              }`}
              title={`${marketSession.message} (IST: ${marketSession.timeIST})`}
            >
              {isMarketOpen ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="font-semibold text-[11px]">Market Open</span>
                  <span className="text-[10px] text-emerald-400/70 hidden lg:inline">9:00 - 15:30</span>
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-semibold text-[11px]">Market Closed</span>
                  <span className="text-[10px] text-amber-400/80 hidden lg:inline">(Fetch Stopped)</span>
                </>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800/80">
            <button
              onClick={() => setActiveView('chain')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'chain' || activeView === 'detail'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Option Chain
            </button>

            <button
              onClick={() => setActiveView('portfolio')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'portfolio'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Positions
              {openPosCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-500 text-slate-950 font-bold">
                  {openPosCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveView('orders')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'orders'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              Orders &amp; Log
            </button>

            <button
              onClick={() => setActiveView('backtest')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'backtest'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-purple-400" />
              Backtesting
            </button>
          </nav>

          {/* Paper Account Balances & Controls */}
          <div className="flex items-center gap-3">
            {/* Account Capital & Live P&L Pill (Click to open Settings) */}
            <div
              onClick={openSettingsModal}
              title="Click to configure account balance, brokerage & taxes"
              className="flex items-center gap-3 bg-slate-950/90 border border-slate-800 hover:border-blue-500/50 cursor-pointer px-3 py-1.5 rounded-xl shadow-inner transition-colors group"
            >
              <div className="flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-slate-400 group-hover:text-blue-400 transition-colors" />
                <div className="flex flex-col text-right">
                  <span className="text-[10px] text-slate-400 font-medium">Paper Balance</span>
                  <span className="text-xs font-mono font-semibold text-slate-200">
                    ₹{cash.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>
              </div>

              <div className="h-6 w-px bg-slate-800"></div>

              <div className="flex flex-col text-right">
                <span className="text-[10px] text-slate-400 font-medium">Live P&L</span>
                <span
                  className={`text-xs font-mono font-bold flex items-center gap-0.5 ${
                    isProfit ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isProfit ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {isProfit ? '+' : ''}₹{totalPnl.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-[10px] font-normal opacity-80">
                    ({isProfit ? '+' : ''}{totalPnlPct.toFixed(2)}%)
                  </span>
                </span>
              </div>
            </div>

            {/* Account Settings Trigger */}
            <button
              onClick={openSettingsModal}
              title="Account Settings: Balance, Brokerage & Taxes"
              className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-blue-400 hover:border-blue-500/40 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            {/* Auto refresh & countdown */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  const nextState = !autoRefresh;
                  setAutoRefresh(nextState);
                  if (nextState && !isMarketOpen && marketHoursOnly) {
                    showToast(
                      'Market is closed (9:00 AM – 3:30 PM Mon–Fri). Auto-refresh is armed and will resume at 9:00 AM.',
                      'info'
                    );
                  }
                }}
                title={
                  !isMarketOpen && marketHoursOnly
                    ? `Market Closed (Closes 3:30 PM). Auto-refresh is paused. IST: ${marketSession.timeIST}`
                    : autoRefresh
                    ? `Auto-refresh active (updates in ${countdown}s)`
                    : 'Auto-refresh paused'
                }
                className={`p-2 rounded-lg border text-xs font-mono transition-colors flex items-center gap-1.5 ${
                  !isMarketOpen && marketHoursOnly
                    ? 'border-amber-500/30 bg-amber-950/20 text-amber-400/90 hover:border-amber-500/50'
                    : autoRefresh
                    ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${autoRefresh && (isMarketOpen || !marketHoursOnly) ? 'animate-spin' : ''}`}
                  style={{ animationDuration: '3s' }}
                />
                {!isMarketOpen && marketHoursOnly ? (
                  <span className="text-[10px]">Closed</span>
                ) : (
                  autoRefresh && <span className="text-[10px] w-3">{countdown}s</span>
                )}
              </button>

              <button
                onClick={async () => {
                  await Promise.all([refreshChain(true), refreshPortfolio(true)]);
                  if (!isMarketOpen) {
                    showToast('Market is closed (9:00 AM – 3:30 PM IST). Fetched closing snapshot.', 'info');
                  } else {
                    showToast('Refreshed live market data.', 'success');
                  }
                }}
                title="Force refresh closing/live snapshot now"
                className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Reset Capital Trigger */}
            <button
              onClick={() => setShowResetConfirm(true)}
              title="Reset Paper Account"
              className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-amber-400 hover:border-amber-500/40 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {/* Backend connection indicator */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono border ${
                backendOnline
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-950/40 border-amber-500/30 text-amber-400'
              }`}
              title={backendOnline ? 'Connected to Python pnsea backend' : 'Backend offline - using browser simulation'}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${backendOnline ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
              {backendOnline ? 'NSE Live' : 'Simulated'}
            </div>

          </div>
        </div>
      </header>

      {/* Account Reset Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-amber-400" />
              Reset Paper Account
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              This will close all open positions, clear order history, and reset your virtual capital balance.
            </p>

            <label className="block text-xs font-semibold uppercase text-slate-300 mb-1.5">
              Starting Capital (₹)
            </label>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {[500000, 1000000, 2500000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setResetCapital(amt)}
                  className={`py-2 rounded-lg text-xs font-mono font-medium border transition-colors ${
                    resetCapital === amt
                      ? 'bg-blue-600/30 border-blue-500 text-blue-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  ₹{(amt / 100000).toFixed(0)} Lakhs
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await resetAccount(resetCapital);
                  setShowResetConfirm(false);
                }}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold transition-colors shadow-lg shadow-amber-500/20"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

