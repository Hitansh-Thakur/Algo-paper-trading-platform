import React, { useState, useEffect } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  Settings,
  X,
  Wallet,
  Receipt,
  RotateCcw,
  CheckCircle2,
  Info,
  ShieldCheck,
  Calculator,
  Clock,
} from 'lucide-react';
import { calculateOrderCharges } from '../../types/trading';

export const AccountSettingsModal: React.FC = () => {
  const {
    isSettingsOpen,
    closeSettingsModal,
    portfolio,
    updateSettings,
    resetAccount,
    isMarketOpen,
    marketSession,
    marketHoursOnly,
    setMarketHoursOnly,
  } = useTrading();

  const currentBal = portfolio?.initial_balance ?? 1000000;
  const currentCash = portfolio?.cash_balance ?? 1000000;
  const currentBrokerage = portfolio?.brokerage_per_order ?? 20;
  const totalCharges = portfolio?.total_charges ?? 0;

  // Form states: Balance can be ANY positive amount, Brokerage is the ONLY changeable fee
  const [balanceInput, setBalanceInput] = useState<string>(String(currentBal));
  const [brokerage, setBrokerage] = useState<number>(currentBrokerage);
  const [isSaving, setIsSaving] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  useEffect(() => {
    if (portfolio) {
      setBalanceInput(String(portfolio.initial_balance));
      setBrokerage(portfolio.brokerage_per_order ?? 20);
    }
  }, [portfolio, isSettingsOpen]);

  if (!isSettingsOpen) return null;

  const parsedBalance = parseFloat(balanceInput) || 0;
  const isBalanceValid = parsedBalance > 0;

  // Sample order calculation for visual explanation (1 lot NIFTY = 25 qty @ ₹150 premium)
  const samplePrice = 150;
  const sampleQty = 25;
  const sampleBuyCharges = calculateOrderCharges('BUY', samplePrice, sampleQty, brokerage);
  const sampleSellCharges = calculateOrderCharges('SELL', samplePrice, sampleQty, brokerage);
  const sampleRoundTrip = Math.round((sampleBuyCharges.total + sampleSellCharges.total) * 100) / 100;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBalanceValid) return;
    setIsSaving(true);
    try {
      await updateSettings({
        balance: parsedBalance,
        brokerage: Math.max(0, brokerage),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleFullReset = async () => {
    if (!isBalanceValid) return;
    setIsSaving(true);
    try {
      await updateSettings({ balance: parsedBalance, brokerage: Math.max(0, brokerage) });
      await resetAccount(parsedBalance);
      setResetConfirm(false);
      closeSettingsModal();
    } finally {
      setIsSaving(false);
    }
  };

  // Quick preset shortcuts (user can still enter ANY positive number)
  const presets = [
    { label: '₹25K', value: 25000 },
    { label: '₹50K', value: 50000 },
    { label: '₹1 Lakh', value: 100000 },
    { label: '₹2.5 Lakhs', value: 250000 },
    { label: '₹5 Lakhs', value: 500000 },
    { label: '₹10 Lakhs', value: 1000000 },
    { label: '₹25 Lakhs', value: 2500000 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150 relative my-6">
        {/* Close Button */}
        <button
          onClick={closeSettingsModal}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5 pb-3 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Paper Trading Account Settings</h2>
            <p className="text-xs text-slate-400 font-mono">
              Set custom virtual capital and configure per-order brokerage
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Section 1: Paper Trading Balance (Any Positive Amount) */}
          <div className="bg-slate-950/70 p-4 rounded-xl border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-emerald-400" />
                Paper Capital Balance (₹)
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                Current Cash: ₹{currentCash.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </span>
            </div>

            {/* Free-form Positive Amount Input */}
            <div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-400 font-bold">
                  ₹
                </span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="Enter any positive amount (e.g. 25000, 150000, 1000000)"
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-4 py-2.5 text-base font-mono font-bold text-white focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Formatted amount feedback */}
              <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono">
                <span className={isBalanceValid ? 'text-slate-400' : 'text-rose-400'}>
                  {isBalanceValid
                    ? `Formatted: ₹${parsedBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : 'Please enter a valid positive capital amount (> 0)'}
                </span>
                <span className="text-slate-500">Supports any positive value</span>
              </div>
            </div>

            {/* Quick Presets Shortcuts */}
            <div>
              <span className="text-[10px] text-slate-500 font-mono uppercase block mb-1.5">
                Quick Shortcuts (Click to populate):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setBalanceInput(String(p.value))}
                    className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors ${
                      parsedBalance === p.value
                        ? 'bg-blue-600/30 border-blue-500 text-blue-300 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2: Brokerage Per Order (Only Changeable Fee Variable) */}
          <div className="bg-slate-950/70 p-4 rounded-xl border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-amber-400" />
                Brokerage per Executed Order (₹)
              </label>
              <span className="text-[10px] text-amber-400 font-mono font-semibold">
                Only Changeable Fee
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 font-bold">
                  ₹
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={brokerage}
                  onChange={(e) => setBrokerage(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-7 pr-3 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Quick Brokerage Shortcuts */}
              <div className="flex gap-1.5">
                {[0, 10, 20].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBrokerage(b)}
                    className={`px-3 py-2 text-xs font-mono rounded-xl border transition-colors ${
                      brokerage === b
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    ₹{b} {b === 0 ? '(Free)' : ''}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-400 font-mono">
              Flat fee charged per executed order (e.g. ₹20 for standard discount brokers like Zerodha/Groww, or ₹0).
            </p>
          </div>

          {/* Section 3: Statutory Regulatory Charges (Equity Options / INR) */}
          <div className="bg-slate-950/70 p-4 rounded-xl border border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                Statutory Regulatory Charges (Equity Options)
              </span>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-2 py-0.5 rounded">
                Calculated on Premium Value
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono">
              <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800/80">
                <span className="text-slate-400 block text-[10px]">STT (Sell Side)</span>
                <span className="text-white font-bold">0.15%</span>
                <span className="text-[9px] text-slate-500 block">0% on Buy leg</span>
              </div>

              <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800/80">
                <span className="text-slate-400 block text-[10px]">Exchange Txn (NSE)</span>
                <span className="text-white font-bold">0.03553%</span>
                <span className="text-[9px] text-slate-500 block">Both legs</span>
              </div>

              <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800/80">
                <span className="text-slate-400 block text-[10px]">SEBI Turnover</span>
                <span className="text-white font-bold">0.0001%</span>
                <span className="text-[9px] text-slate-500 block">₹10 / Crore</span>
              </div>

              <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800/80">
                <span className="text-slate-400 block text-[10px]">Stamp Duty</span>
                <span className="text-white font-bold">0.003%</span>
                <span className="text-[9px] text-slate-500 block">Buy leg only (₹300/Cr)</span>
              </div>

              <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800/80 col-span-2">
                <span className="text-slate-400 block text-[10px]">GST</span>
                <span className="text-white font-bold">18.0%</span>
                <span className="text-[9px] text-slate-500 block">
                  On (Brokerage + Exchange Txn + SEBI)
                </span>
              </div>
            </div>
          </div>

          {/* Section: Live Market Hours Policy (9:00 AM - 3:30 PM Mon-Fri) */}
          <div className="bg-slate-950/70 p-4 rounded-xl border border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-400" />
                Live Market Hours Policy
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  isMarketOpen
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/50 border-amber-500/40 text-amber-300'
                }`}
              >
                {isMarketOpen ? '● Session Active' : '○ Closed (Session Ended)'}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-200 cursor-pointer flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={marketHoursOnly}
                    onChange={(e) => setMarketHoursOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 bg-slate-900 border-slate-700 focus:ring-blue-500 focus:ring-offset-slate-900 cursor-pointer"
                  />
                  <span>Only fetch prices during Market Hours (9:00 AM – 3:30 PM Mon–Fri)</span>
                </label>
                <p className="text-[11px] text-slate-400 font-mono pl-6">
                  Automatically stops live fetching after 3:30 PM when the NSE closes, and resumes at 9:00 AM on the next trading day.
                </p>
              </div>
            </div>

            <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 text-[11px] font-mono space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>NSE Trading Schedule:</span>
                <span className="text-slate-200 font-semibold">9:00 AM – 3:30 PM IST (Mon to Fri)</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Current Time (IST):</span>
                <span className="text-amber-300 font-semibold">{marketSession.timeIST}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Auto-Refresh Status:</span>
                <span className={isMarketOpen ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                  {marketHoursOnly
                    ? (isMarketOpen ? 'Active (Live streaming prices)' : 'Stopped (Market Closed)')
                    : 'Always Active (Unrestricted)'}
                </span>
              </div>
            </div>
          </div>

          {/* Section 4: Live Sample Order Fee Calculation Preview */}
          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 text-xs font-mono space-y-2">
            <div className="flex items-center justify-between text-slate-300 font-semibold border-b border-slate-800/60 pb-1.5">
              <span className="flex items-center gap-1.5 text-slate-200">
                <Calculator className="w-3.5 h-3.5 text-amber-400" />
                Live Fee Example (1 Lot NIFTY @ ₹150 Premium):
              </span>
              <span className="text-slate-400 text-[11px]">Premium = ₹3,750</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="bg-slate-900/80 p-2 rounded-lg">
                <span className="text-slate-400 block mb-0.5 font-semibold text-blue-300">BUY Leg Charges:</span>
                <div className="space-y-0.5 text-slate-300">
                  <div className="flex justify-between"><span>Brokerage:</span><span>₹{sampleBuyCharges.brokerage.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>Exchange Txn:</span><span>₹{sampleBuyCharges.exchange_txn.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>Stamp Duty (0.003%):</span><span>₹{sampleBuyCharges.stamp_duty.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>GST (18%):</span><span>₹{sampleBuyCharges.gst.toFixed(2)}</span></div>
                  <div className="flex justify-between font-bold text-white pt-1 border-t border-slate-800">
                    <span>Total BUY Fee:</span><span>₹{sampleBuyCharges.total.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/80 p-2 rounded-lg">
                <span className="text-slate-400 block mb-0.5 font-semibold text-rose-300">SELL Leg Charges:</span>
                <div className="space-y-0.5 text-slate-300">
                  <div className="flex justify-between"><span>Brokerage:</span><span>₹{sampleSellCharges.brokerage.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>STT (0.15%):</span><span>₹{sampleSellCharges.stt.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>Exchange Txn:</span><span>₹{sampleSellCharges.exchange_txn.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>GST (18%):</span><span>₹{sampleSellCharges.gst.toFixed(2)}</span></div>
                  <div className="flex justify-between font-bold text-white pt-1 border-t border-slate-800">
                    <span>Total SELL Fee:</span><span>₹{sampleSellCharges.total.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center pt-1 border-t border-slate-800 text-xs">
              <span className="text-slate-400">Total Round-Trip Charges:</span>
              <span className="font-bold text-amber-400">₹{sampleRoundTrip.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-[11px] text-slate-500">
              <span>Cumulative Charges Deducted in Current Session:</span>
              <span className="text-slate-300 font-bold">₹{totalCharges.toFixed(2)}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between gap-3 pt-2">
            {!resetConfirm ? (
              <button
                type="button"
                onClick={() => setResetConfirm(true)}
                className="text-xs font-mono text-slate-400 hover:text-amber-400 flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Capital &amp; Trade History
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleFullReset}
                  disabled={!isBalanceValid || isSaving}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg transition-colors disabled:opacity-50"
                >
                  Confirm Reset to ₹{parsedBalance.toLocaleString('en-IN')}
                </button>
                <button
                  type="button"
                  onClick={() => setResetConfirm(false)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeSettingsModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={!isBalanceValid || isSaving}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 transition-colors shadow-lg shadow-blue-600/30 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

