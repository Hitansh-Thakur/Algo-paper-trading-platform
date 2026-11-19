import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  TrendingUp,
  TrendingDown,
  Layers,
  ArrowUpRight,
  ShieldAlert,
  RotateCcw,
  ExternalLink,
  Settings,
  Receipt,
  Target,
  Edit3,
  X,
  Check,
} from 'lucide-react';
import { Position } from '../../types/trading';

export const PositionsPage: React.FC = () => {
  const {
    portfolio,
    closePosition,
    updatePositionSlTp,
    selectOptionForDetail,
    setActiveView,
    resetAccount,
    openSettingsModal,
  } = useTrading();

  // Modal state for editing position SL / Target
  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const [editSl, setEditSl] = useState<string>('');
  const [editTp, setEditTp] = useState<string>('');
  const [isSavingSlTp, setIsSavingSlTp] = useState<boolean>(false);

  const handleOpenSlTpModal = (pos: Position) => {
    setEditingPos(pos);
    setEditSl(pos.stop_loss ? String(pos.stop_loss) : '');
    setEditTp(pos.target ? String(pos.target) : '');
  };

  const handleSaveSlTp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPos) return;
    setIsSavingSlTp(true);
    try {
      const slNum = editSl.trim() ? parseFloat(editSl) : undefined;
      const tpNum = editTp.trim() ? parseFloat(editTp) : undefined;
      await updatePositionSlTp(editingPos.id, slNum, tpNum);
      setEditingPos(null);
    } finally {
      setIsSavingSlTp(false);
    }
  };

  const positions = portfolio?.positions || [];
  const realizedPnl = portfolio?.realized_pnl ?? 0;
  const unrealizedPnl = portfolio?.unrealized_pnl ?? 0;
  const totalPnl = portfolio?.total_pnl ?? 0;
  const totalPnlPct = portfolio?.total_pnl_pct ?? 0;
  const portfolioVal = portfolio?.portfolio_value ?? 1000000;
  const availableMargin = portfolio?.available_margin ?? 1000000;
  const usedMargin = portfolio?.used_margin ?? 0;

  const isTotalProfit = totalPnl >= 0;

  return (
    <div className="space-y-4">
      {/* Portfolio Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Net Value */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
          <span className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
            Total Account Value
          </span>
          <div className="text-xl font-mono font-bold text-white">
            ₹{portfolioVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] font-mono text-slate-400">
            Initial Capital: ₹{portfolio?.initial_balance.toLocaleString('en-IN')}
          </div>
        </div>

        {/* Live Total P&L */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
          <span className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
            Net Total P&L
          </span>
          <div
            className={`text-xl font-mono font-bold flex items-center gap-1.5 ${
              isTotalProfit ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {isTotalProfit ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
            {isTotalProfit ? '+' : ''}₹{totalPnl.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div
            className={`mt-1 text-[11px] font-mono ${
              isTotalProfit ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {isTotalProfit ? '+' : ''}{totalPnlPct.toFixed(2)}% overall return
          </div>
        </div>

        {/* Unrealized vs Realized */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
          <span className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
            P&L Breakdown
          </span>
          <div className="space-y-1 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Unrealized:</span>
              <span className={`font-semibold ${unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {unrealizedPnl >= 0 ? '+' : ''}₹{unrealizedPnl.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Realized:</span>
              <span className={`font-semibold ${realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {realizedPnl >= 0 ? '+' : ''}₹{realizedPnl.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Available vs Used Margin */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
          <span className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
            Margin Utilization
          </span>
          <div className="space-y-1 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Available:</span>
              <span className="font-semibold text-slate-200">
                ₹{availableMargin.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Used (Blocked):</span>
              <span className="font-semibold text-amber-400">
                ₹{usedMargin.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Positions Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">Open Paper Trading Positions</h2>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-blue-500/20 text-blue-400 border border-blue-500/30">
                {positions.length} Active
              </span>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs font-mono text-slate-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
              <Receipt className="w-3.5 h-3.5 text-amber-400" />
              <span>Brokerage: ₹{portfolio?.brokerage_per_order ?? 20}</span>
              <span>•</span>
              <span className="text-slate-400">Statutory: STT 0.15% (Sell) + GST 18%</span>
              <span>•</span>
              <span className="text-slate-300">Total Charges: ₹{(portfolio?.total_charges ?? 0).toFixed(2)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={openSettingsModal}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5 font-mono"
            >
              <Settings className="w-3.5 h-3.5 text-blue-400" />
              Configure Balance &amp; Fees
            </button>

            {positions.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('Close all open positions at market LTP?')) {
                    positions.forEach((p) => closePosition(p.id));
                  }
                }}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-rose-600/20 border border-rose-500/30 text-rose-300 hover:bg-rose-600 hover:text-white transition-colors"
              >
                Square Off All
              </button>
            )}
          </div>
        </div>

        {positions.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/80 mx-auto flex items-center justify-center mb-3">
              <Layers className="w-6 h-6 text-slate-500" />
            </div>
            <h3 className="text-sm font-bold text-white mb-1">No Active Positions</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mb-4">
              You don't have any open option contracts right now. Head over to the Option Chain to buy or sell NIFTY CE/PE options.
            </p>
            <button
              onClick={() => setActiveView('chain')}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-white text-xs font-semibold shadow-lg shadow-blue-600/30 transition-all"
            >
              Go to Option Chain
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse select-none">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950 text-slate-400 font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-4">Contract</th>
                  <th className="py-2.5 px-3">Side</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3 text-right">Entry Price</th>
                  <th className="py-2.5 px-3 text-right">Current LTP</th>
                  <th className="py-2.5 px-3">SL / Target</th>
                  <th className="py-2.5 px-3 text-right">Holding Value</th>
                  <th className="py-2.5 px-4 text-right">Live P&L (₹ / %)</th>
                  <th className="py-2.5 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                {positions.map((pos) => {
                  const isPosProfit = pos.unrealized_pnl >= 0;

                  return (
                    <tr
                      key={pos.id}
                      className="hover:bg-slate-800/40 transition-colors group"
                    >
                      {/* Contract Name */}
                      <td className="py-3 px-4 font-bold text-white">
                        <button
                          onClick={() =>
                            selectOptionForDetail({
                              symbol: pos.symbol,
                              strike: pos.strike,
                              optionType: pos.option_type,
                              expiry: pos.expiry,
                            })
                          }
                          className="flex items-center gap-1.5 hover:text-blue-400 transition-colors text-left"
                        >
                          <span>
                            {pos.symbol} {pos.strike} {pos.option_type}
                          </span>
                          <span className="text-[10px] font-normal text-slate-400">
                            ({pos.expiry})
                          </span>
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      </td>

                      {/* Side */}
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            pos.side === 'BUY'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {pos.side}
                        </span>
                      </td>

                      {/* Quantity */}
                      <td className="py-3 px-3 text-right text-slate-200">
                        {pos.quantity}
                      </td>

                      {/* Entry Price */}
                      <td className="py-3 px-3 text-right text-slate-400">
                        ₹{pos.avg_price.toFixed(2)}
                      </td>

                      {/* Current LTP */}
                      <td className="py-3 px-3 text-right font-bold text-slate-200">
                        ₹{pos.current_ltp.toFixed(2)}
                      </td>

                      {/* SL / Target Column */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="space-y-0.5">
                            <div className="text-[10px] flex items-center gap-1 font-mono">
                              <span className="text-rose-400 font-semibold">SL:</span>
                              <span className={pos.stop_loss ? 'text-slate-200 font-bold' : 'text-slate-500'}>
                                {pos.stop_loss ? `₹${pos.stop_loss.toFixed(1)}` : 'None'}
                              </span>
                            </div>
                            <div className="text-[10px] flex items-center gap-1 font-mono">
                              <span className="text-emerald-400 font-semibold">TP:</span>
                              <span className={pos.target ? 'text-slate-200 font-bold' : 'text-slate-500'}>
                                {pos.target ? `₹${pos.target.toFixed(1)}` : 'None'}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleOpenSlTpModal(pos)}
                            title="Edit Stop Loss and Target"
                            className="p-1 rounded bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-400 transition-colors"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      {/* Holding Value */}
                      <td className="py-3 px-3 text-right text-slate-400">
                        ₹{pos.current_value.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      {/* Live P&L */}
                      <td className="py-3 px-4 text-right">
                        <div
                          className={`font-bold text-sm ${
                            isPosProfit ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isPosProfit ? '+' : ''}₹{pos.unrealized_pnl.toFixed(2)}
                        </div>
                        <div
                          className={`text-[10px] ${
                            isPosProfit ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          ({isPosProfit ? '+' : ''}{pos.pnl_pct.toFixed(2)}%)
                        </div>
                      </td>

                      {/* Square off button */}
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => closePosition(pos.id)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-300 text-xs font-semibold transition-colors"
                        >
                          Exit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inline Modal for Adjusting SL / Target on Active Position */}
      {editingPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150 relative">
            <button
              onClick={() => setEditingPos(null)}
              className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Adjust SL &amp; Target
            </h3>
            <p className="text-xs text-slate-400 font-mono mb-4">
              {editingPos.symbol} {editingPos.strike} {editingPos.option_type} ({editingPos.side})
            </p>

            <form onSubmit={handleSaveSlTp} className="space-y-3 font-mono">
              <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex justify-between text-xs text-slate-300">
                <span>Entry Price: ₹{editingPos.avg_price.toFixed(2)}</span>
                <span className="font-bold text-white">Current LTP: ₹{editingPos.current_ltp.toFixed(2)}</span>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-rose-400 block mb-1 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> Stop Loss (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Leave blank for none"
                    value={editSl}
                    onChange={(e) => setEditSl(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-7 pr-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="flex gap-1.5 mt-1.5">
                  {[10, 20, 30].map((pts) => {
                    const price = editingPos.side === 'BUY' ? Math.max(0.5, editingPos.current_ltp - pts) : editingPos.current_ltp + pts;
                    return (
                      <button
                        key={pts}
                        type="button"
                        onClick={() => setEditSl(String(Math.round(price * 10) / 10))}
                        className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-400 hover:text-white"
                      >
                        {editingPos.side === 'BUY' ? '-' : '+'}{pts}pt
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setEditSl('')}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-500 hover:text-rose-400"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-emerald-400 block mb-1 flex items-center gap-1">
                  <Target className="w-3.5 h-3.5" /> Target / Take Profit (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Leave blank for none"
                    value={editTp}
                    onChange={(e) => setEditTp(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-7 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex gap-1.5 mt-1.5">
                  {[15, 30, 50].map((pts) => {
                    const price = editingPos.side === 'BUY' ? editingPos.current_ltp + pts : Math.max(0.5, editingPos.current_ltp - pts);
                    return (
                      <button
                        key={pts}
                        type="button"
                        onClick={() => setEditTp(String(Math.round(price * 10) / 10))}
                        className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-400 hover:text-white"
                      >
                        {editingPos.side === 'BUY' ? '+' : '-'}{pts}pt
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setEditTp('')}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-500 hover:text-emerald-400"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPos(null)}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSlTp}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {isSavingSlTp ? 'Saving...' : 'Save SL & TP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

