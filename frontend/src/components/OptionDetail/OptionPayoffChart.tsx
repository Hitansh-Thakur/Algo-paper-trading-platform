import React, { useState, useMemo } from 'react';
import { OptionType, OrderSide, calculateOrderCharges } from '../../types/trading';
import {
  Calendar,
  TrendingUp,
  TrendingDown,
  Info,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Zap,
} from 'lucide-react';

interface OptionPayoffChartProps {
  symbol: string;
  strike: number;
  optionType: OptionType;
  expiry: string;
  currentSpot: number;
  currentLtp: number;
  iv?: number;
  side: OrderSide;
  quantity: number;
  lotSize: number;
  brokerage?: number;
  tax?: number;
}

// -------------------------------------------------------------
// Black-Scholes Pricing & Cumulative Normal Math
// -------------------------------------------------------------
function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + p * absX);
  const erf = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);

  return 0.5 * (1.0 + sign * erf);
}

function blackScholesPrice(
  spot: number,
  strike: number,
  tauYears: number,
  r: number,
  sigma: number,
  isCall: boolean
): number {
  if (tauYears <= 0.0005) {
    return isCall ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  }
  const s = Math.max(0.1, spot);
  const k = Math.max(0.1, strike);
  const d1 = (Math.log(s / k) + (r + (sigma * sigma) / 2) * tauYears) / (sigma * Math.sqrt(tauYears));
  const d2 = d1 - sigma * Math.sqrt(tauYears);

  if (isCall) {
    return Math.max(0, s * normalCdf(d1) - k * Math.exp(-r * tauYears) * normalCdf(d2));
  } else {
    return Math.max(0, k * Math.exp(-r * tauYears) * normalCdf(-d2) - s * normalCdf(-d1));
  }
}

// Parse string like '09-Nov-2026'
function parseExpiryDate(expiryStr: string): Date {
  try {
    const parts = expiryStr.split('-');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      const month = monthNames.indexOf(parts[1].toLowerCase());
      const year = parseInt(parts[2], 10);
      if (month !== -1) {
        return new Date(year, month, day, 15, 30);
      }
    }
  } catch {
    // ignore
  }
  return new Date(Date.now() + 5 * 24 * 3600 * 1000);
}

export const OptionPayoffChart: React.FC<OptionPayoffChartProps> = ({
  symbol,
  strike,
  optionType,
  expiry,
  currentSpot,
  currentLtp,
  iv = 14.5,
  side: initialSide,
  quantity,
  lotSize,
  brokerage = 20,
  tax = 10,
}) => {
  const [activeSide, setActiveSide] = useState<OrderSide>(initialSide);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [hoverSpot, setHoverSpot] = useState<number | null>(null);

  const isCall = optionType === 'CE';
  const isBuy = activeSide === 'BUY';
  const sigma = Math.max(0.05, (iv || 14.5) / 100);
  const r = 0.07; // 7% annual risk-free rate

  // Calculate realistic round-trip statutory charges based on order premium value
  const entryLegCharges = calculateOrderCharges(activeSide, currentLtp, quantity, brokerage).total;
  const exitLegCharges = calculateOrderCharges(activeSide === 'BUY' ? 'SELL' : 'BUY', currentLtp, quantity, brokerage).total;
  const roundTripCharges = Math.round((entryLegCharges + exitLegCharges) * 100) / 100;

  // Calculate day list from Today to Expiry
  const { daysList, totalDays } = useMemo(() => {
    const now = new Date();
    const expDate = parseExpiryDate(expiry);
    const msDiff = expDate.getTime() - now.getTime();
    const days = Math.max(1, Math.min(30, Math.ceil(msDiff / (1000 * 3600 * 24))));

    const list: { label: string; date: Date; daysRemaining: number }[] = [];
    for (let i = 0; i <= days; i++) {
      const d = new Date(now.getTime() + i * 24 * 3600 * 1000);
      const label =
        i === 0
          ? 'Today (T+0)'
          : i === days
          ? `Expiry (${d.getDate()} ${d.toLocaleString('default', { month: 'short' })})`
          : `T+${i} (${d.getDate()} ${d.toLocaleString('default', { month: 'short' })})`;

      list.push({
        label,
        date: d,
        daysRemaining: Math.max(0, days - i),
      });
    }

    return { daysList: list, totalDays: days };
  }, [expiry]);

  const activeDay = daysList[Math.min(selectedDayIdx, daysList.length - 1)] || daysList[0];
  const targetTau = activeDay.daysRemaining / 365.0;

  // Max Profit, Max Loss, Breakeven at Expiry
  const premiumPaidPerUnit = currentLtp;
  const totalPremium = premiumPaidPerUnit * quantity;

  const { maxProfitText, maxLossText, breakevenPoint, riskRewardRatio, popEstimate } = useMemo(() => {
    let be = isCall ? strike + premiumPaidPerUnit : strike - premiumPaidPerUnit;
    let maxProfit = '';
    let maxLoss = '';

    if (isBuy) {
      if (isCall) {
        maxProfit = 'Unlimited';
        maxLoss = `₹${(totalPremium + roundTripCharges).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
      } else {
        const potential = Math.max(0, (strike - premiumPaidPerUnit) * quantity - roundTripCharges);
        maxProfit = `₹${potential.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
        maxLoss = `₹${(totalPremium + roundTripCharges).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
      }
    } else {
      // Option Seller (Writer)
      const maxGain = Math.max(0, totalPremium - roundTripCharges);
      maxProfit = `₹${maxGain.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
      maxLoss = 'Unlimited';
    }

    // Probability of Profit estimate based on distance to breakeven
    const distToBreakeven = (be - currentSpot) / (currentSpot * (sigma * Math.sqrt(totalDays / 365)) || 1);
    const pop = isBuy
      ? isCall
        ? (1 - normalCdf(distToBreakeven)) * 100
        : normalCdf(distToBreakeven) * 100
      : isCall
      ? normalCdf(distToBreakeven) * 100
      : (1 - normalCdf(distToBreakeven)) * 100;

    return {
      maxProfitText: maxProfit,
      maxLossText: maxLoss,
      breakevenPoint: be,
      riskRewardRatio: isBuy ? 'Defined / High' : 'High Risk',
      popEstimate: Math.max(5, Math.min(95, Math.round(pop))),
    };
  }, [isBuy, isCall, strike, premiumPaidPerUnit, totalPremium, quantity, roundTripCharges, currentSpot, sigma, totalDays]);

  // Generate Spot points for Payoff curves (-4% to +4% around spot)
  const chartPoints = useMemo(() => {
    const rangePct = 0.04;
    const minSpot = currentSpot * (1 - rangePct);
    const maxSpot = currentSpot * (1 + rangePct);
    const steps = 60;
    const stepSize = (maxSpot - minSpot) / steps;

    const points: {
      spot: number;
      expiryPnl: number;
      targetPnl: number;
    }[] = [];

    for (let i = 0; i <= steps; i++) {
      const s = minSpot + i * stepSize;

      // Expiry Payoff
      let expOptionVal = isCall ? Math.max(0, s - strike) : Math.max(0, strike - s);
      let expPnl = isBuy
        ? (expOptionVal - premiumPaidPerUnit) * quantity - roundTripCharges
        : (premiumPaidPerUnit - expOptionVal) * quantity - roundTripCharges;

      // Target Day Payoff (Black Scholes)
      let targetOptionVal = blackScholesPrice(s, strike, targetTau, r, sigma, isCall);
      let targetPnl = isBuy
        ? (targetOptionVal - premiumPaidPerUnit) * quantity - roundTripCharges
        : (premiumPaidPerUnit - targetOptionVal) * quantity - roundTripCharges;

      points.push({
        spot: s,
        expiryPnl: expPnl,
        targetPnl,
      });
    }

    return points;
  }, [currentSpot, strike, isCall, isBuy, premiumPaidPerUnit, quantity, roundTripCharges, targetTau, r, sigma]);

  // Coordinate scales for SVG plotting
  const svgWidth = 800;
  const svgHeight = 280;
  const padding = { left: 55, right: 30, top: 25, bottom: 35 };

  const plotWidth = svgWidth - padding.left - padding.right;
  const plotHeight = svgHeight - padding.top - padding.bottom;

  const minSpot = chartPoints[0]?.spot || currentSpot * 0.96;
  const maxSpot = chartPoints[chartPoints.length - 1]?.spot || currentSpot * 1.04;

  const allPnls = chartPoints.flatMap((p) => [p.expiryPnl, p.targetPnl]);
  const rawMinPnl = Math.min(...allPnls);
  const rawMaxPnl = Math.max(...allPnls);
  const absBound = Math.max(Math.abs(rawMinPnl), Math.abs(rawMaxPnl), 1000) * 1.15;
  const minPnl = -absBound;
  const maxPnl = absBound;

  const getX = (spotVal: number) =>
    padding.left + ((spotVal - minSpot) / (maxSpot - minSpot)) * plotWidth;

  const getY = (pnlVal: number) =>
    padding.top + plotHeight - ((pnlVal - minPnl) / (maxPnl - minPnl)) * plotHeight;

  // Path strings
  const zeroY = getY(0);

  const expiryPath = useMemo(() => {
    return chartPoints.reduce((acc, p, idx) => {
      const x = getX(p.spot);
      const y = getY(p.expiryPnl);
      return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
    }, '');
  }, [chartPoints, getX, getY]);

  const targetPath = useMemo(() => {
    return chartPoints.reduce((acc, p, idx) => {
      const x = getX(p.spot);
      const y = getY(p.targetPnl);
      return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
    }, '');
  }, [chartPoints, getX, getY]);

  // Area under target curve
  const targetAreaPath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    const firstX = getX(chartPoints[0].spot);
    const lastX = getX(chartPoints[chartPoints.length - 1].spot);
    let str = `M ${firstX} ${zeroY}`;
    for (const p of chartPoints) {
      str += ` L ${getX(p.spot)} ${getY(p.targetPnl)}`;
    }
    str += ` L ${lastX} ${zeroY} Z`;
    return str;
  }, [chartPoints, getX, getY, zeroY]);

  // Hovered point metrics
  const activeHoverData = useMemo(() => {
    if (!hoverSpot) return null;
    let closest = chartPoints[0];
    let minD = Math.abs(closest.spot - hoverSpot);
    for (const p of chartPoints) {
      const d = Math.abs(p.spot - hoverSpot);
      if (d < minD) {
        minD = d;
        closest = p;
      }
    }
    return closest;
  }, [hoverSpot, chartPoints]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-white flex items-center gap-1.5">
              <span>Max Profit &amp; Loss Payoff Simulator</span>
            </h3>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
              Interactive
            </span>
          </div>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Simulate P&amp;L curve for <b>{symbol} {strike} {optionType}</b> across underlying spot prices
          </p>
        </div>

        {/* Side Toggle: Buy vs Sell */}
        <div className="flex items-center gap-2">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveSide('BUY')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all ${
                activeSide === 'BUY'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              BUY (Long)
            </button>
            <button
              type="button"
              onClick={() => setActiveSide('SELL')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all ${
                activeSide === 'SELL'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              SELL (Short)
            </button>
          </div>
        </div>
      </div>

      {/* Days to Expiry Switcher */}
      <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-blue-400" />
            <span>Target Projection Date:</span>
            <span className="text-blue-400 font-mono font-bold">{activeDay.label}</span>
            <span className="text-[11px] text-slate-500 font-mono">
              ({activeDay.daysRemaining} days left to decay)
            </span>
          </div>

          <span className="text-[10px] text-slate-500 font-mono hidden sm:inline">
            Click any day to simulate time decay (Theta)
          </span>
        </div>

        {/* Day Pills Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          {daysList.map((d, idx) => (
            <button
              key={d.label}
              type="button"
              onClick={() => setSelectedDayIdx(idx)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium whitespace-nowrap transition-all border ${
                selectedDayIdx === idx
                  ? 'bg-blue-600 border-blue-500 text-white font-bold shadow-md shadow-blue-600/30 scale-105'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Payoff Stats Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">
            Max Profit
          </span>
          <span className="text-base font-mono font-bold text-emerald-400 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            {maxProfitText}
          </span>
        </div>

        <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">
            Max Loss
          </span>
          <span className="text-base font-mono font-bold text-rose-400 flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5" />
            {maxLossText}
          </span>
        </div>

        <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">
            Breakeven Point
          </span>
          <span className="text-base font-mono font-bold text-amber-400">
            ₹{breakevenPoint.toFixed(2)}
          </span>
          <span className="text-[10px] text-slate-500 font-mono block">
            {(((breakevenPoint - currentSpot) / currentSpot) * 100).toFixed(2)}% from spot
          </span>
        </div>

        <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-800">
          <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">
            Prob. of Profit (POP)
          </span>
          <span className="text-base font-mono font-bold text-sky-400">
            ~{popEstimate}%
          </span>
          <span className="text-[10px] text-slate-500 font-mono block">
            Round-trip fee: ₹{roundTripCharges}
          </span>
        </div>
      </div>

      {/* Visual Payoff Chart SVG */}
      <div className="relative bg-slate-950 rounded-xl p-3 border border-slate-800/80 shadow-inner">
        {/* Legend */}
        <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2 px-2 flex-wrap gap-2">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-cyan-400 font-semibold">
              <span className="w-3 h-1 bg-cyan-400 rounded-full inline-block"></span>
              P&amp;L on {activeDay.label.split(' ')[0]}
            </span>
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-0.5 border-t border-dashed border-slate-400 inline-block"></span>
              P&amp;L on Expiry
            </span>
            <span className="flex items-center gap-1.5 text-amber-400">
              <span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span>
              Current Spot (₹{currentSpot.toFixed(0)})
            </span>
          </div>

          {activeHoverData && (
            <div className="flex items-center gap-3 bg-slate-900 px-3 py-1 rounded-lg border border-slate-700 text-xs">
              <span className="text-slate-300">
                Spot: <b>₹{activeHoverData.spot.toFixed(2)}</b> (
                {(((activeHoverData.spot - currentSpot) / currentSpot) * 100).toFixed(2)}%)
              </span>
              <span className="text-slate-400">•</span>
              <span className={activeHoverData.targetPnl >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                Target Day P&amp;L: {activeHoverData.targetPnl >= 0 ? '+' : ''}₹{activeHoverData.targetPnl.toFixed(2)}
              </span>
              <span className="text-slate-400">•</span>
              <span className={activeHoverData.expiryPnl >= 0 ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                Expiry: {activeHoverData.expiryPnl >= 0 ? '+' : ''}₹{activeHoverData.expiryPnl.toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {/* SVG Canvas */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto select-none"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const mouseX = e.clientX - rect.left;
              const scale = svgWidth / rect.width;
              const svgX = mouseX * scale;
              const spotVal = minSpot + ((svgX - padding.left) / plotWidth) * (maxSpot - minSpot);
              setHoverSpot(Math.max(minSpot, Math.min(maxSpot, spotVal)));
            }}
            onMouseLeave={() => setHoverSpot(null)}
          >
            {/* Gradients */}
            <defs>
              <linearGradient id="profitGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="lossGradient" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Zero Reference Line */}
            <line
              x1={padding.left}
              y1={zeroY}
              x2={svgWidth - padding.right}
              y2={zeroY}
              stroke="#475569"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <text
              x={padding.left - 8}
              y={zeroY + 4}
              fill="#94a3b8"
              fontSize={10}
              fontFamily="JetBrains Mono, monospace"
              textAnchor="end"
            >
              ₹0
            </text>

            {/* Y Axis Grid & Labels */}
            {[-absBound * 0.6, absBound * 0.6].map((level) => {
              const yPos = getY(level);
              return (
                <g key={level}>
                  <line
                    x1={padding.left}
                    y1={yPos}
                    x2={svgWidth - padding.right}
                    y2={yPos}
                    stroke="#1e293b"
                    strokeWidth={1}
                  />
                  <text
                    x={padding.left - 8}
                    y={yPos + 4}
                    fill="#64748b"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="end"
                  >
                    {level > 0 ? '+' : ''}₹{(level / 1000).toFixed(1)}k
                  </text>
                </g>
              );
            })}

            {/* X Axis Grid & Strike Marker */}
            {[-0.03, -0.015, 0, 0.015, 0.03].map((pct) => {
              const sVal = currentSpot * (1 + pct);
              const xPos = getX(sVal);
              return (
                <g key={pct}>
                  <line
                    x1={xPos}
                    y1={padding.top}
                    x2={xPos}
                    y2={svgHeight - padding.bottom}
                    stroke="#1e293b"
                    strokeWidth={1}
                  />
                  <text
                    x={xPos}
                    y={svgHeight - padding.bottom + 16}
                    fill="#64748b"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    {sVal.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {/* Breakeven Vertical Line */}
            {breakevenPoint >= minSpot && breakevenPoint <= maxSpot && (
              <g>
                <line
                  x1={getX(breakevenPoint)}
                  y1={padding.top}
                  x2={getX(breakevenPoint)}
                  y2={svgHeight - padding.bottom}
                  stroke="#f59e0b"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
                <text
                  x={getX(breakevenPoint)}
                  y={padding.top - 6}
                  fill="#f59e0b"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                  fontWeight="bold"
                >
                  BE ₹{breakevenPoint.toFixed(0)}
                </text>
              </g>
            )}

            {/* Current Spot Vertical Line */}
            <g>
              <line
                x1={getX(currentSpot)}
                y1={padding.top}
                x2={getX(currentSpot)}
                y2={svgHeight - padding.bottom}
                stroke="#38bdf8"
                strokeWidth={1.5}
              />
              <circle cx={getX(currentSpot)} cy={zeroY} r={4} fill="#38bdf8" />
              <text
                x={getX(currentSpot)}
                y={padding.top - 6}
                fill="#38bdf8"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                textAnchor="middle"
                fontWeight="bold"
              >
                Spot ₹{currentSpot.toFixed(0)}
              </text>
            </g>

            {/* Expiry Payoff Path (Dotted) */}
            <path
              d={expiryPath}
              fill="none"
              stroke="#94a3b8"
              strokeWidth={2}
              strokeDasharray="4 4"
            />

            {/* Target Day Payoff Path (Solid Glowing) */}
            <path
              d={targetPath}
              fill="none"
              stroke="#06b6d4"
              strokeWidth={3}
              className="filter drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]"
            />

            {/* Hover Cursor Marker */}
            {activeHoverData && (
              <g>
                <line
                  x1={getX(activeHoverData.spot)}
                  y1={padding.top}
                  x2={getX(activeHoverData.spot)}
                  y2={svgHeight - padding.bottom}
                  stroke="#cbd5e1"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <circle
                  cx={getX(activeHoverData.spot)}
                  cy={getY(activeHoverData.targetPnl)}
                  r={5}
                  fill="#06b6d4"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <circle
                  cx={getX(activeHoverData.spot)}
                  cy={getY(activeHoverData.expiryPnl)}
                  r={4}
                  fill="#94a3b8"
                  stroke="#ffffff"
                  strokeWidth={1}
                />
              </g>
            )}
          </svg>
        </div>

        <div className="mt-2 text-center text-[11px] text-slate-500 font-mono">
          Hover over the chart to inspect projected P&amp;L at any NIFTY 50 price. Dotted line is Expiry hockey stick; cyan curve is the chosen day's decay curve.
        </div>
      </div>
    </div>
  );
};

