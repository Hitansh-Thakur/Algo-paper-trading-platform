import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { ListOrdered, CheckCircle2, TrendingUp, TrendingDown, Clock, ShieldAlert, Target } from 'lucide-react';

export const OrdersPage: React.FC = () => {
  const { portfolio } = useTrading();
  const [tab, setTab] = useState<'orders' | 'trades'>('orders');

  const orders = portfolio?.orders || [];
  const trades = portfolio?.trades || [];

  return (
    <div className="space-y-4">
      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setTab('orders')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'orders'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <ListOrdered className="w-4 h-4" />
          Executed Orders ({orders.length})
        </button>

        <button
          onClick={() => setTab('trades')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'trades'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <Clock className="w-4 h-4" />
          Closed Trades Log ({trades.length})
        </button>
      </div>

      {/* Content */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        {tab === 'orders' ? (
          orders.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs font-mono">
              No orders executed yet in this session.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950 text-slate-400 font-mono text-[10px] uppercase">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-3">Order ID</th>
                    <th className="py-2.5 px-4">Contract</th>
                    <th className="py-2.5 px-3">Side</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Price</th>
                    <th className="py-2.5 px-3">SL / Target</th>
                    <th className="py-2.5 px-3 text-right">Value</th>
                    <th className="py-2.5 px-3 text-right">Fee</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                  {orders.map((ord) => (
                    <tr key={ord.order_id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 text-slate-400">{ord.timestamp}</td>
                      <td className="py-2.5 px-3 text-slate-400">{ord.order_id}</td>
                      <td className="py-2.5 px-4 font-bold text-white">
                        {ord.symbol} {ord.strike} {ord.option_type} ({ord.expiry})
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            ord.side === 'BUY'
                              ? 'bg-blue-500/20 text-blue-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {ord.side}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">{ord.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-200">
                        ₹{ord.price.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="space-y-0.5 text-[10px] font-mono">
                          {ord.stop_loss ? (
                            <span className="text-rose-400 block">SL: ₹{ord.stop_loss.toFixed(1)}</span>
                          ) : null}
                          {ord.target ? (
                            <span className="text-emerald-400 block">TP: ₹{ord.target.toFixed(1)}</span>
                          ) : null}
                          {!ord.stop_loss && !ord.target ? (
                            <span className="text-slate-500">None</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        ₹{ord.total_value.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        <span
                          title={
                            ord.charges_breakdown
                              ? `Brokerage: ₹${ord.charges_breakdown.brokerage}\nSTT: ₹${ord.charges_breakdown.stt}\nExchange Txn: ₹${ord.charges_breakdown.exchange_txn}\nStamp Duty: ₹${ord.charges_breakdown.stamp_duty}\nGST: ₹${ord.charges_breakdown.gst}`
                              : `Brokerage: ₹${ord.brokerage ?? 20}`
                          }
                          className="cursor-help underline decoration-dotted decoration-slate-600 font-bold text-slate-300"
                        >
                          ₹{(ord.charges ?? 0).toFixed(2)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          {ord.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : trades.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs font-mono">
            No closed trades yet. Open a position and square off to record trade P&L.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950 text-slate-400 font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-4">Exit Time</th>
                  <th className="py-2.5 px-3">Trade ID</th>
                  <th className="py-2.5 px-4">Contract</th>
                  <th className="py-2.5 px-3">Side</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Entry</th>
                  <th className="py-2.5 px-3 text-right">Exit</th>
                  <th className="py-2.5 px-3 text-center">Trigger / Reason</th>
                  <th className="py-2.5 px-3 text-right">Charges</th>
                  <th className="py-2.5 px-4 text-right">Realized P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                {trades.map((trd) => {
                  const isProfit = trd.pnl >= 0;
                  const reason = trd.exit_reason || 'MANUAL';
                  const isTarget = reason.toUpperCase().includes('TARGET');
                  const isStopLoss = reason.toUpperCase().includes('STOP');

                  return (
                    <tr key={trd.trade_id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 text-slate-400">{trd.exit_time}</td>
                      <td className="py-2.5 px-3 text-slate-400">{trd.trade_id}</td>
                      <td className="py-2.5 px-4 font-bold text-white">
                        {trd.symbol} {trd.strike} {trd.option_type} ({trd.expiry})
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            trd.side === 'BUY'
                              ? 'bg-blue-500/20 text-blue-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {trd.side}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-200">{trd.quantity}</td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        ₹{trd.entry_price.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-200">
                        ₹{trd.exit_price.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold inline-flex items-center gap-1 ${
                            isTarget
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : isStopLoss
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {isTarget && '🎯 '}
                          {isStopLoss && '🛑 '}
                          {reason}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-400">
                        <span
                          title={
                            trd.charges_breakdown
                              ? `Exit Charges:\nBrokerage: ₹${trd.charges_breakdown.brokerage}\nSTT: ₹${trd.charges_breakdown.stt}\nExchange Txn: ₹${trd.charges_breakdown.exchange_txn}\nStamp Duty: ₹${trd.charges_breakdown.stamp_duty}\nGST: ₹${trd.charges_breakdown.gst}`
                              : `Charges: ₹${trd.charges ?? 0}`
                          }
                          className="cursor-help underline decoration-dotted decoration-slate-600 font-bold text-slate-300"
                        >
                          ₹{(trd.charges ?? 0).toFixed(2)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={`font-bold ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}
                        >
                          {isProfit ? '+' : ''}₹{trd.pnl.toFixed(2)} ({isProfit ? '+' : ''}
                          {trd.pnl_pct.toFixed(2)}%)
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

