import React, { useState, useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { StrikeRow, OptionContract } from '../../types/trading';
import {
  Search,
  Filter,
  ArrowUpDown,
  TrendingUp,
  TrendingDown,
  BarChart2,
  Calendar,
  Zap,
  Clock,
} from 'lucide-react';

export const OptionChainPage: React.FC = () => {
  const {
    indices,
    selectedSymbol,
    selectedExpiry,
    optionChain,
    setSelectedSymbol,
    setSelectedExpiry,
    selectOptionForDetail,
    openOrderModal,
    isLoadingChain,
    isMarketOpen,
    marketSession,
  } = useTrading();

  const [strikeFilter, setStrikeFilter] = useState<'10' | '15' | '25' | 'all'>('15');
  const [searchQuery, setSearchQuery] = useState('');

  const spot = optionChain?.spot_price || 0;
  const atm = optionChain?.atm_strike || 0;
  const expiries = optionChain?.all_expiries || [];
  const pcr = optionChain?.pcr ?? 1;

  // Filter strikes based on ATM proximity and search query
  const filteredStrikes = useMemo(() => {
    if (!optionChain?.strikes) return [];
    let list = [...optionChain.strikes];

    if (searchQuery.trim()) {
      const q = searchQuery.trim();
      return list.filter((s) => s.strikePrice.toString().includes(q));
    }

    if (strikeFilter !== 'all' && atm > 0) {
      const count = parseInt(strikeFilter, 10);
      const atmIndex = list.findIndex((s) => s.strikePrice === atm);
      if (atmIndex !== -1) {
        const start = Math.max(0, atmIndex - count);
        const end = Math.min(list.length, atmIndex + count + 1);
        list = list.slice(start, end);
      }
    }

    return list;
  }, [optionChain?.strikes, atm, strikeFilter, searchQuery]);

  const handleRowClick = (strike: StrikeRow, optionType: 'CE' | 'PE') => {
    const contract = optionType === 'CE' ? strike.CE : strike.PE;
    selectOptionForDetail({
      symbol: selectedSymbol,
      strike: strike.strikePrice,
      optionType,
      expiry: selectedExpiry || optionChain?.expiry_date || '',
      contract,
    });
  };

  const handleQuickOrder = (
    e: React.MouseEvent,
    strike: StrikeRow,
    optionType: 'CE' | 'PE',
    side: 'BUY' | 'SELL'
  ) => {
    e.stopPropagation();
    const contract = optionType === 'CE' ? strike.CE : strike.PE;
    openOrderModal({
      symbol: selectedSymbol,
      strike: strike.strikePrice,
      optionType,
      expiry: selectedExpiry || optionChain?.expiry_date || '',
      side,
      ltp: contract.lastPrice,
    });
  };

  return (
    <div className="space-y-4">
      {/* Controls & Summary Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          
          {/* Symbol & Expiry Selectors */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Symbol dropdown */}
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400 font-medium uppercase">Symbol:</label>
              <select
                value={selectedSymbol}
                onChange={(e) => setSelectedSymbol(e.target.value)}
                className="bg-slate-950 border border-slate-750 text-slate-100 text-xs font-bold font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {indices.map((idx) => (
                  <option key={idx.symbol} value={idx.symbol}>
                    {idx.name} ({idx.symbol})
                  </option>
                ))}
              </select>
            </div>

            {/* Expiry selector */}
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <label className="text-xs text-slate-400 font-medium uppercase">Expiry:</label>
              <select
                value={selectedExpiry}
                onChange={(e) => setSelectedExpiry(e.target.value)}
                className="bg-slate-950 border border-slate-750 text-slate-100 text-xs font-bold font-mono rounded-lg px-3 py-1.5 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {expiries.map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
            </div>

            {/* Strike Filter buttons */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
              <span className="text-[11px] text-slate-400 px-2 font-medium">Strikes:</span>
              {(['10', '15', '25', 'all'] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={() => setStrikeFilter(opt)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium transition-colors ${
                    strikeFilter === opt
                      ? 'bg-blue-600 text-white font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt === 'all' ? 'All' : `±${opt}`}
                </button>
              ))}
            </div>

            {/* Search strike input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Find strike (e.g. 23800)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:border-blue-500 w-44"
              />
            </div>
          </div>

          {/* Market Stats Ribbon */}
          <div className="flex items-center gap-4 text-xs font-mono">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Spot:</span>
              <span className="font-bold text-slate-100">
                ₹{spot.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">PCR:</span>
              <span
                className={`font-bold px-1.5 py-0.5 rounded ${
                  pcr >= 1 ? 'bg-emerald-950/50 text-emerald-400' : 'bg-rose-950/50 text-rose-400'
                }`}
              >
                {pcr.toFixed(2)}
              </span>
            </div>

            {/* Market Session Status Indicator */}
            <div
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono border ${
                isMarketOpen
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-950/40 border-amber-500/30 text-amber-300'
              }`}
              title={marketSession.message}
            >
              {isMarketOpen ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Live (9:00 - 15:30)</span>
                </>
              ) : (
                <>
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>Closed (Session Ended)</span>
                </>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-3">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span className="text-slate-400">Total Call OI:</span>
                <span className="text-slate-200">
                  {((optionChain?.total_call_oi || 0) / 100000).toFixed(1)}L
                </span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                <span className="text-slate-400">Total Put OI:</span>
                <span className="text-slate-200">
                  {((optionChain?.total_put_oi || 0) / 100000).toFixed(1)}L
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Option Chain Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse select-none">
            <thead>
              {/* Super Header */}
              <tr className="border-b border-slate-800 bg-slate-950/80 text-center font-bold tracking-wider uppercase text-[11px]">
                <th colSpan={7} className="py-2.5 px-4 text-emerald-400 bg-emerald-950/15 border-r border-slate-800">
                  CALLS (CE)
                </th>
                <th className="py-2.5 px-3 text-amber-400 bg-amber-950/20 border-r border-slate-800">
                  STRIKE
                </th>
                <th colSpan={7} className="py-2.5 px-4 text-rose-400 bg-rose-950/15">
                  PUTS (PE)
                </th>
              </tr>

              {/* Column Headers */}
              <tr className="border-b border-slate-800 bg-slate-950 text-slate-400 font-mono text-[10px] uppercase">
                {/* Calls */}
                <th className="py-2 px-2 text-right">OI</th>
                <th className="py-2 px-2 text-right">Chg OI</th>
                <th className="py-2 px-2 text-right">Vol</th>
                <th className="py-2 px-2 text-right">IV%</th>
                <th className="py-2 px-3 text-right text-slate-200 font-bold">LTP (₹)</th>
                <th className="py-2 px-2 text-center">B / S</th>
                <th className="py-2 px-2 text-right border-r border-slate-800 text-[9px] text-slate-500">Spread</th>

                {/* Strike */}
                <th className="py-2 px-3 text-center text-slate-200 font-bold border-r border-slate-800 bg-slate-900/50">
                  STRIKE
                </th>

                {/* Puts */}
                <th className="py-2 px-2 text-left text-[9px] text-slate-500">Spread</th>
                <th className="py-2 px-2 text-center">B / S</th>
                <th className="py-2 px-3 text-left text-slate-200 font-bold">LTP (₹)</th>
                <th className="py-2 px-2 text-left">IV%</th>
                <th className="py-2 px-2 text-left">Vol</th>
                <th className="py-2 px-2 text-left">Chg OI</th>
                <th className="py-2 px-2 text-left">OI</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
              {filteredStrikes.map((s) => {
                const strikeVal = s.strikePrice;
                const isAtm = s.is_atm || strikeVal === atm;
                const ce = s.CE;
                const pe = s.PE;

                // Moneyness shading: CE ITM if strike < spot, PE ITM if strike > spot
                const ceItm = spot > 0 && strikeVal < spot;
                const peItm = spot > 0 && strikeVal > spot;

                return (
                  <tr
                    key={strikeVal}
                    className={`transition-colors hover:bg-blue-950/20 group ${
                      isAtm ? 'bg-amber-500/10' : ''
                    }`}
                  >
                    {/* CALLS (CE) */}
                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-2 text-right cursor-pointer ${
                        ceItm ? 'bg-amber-950/20 font-medium text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {ce.openInterest.toLocaleString('en-IN')}
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-2 text-right cursor-pointer ${
                        ceItm ? 'bg-amber-950/20' : ''
                      } ${ce.changeinOpenInterest >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                    >
                      {ce.changeinOpenInterest > 0 ? '+' : ''}
                      {ce.changeinOpenInterest.toLocaleString('en-IN')}
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-2 text-right text-slate-400 cursor-pointer ${
                        ceItm ? 'bg-amber-950/20' : ''
                      }`}
                    >
                      {ce.totalTradedVolume.toLocaleString('en-IN')}
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-2 text-right text-slate-400 cursor-pointer ${
                        ceItm ? 'bg-amber-950/20' : ''
                      }`}
                    >
                      {ce.impliedVolatility > 0 ? `${ce.impliedVolatility}%` : '-'}
                    </td>

                    {/* CE LTP */}
                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-3 text-right font-bold cursor-pointer transition-colors ${
                        ceItm ? 'bg-amber-950/25 text-amber-200' : 'text-emerald-400'
                      }`}
                    >
                      <div className="flex items-center justify-end gap-1">
                        ₹{ce.lastPrice.toFixed(2)}
                      </div>
                    </td>

                    {/* CE Quick Buy & Sell Buttons */}
                    <td className={`py-2 px-2 text-center ${ceItm ? 'bg-amber-950/20' : ''}`}>
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={(e) => handleQuickOrder(e, s, 'CE', 'BUY')}
                          title={`BUY ${strikeVal} CE @ ₹${ce.lastPrice}`}
                          className="w-5 h-5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] flex items-center justify-center transition-transform hover:scale-110 shadow-sm"
                        >
                          B
                        </button>
                        <button
                          onClick={(e) => handleQuickOrder(e, s, 'CE', 'SELL')}
                          title={`SELL ${strikeVal} CE @ ₹${ce.lastPrice}`}
                          className="w-5 h-5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] flex items-center justify-center transition-transform hover:scale-110 shadow-sm"
                        >
                          S
                        </button>
                      </div>
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-2 text-right text-[10px] text-slate-500 border-r border-slate-800 cursor-pointer ${
                        ceItm ? 'bg-amber-950/20' : ''
                      }`}
                    >
                      {ce.buyPrice > 0 ? `${ce.buyPrice}/${ce.sellPrice}` : '-'}
                    </td>

                    {/* CENTER: STRIKE PRICE */}
                    <td
                      onClick={() => handleRowClick(s, 'CE')}
                      className={`py-2 px-3 text-center font-bold border-r border-slate-800 cursor-pointer ${
                        isAtm
                          ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50'
                          : 'bg-slate-950/60 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span>{strikeVal}</span>
                        {isAtm && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500 text-slate-950 font-extrabold uppercase">
                            ATM
                          </span>
                        )}
                      </div>
                    </td>

                    {/* PUTS (PE) */}
                    <td
                      onClick={() => handleRowClick(s, 'PE')}
                      className={`py-2 px-2 text-left text-[10px] text-slate-500 cursor-pointer ${
                        peItm ? 'bg-amber-950/20' : ''
                      }`}
                    >
                      {pe.buyPrice > 0 ? `${pe.buyPrice}/${pe.sellPrice}` : '-'}
                    </td>

                    {/* PE Quick Buy & Sell Buttons */}
                    <td className={`py-2 px-2 text-center ${peItm ? 'bg-amber-950/20' : ''}`}>
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={(e) => handleQuickOrder(e, s, 'PE', 'BUY')}
                          title={`BUY ${strikeVal} PE @ ₹${pe.lastPrice}`}
                          className="w-5 h-5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] flex items-center justify-center transition-transform hover:scale-110 shadow-sm"
                        >
                          B
                        </button>
                        <button
                          onClick={(e) => handleQuickOrder(e, s, 'PE', 'SELL')}
                          title={`SELL ${strikeVal} PE @ ₹${pe.lastPrice}`}
                          className="w-5 h-5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] flex items-center justify-center transition-transform hover:scale-110 shadow-sm"
                        >
                          S
                        </button>
                      </div>
                    </td>

                    {/* PE LTP */}
                    <td
                      onClick={() => handleRowClick(s, 'PE')}
                      className={`py-2 px-3 text-left font-bold cursor-pointer transition-colors ${
                        peItm ? 'bg-amber-950/25 text-amber-200' : 'text-rose-400'
                      }`}
                    >
                      <div className="flex items-center justify-start gap-1">
                        ₹{pe.lastPrice.toFixed(2)}
                      </div>
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'PE')}
                      className={`py-2 px-2 text-left text-slate-400 cursor-pointer ${
                        peItm ? 'bg-amber-950/20' : ''
                      }`}
                    >
                      {pe.impliedVolatility > 0 ? `${pe.impliedVolatility}%` : '-'}
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'PE')}
                      className={`py-2 px-2 text-left text-slate-400 cursor-pointer ${
                        peItm ? 'bg-amber-950/20' : ''
                      }`}
                    >
                      {pe.totalTradedVolume.toLocaleString('en-IN')}
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'PE')}
                      className={`py-2 px-2 text-left cursor-pointer ${
                        peItm ? 'bg-amber-950/20' : ''
                      } ${pe.changeinOpenInterest >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                    >
                      {pe.changeinOpenInterest > 0 ? '+' : ''}
                      {pe.changeinOpenInterest.toLocaleString('en-IN')}
                    </td>

                    <td
                      onClick={() => handleRowClick(s, 'PE')}
                      className={`py-2 px-2 text-left cursor-pointer ${
                        peItm ? 'bg-amber-950/20 font-medium text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {pe.openInterest.toLocaleString('en-IN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Legend / Tip */}
        <div className="bg-slate-950 px-4 py-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-950/50 border border-amber-600/50 inline-block"></span>
              In-The-Money (ITM) Strikes
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span>
              At-The-Money (ATM)
            </span>
            <span className="text-slate-400">
              💡 Tip: Click any row or contract to open its <b>Interactive Financial Chart & Order View</b>.
            </span>
          </div>

          <div className="font-mono text-slate-500">
            {filteredStrikes.length} strikes displayed
          </div>
        </div>
      </div>
    </div>
  );
};

