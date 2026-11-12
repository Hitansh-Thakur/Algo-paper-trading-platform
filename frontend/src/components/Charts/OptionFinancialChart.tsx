import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  ChartCanvas,
  Chart,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  OHLCTooltip,
  MovingAverageTooltip,
  XAxis,
  YAxis,
  CrossHairCursor,
  MouseCoordinateX,
  MouseCoordinateY,
  discontinuousTimeScaleProviderBuilder,
} from 'react-financial-charts';
import { format } from 'd3-format';
import { timeFormat } from 'd3-time-format';
import { CandleData } from '../../types/trading';

interface OptionFinancialChartProps {
  data: CandleData[];
  symbol: string;
  strike: number;
  optionType: 'CE' | 'PE';
  expiry: string;
  height?: number;
}

const priceFormat = format('.2f');
const volumeFormat = format('.2s');
const timeFormatter = timeFormat('%H:%M');
const dateTimeFormatter = timeFormat('%b %d, %H:%M');

export const OptionFinancialChart: React.FC<OptionFinancialChartProps> = ({
  data,
  symbol,
  strike,
  optionType,
  expiry,
  height = 480,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(800);

  // Measure container width responsively
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 100) {
          setContainerWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    observer.observe(containerRef.current);
    setContainerWidth(Math.floor(containerRef.current.clientWidth) || 800);

    return () => observer.disconnect();
  }, []);

  // Prepare scale provider
  const { chartData, xScale, xAccessor, displayXAccessor } = useMemo(() => {
    if (!data || data.length === 0) {
      return { chartData: [], xScale: null, xAccessor: null, displayXAccessor: null };
    }

    const scaleProvider = discontinuousTimeScaleProviderBuilder().inputDateAccessor(
      (d: CandleData) => new Date(d.date)
    );
    const { data: calculatedData, xScale, xAccessor, displayXAccessor } = scaleProvider(data);

    return {
      chartData: calculatedData,
      xScale,
      xAccessor,
      displayXAccessor,
    };
  }, [data]);

  if (!chartData || chartData.length === 0 || !xScale) {
    return (
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full flex items-center justify-center bg-slate-900/50 rounded-xl border border-slate-800 text-slate-400 font-mono text-sm"
      >
        <div className="flex flex-col items-center gap-2">
          <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading financial chart data for {symbol} {strike} {optionType}...</span>
        </div>
      </div>
    );
  }

  const margin = { left: 16, right: 64, top: 28, bottom: 28 };
  const mainHeight = Math.floor(height * 0.7) - margin.top;
  const volumeHeight = Math.floor(height * 0.3) - margin.bottom;

  // X-extents (show last 60 candles by default)
  const maxIdx = xAccessor(chartData[chartData.length - 1]);
  const minIdx = xAccessor(chartData[Math.max(0, chartData.length - 60)]);
  const xExtents = [minIdx, maxIdx];

  return (
    <div
      ref={containerRef}
      className="relative w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-800/80 shadow-2xl p-2 select-none"
    >
      <div className="absolute top-3 left-4 z-10 flex items-center gap-3 text-xs font-mono">
        <span className="font-semibold text-slate-200">
          {symbol} {strike} {optionType} ({expiry})
        </span>
        <span className="flex items-center gap-1.5 text-sky-400">
          <span className="w-2 h-2 rounded-full bg-sky-400"></span>
          EMA 20
        </span>
        <span className="flex items-center gap-1.5 text-amber-400">
          <span className="w-2 h-2 rounded-full bg-amber-400"></span>
          EMA 50
        </span>
      </div>

      <ChartCanvas
        height={height}
        ratio={window.devicePixelRatio || 1}
        width={containerWidth}
        margin={margin}
        data={chartData}
        displayXAccessor={displayXAccessor}
        seriesName={`${symbol}_${strike}_${optionType}`}
        xScale={xScale}
        xAccessor={xAccessor}
        xExtents={xExtents}
      >
        {/* Main Candlestick Chart */}
        <Chart
          id={1}
          height={mainHeight}
          yExtents={(d: CandleData) => [
            Math.max(0, Math.min(d.low, d.ema20 || d.low, d.ema50 || d.low) * 0.98),
            Math.max(d.high, d.ema20 || d.high, d.ema50 || d.high) * 1.02,
          ]}
        >
          <YAxis
            axisAt="right"
            orient="right"
            ticks={6}
            tickFormat={priceFormat}
            tickStroke="#64748b"
            stroke="#334155"
          />

          <MouseCoordinateY
            at="right"
            orient="right"
            displayFormat={priceFormat}
            fill="#1e293b"
            stroke="#475569"
            textFill="#f8fafc"
          />

          {/* Candlestick series */}
          <CandlestickSeries
            fill={(d: CandleData) => (d.close >= d.open ? '#10b981' : '#ef4444')}
            stroke={(d: CandleData) => (d.close >= d.open ? '#10b981' : '#ef4444')}
            wickStroke={(d: CandleData) => (d.close >= d.open ? '#10b981' : '#ef4444')}
            opacity={0.9}
          />

          {/* EMA 20 & 50 */}
          <LineSeries yAccessor={(d: CandleData) => d.ema20} strokeStyle="#38bdf8" strokeWidth={1.5} />
          <LineSeries yAccessor={(d: CandleData) => d.ema50} strokeStyle="#f59e0b" strokeWidth={1.5} />

          <OHLCTooltip
            origin={[-8, -12]}
            textFill="#cbd5e1"
            labelFill="#64748b"
            ohlcFormat={(val: number) => `₹${priceFormat(val)}`}
          />

          <MovingAverageTooltip
            origin={[-8, 8]}
            options={[
              {
                yAccessor: (d: CandleData) => d.ema20,
                type: 'EMA',
                stroke: '#38bdf8',
                windowSize: 20,
              },
              {
                yAccessor: (d: CandleData) => d.ema50,
                type: 'EMA',
                stroke: '#f59e0b',
                windowSize: 50,
              },
            ]}
          />
        </Chart>

        {/* Volume Chart */}
        <Chart
          id={2}
          origin={[0, mainHeight + 10]}
          height={volumeHeight}
          yExtents={(d: CandleData) => [0, d.volume * 1.2]}
        >
          <XAxis
            axisAt="bottom"
            orient="bottom"
            ticks={6}
            tickFormat={timeFormatter}
            tickStroke="#64748b"
            stroke="#334155"
          />

          <YAxis
            axisAt="right"
            orient="right"
            ticks={3}
            tickFormat={volumeFormat}
            tickStroke="#64748b"
            stroke="#334155"
          />

          <MouseCoordinateX
            at="bottom"
            orient="bottom"
            displayFormat={dateTimeFormatter}
            fill="#1e293b"
            stroke="#475569"
            textFill="#f8fafc"
          />

          <MouseCoordinateY
            at="right"
            orient="right"
            displayFormat={volumeFormat}
            fill="#1e293b"
            stroke="#475569"
            textFill="#f8fafc"
          />

          <BarSeries
            yAccessor={(d: CandleData) => d.volume}
            fill={(d: CandleData) =>
              d.close >= d.open ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.45)'
            }
          />
        </Chart>

        <CrossHairCursor strokeStyle="#94a3b8" strokeDasharray="ShortDot" />
      </ChartCanvas>
    </div>
  );
};

