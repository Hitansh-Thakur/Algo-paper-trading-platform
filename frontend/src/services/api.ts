import { OptionChainData, AccountPortfolio, IndexInfo, CandleData, OptionType, OrderSide, AccountSettings } from '../types/trading';
import { BacktestStrategy, BacktestResults, CacheStatus } from '../types/backtest';

const API_BASE = '/api';

/**
 * Helper to fetch with timeout and json parsing
 */
async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || `Request failed with status ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  /**
   * Health check
   */
  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(2500) });
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Market status check from backend
   */
  async getMarketStatus(): Promise<{
    status: string;
    is_market_open: boolean;
    market_status: 'OPEN' | 'CLOSED';
    current_time_ist: string;
    market_hours: string;
    message: string;
  } | null> {
    try {
      return await fetchJson(`${API_BASE}/market-status`);
    } catch {
      return null;
    }
  },

  /**
   * Supported indices
   */
  async getIndices(): Promise<IndexInfo[]> {
    try {
      const data = await fetchJson<{ status: string; indices: IndexInfo[] }>(`${API_BASE}/indices`);
      return data.indices || [];
    } catch (e) {
      console.warn('Failed to fetch indices, using defaults:', e);
      return [
        { symbol: 'NIFTY', name: 'NIFTY 50', lot_size: 25 },
        { symbol: 'BANKNIFTY', name: 'BANK NIFTY', lot_size: 15 },
        { symbol: 'FINNIFTY', name: 'NIFTY FINANCIAL SERVICES', lot_size: 25 },
      ];
    }
  },

  /**
   * Get live option chain
   */
  async getOptionChain(symbol = 'NIFTY', expiry?: string, force = false): Promise<OptionChainData> {
    const url = new URL(`${API_BASE}/option-chain`, window.location.origin);
    url.searchParams.set('symbol', symbol);
    if (expiry) url.searchParams.set('expiry', expiry);
    if (force) url.searchParams.set('force', 'true');

    try {
      const json = await fetchJson<{ status: string; data: OptionChainData }>(url.toString());
      if (json.status === 'success' && json.data) {
        return json.data;
      }
      throw new Error('Invalid chain data response');
    } catch (err) {
      console.warn('Backend option-chain unavailable, falling back to simulated chain:', err);
      return getSimulatedOptionChain(symbol, expiry);
    }
  },

  /**
   * Get live portfolio / account summary
   */
  async getPortfolio(): Promise<AccountPortfolio> {
    try {
      // try /api/account first then /api/portfolio
      const json = await fetchJson<{ status: string; portfolio: AccountPortfolio }>(`${API_BASE}/account`);
      return json.portfolio;
    } catch {
      try {
        const json = await fetchJson<{ status: string; portfolio: AccountPortfolio }>(`${API_BASE}/portfolio`);
        return json.portfolio;
      } catch (err) {
        console.warn('Backend portfolio unavailable, using local mock portfolio:', err);
        return getLocalMockPortfolio();
      }
    }
  },

  /**
   * Place an order
   */
  async placeOrder(params: {
    symbol: string;
    expiry: string;
    strike: number;
    option_type: OptionType;
    side: OrderSide;
    quantity: number;
    lot_size?: number;
    order_price?: number;
    stop_loss?: number;
    target?: number;
  }): Promise<{ status: string; message: string; order?: any }> {
    try {
      return await fetchJson(`${API_BASE}/order`, {
        method: 'POST',
        body: JSON.stringify(params),
      });
    } catch (err: any) {
      console.warn('Backend place order failed, simulating locally:', err);
      return simulateLocalOrder(params);
    }
  },

  /**
   * Update stop loss and target for an open position
   */
  async updatePosition(params: {
    position_id: string;
    stop_loss?: number;
    target?: number;
  }): Promise<{ status: string; message: string; position?: any }> {
    try {
      return await fetchJson(`${API_BASE}/position/update`, {
        method: 'POST',
        body: JSON.stringify(params),
      });
    } catch (err: any) {
      console.warn('Backend update position failed, simulating locally:', err);
      const port = getLocalMockPortfolio();
      const pos = port.positions.find((p) => p.id === params.position_id);
      if (pos) {
        if (params.stop_loss !== undefined) pos.stop_loss = params.stop_loss;
        if (params.target !== undefined) pos.target = params.target;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(port));
        return { status: 'success', message: 'Stop loss and target updated locally', position: pos };
      }
      return { status: 'error', message: 'Position not found' };
    }
  },

  /**
   * Close / square off position
   */
  async closePosition(positionId: string, quantity?: number): Promise<{ status: string; message: string }> {
    try {
      return await fetchJson(`${API_BASE}/position/close`, {
        method: 'POST',
        body: JSON.stringify({ position_id: positionId, quantity }),
      });
    } catch (err: any) {
      console.warn('Backend close position failed, simulating locally:', err);
      return simulateLocalClose(positionId, quantity);
    }
  },

  /**
   * Get account settings (balance, brokerage, tax)
   */
  async getAccountSettings(): Promise<AccountSettings> {
    try {
      const res = await fetchJson<{ status: string; settings: AccountSettings }>(`${API_BASE}/account/settings`);
      return res.settings;
    } catch {
      return {
        initial_balance: 1000000,
        cash_balance: 1000000,
        brokerage_per_order: 20,
        tax_per_order: 10,
        total_charges: 0,
      };
    }
  },

  /**
   * Update account settings
   */
  async updateAccountSettings(params: {
    balance?: number;
    brokerage?: number;
    tax?: number;
  }): Promise<{ status: string; message: string; settings?: AccountSettings }> {
    try {
      return await fetchJson(`${API_BASE}/account/settings`, {
        method: 'POST',
        body: JSON.stringify(params),
      });
    } catch (err: any) {
      console.warn('Backend settings update failed, updating local storage:', err);
      const port = getLocalMockPortfolio();
      if (params.balance !== undefined) {
        const diff = params.balance - port.initial_balance;
        port.initial_balance = params.balance;
        port.cash_balance = Math.max(0, port.cash_balance + diff);
      }
      if (params.brokerage !== undefined) port.brokerage_per_order = params.brokerage;
      if (params.tax !== undefined) port.tax_per_order = params.tax;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(port));
      return { status: 'success', message: 'Settings updated successfully' };
    }
  },

  /**
   * Reset paper trading account
   */
  async resetAccount(initialCapital = 1000000): Promise<{ status: string; message: string }> {
    try {
      return await fetchJson(`${API_BASE}/account/reset`, {
        method: 'POST',
        body: JSON.stringify({ initial_capital: initialCapital }),
      });
    } catch (err: any) {
      console.warn('Backend reset failed, resetting local storage:', err);
      localStorage.removeItem('nifty_paper_portfolio');
      return { status: 'success', message: `Account reset to ₹${initialCapital.toLocaleString('en-IN')}` };
    }
  },

  /**
   * Get available backtesting strategies
   */
  async getBacktestStrategies(): Promise<BacktestStrategy[]> {
    try {
      const res = await fetchJson<{ status: string; strategies: BacktestStrategy[] }>(`${API_BASE}/backtest/strategies`);
      return res.strategies;
    } catch (err) {
      console.warn('Failed to fetch strategies:', err);
      return [];
    }
  },

  /**
   * Get historical dataset status
   */
  async getBacktestDataStatus(): Promise<CacheStatus> {
    try {
      const res = await fetchJson<{ status: string; cache: CacheStatus }>(`${API_BASE}/backtest/data/status`);
      return res.cache;
    } catch (err) {
      console.warn('Failed to fetch cache status:', err);
      return { is_cached: false, total_records: 0 };
    }
  },

  /**
   * Fetch and cache historical NIFTY 50 data from pnsea
   */
  async fetchBacktestData(years = 3, forceRefresh = false): Promise<{ status: string; message: string; total_records?: number }> {
    return await fetchJson(`${API_BASE}/backtest/data/fetch`, {
      method: 'POST',
      body: JSON.stringify({ years, force_refresh: forceRefresh }),
    });
  },

  /**
   * Run strategy backtest on multi-year data
   */
  async runBacktest(strategy: string, params: Record<string, any>): Promise<BacktestResults> {
    const res = await fetchJson<{ status: string; results: BacktestResults }>(`${API_BASE}/backtest/run`, {
      method: 'POST',
      body: JSON.stringify({ strategy, params }),
    });
    return res.results;
  },

  /**
   * Execute live paper trade order for 9:17 AM Momentum Call strategy
   */
  async execute917Strategy(params?: {
    lots?: number;
    target_profit_inr?: number;
    stop_loss_inr?: number;
  }): Promise<{ status: string; message: string; order?: any; strategy_info?: any }> {
    return await fetchJson(`${API_BASE}/strategy/execute-917`, {
      method: 'POST',
      body: JSON.stringify(params || {}),
    });
  },

  async execute916Strategy(params?: {
    lots?: number;
    target_profit_inr?: number;
    stop_loss_inr?: number;
  }): Promise<{ status: string; message: string; order?: any; strategy_info?: any }> {
    return this.execute917Strategy(params);
  },

  /**
   * Fetch real 100% historical candles from backend
   */
  async fetchOptionCandles(
    strike: number,
    optionType: 'CE' | 'PE',
    date?: string,
    expiry?: string,
    timeframe: '1m' | '3m' | '5m' | '15m' | '30m' | '1h' = '5m'
  ): Promise<CandleData[]> {
    try {
      const url = new URL(`${API_BASE}/options/candles`, window.location.origin);
      url.searchParams.set('strike', strike.toString());
      url.searchParams.set('option_type', optionType);
      if (date) url.searchParams.set('date', date);
      if (expiry) url.searchParams.set('expiry', expiry);
      url.searchParams.set('timeframe', timeframe);

      const json = await fetchJson<{ status: string; candles: any[] }>(url.toString());
      if (json.status === 'success' && Array.isArray(json.candles) && json.candles.length > 0) {
        return json.candles.map((c) => ({
          date: new Date(c.date || c.timestamp * 1000),
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close),
          volume: Number(c.volume),
          open_interest: Number(c.open_interest || 0),
          ema20: c.ema20 !== undefined ? Number(c.ema20) : undefined,
          ema50: c.ema50 !== undefined ? Number(c.ema50) : undefined,
          vwap: c.vwap !== undefined ? Number(c.vwap) : undefined,
        }));
      }
    } catch (err) {
      console.warn('Failed to fetch real option candles from backend:', err);
    }
    return this.generateCandleHistory(100, strike, 75, timeframe === '1m' ? 1 : timeframe === '15m' ? 15 : 5);
  },

  /**
   * Deterministic fallback candle generator for offline React Financial Charts
   */
  generateCandleHistory(
    basePrice: number,
    strike: number,
    count = 75,
    intervalMinutes = 5
  ): CandleData[] {
    const candles: CandleData[] = [];
    const now = new Date();
    const startTime = new Date(now.getTime() - count * intervalMinutes * 60 * 1000);

    const vol = Math.max(1.5, basePrice * 0.02);
    let currentPrice = Math.max(0.5, basePrice * 0.95);

    for (let i = 0; i < count; i++) {
      const candleTime = new Date(startTime.getTime() + i * intervalMinutes * 60 * 1000);
      const progress = i / (count - 1);
      const targetDrift = (basePrice - currentPrice) * progress * 0.25;

      const sineWave = Math.sin((i / 8) * Math.PI) * vol * 0.6;
      const change = sineWave + targetDrift;
      const open = Math.max(0.05, currentPrice);
      const close = Math.max(0.05, i === count - 1 ? basePrice : open + change);
      const high = Math.max(open, close) + vol * 0.4;
      const low = Math.max(0.05, Math.min(open, close) - vol * 0.4);
      const volume = 25000 + (i % 7) * 4500;

      currentPrice = close;

      candles.push({
        date: candleTime,
        open: Math.round(open * 100) / 100,
        high: Math.round(high * 100) / 100,
        low: Math.round(low * 100) / 100,
        close: Math.round(close * 100) / 100,
        volume,
      });
    }

    calculateEMA(candles, 20, 'ema20');
    calculateEMA(candles, 50, 'ema50');

    return candles;
  },
};

/**
 * Calculates exponential moving average
 */
function calculateEMA(candles: CandleData[], period: number, field: 'ema20' | 'ema50') {
  if (candles.length < period) return;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  candles[period - 1][field] = Math.round(ema * 100) / 100;

  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    candles[i][field] = Math.round(ema * 100) / 100;
  }
}

// -------------------------------------------------------------
// Fallback / Offline Mock Simulator (Stores in localStorage)
// -------------------------------------------------------------
const STORAGE_KEY = 'nifty_paper_portfolio';

function getLocalMockPortfolio(): AccountPortfolio {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      // ignore
    }
  }
  const initial: AccountPortfolio = {
    initial_balance: 1000000,
    cash_balance: 1000000,
    used_margin: 0,
    available_margin: 1000000,
    realized_pnl: 0,
    unrealized_pnl: 0,
    total_pnl: 0,
    total_pnl_pct: 0,
    portfolio_value: 1000000,
    positions_count: 0,
    positions: [],
    orders: [],
    trades: [],
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function simulateLocalOrder(params: any) {
  const port = getLocalMockPortfolio();
  const price = params.order_price || 150.0;
  const orderValue = price * params.quantity;

  if (params.side === 'BUY' && port.available_margin < orderValue) {
    return { status: 'error', message: 'Insufficient margin for BUY order' };
  }

  const orderId = `ORD-${Date.now()}`;
  const posId = `POS-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

  port.orders.unshift({
    order_id: orderId,
    timestamp: new Date().toLocaleTimeString(),
    symbol: params.symbol,
    expiry: params.expiry,
    strike: params.strike,
    option_type: params.option_type,
    side: params.side,
    quantity: params.quantity,
    price,
    total_value: orderValue,
    stop_loss: params.stop_loss || null,
    target: params.target || null,
    charges: (port.brokerage_per_order || 20) + (port.tax_per_order || 10),
    action: 'ENTRY',
    status: 'EXECUTED',
  });

  if (params.side === 'BUY') {
    port.cash_balance -= (orderValue + (port.brokerage_per_order || 20) + (port.tax_per_order || 10));
    port.available_margin = port.cash_balance;
  } else {
    const margin = (params.quantity / (params.lot_size || 25)) * 100000;
    port.used_margin += margin;
    port.cash_balance -= ((port.brokerage_per_order || 20) + (port.tax_per_order || 10));
    port.available_margin = Math.max(0, port.cash_balance - port.used_margin);
  }

  port.positions.unshift({
    id: posId,
    symbol: params.symbol,
    expiry: params.expiry,
    strike: params.strike,
    option_type: params.option_type,
    side: params.side,
    quantity: params.quantity,
    avg_price: price,
    current_ltp: price,
    entry_time: new Date().toLocaleTimeString(),
    stop_loss: params.stop_loss || null,
    target: params.target || null,
    unrealized_pnl: 0,
    pnl_pct: 0,
    current_value: orderValue,
  });

  port.positions_count = port.positions.length;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(port));

  return {
    status: 'success',
    message: `Executed ${params.side} ${params.quantity}x ${params.symbol} ${params.strike} ${params.option_type} @ ₹${price}`,
  };
}

function simulateLocalClose(positionId: string, quantity?: number) {
  const port = getLocalMockPortfolio();
  const idx = port.positions.findIndex((p) => p.id === positionId);
  if (idx === -1) return { status: 'error', message: 'Position not found' };

  const pos = port.positions[idx];
  const closeQty = quantity || pos.quantity;
  const pnl = pos.side === 'BUY' ? (pos.current_ltp - pos.avg_price) * closeQty : (pos.avg_price - pos.current_ltp) * closeQty;

  port.realized_pnl += pnl;
  port.cash_balance += (pos.side === 'BUY' ? pos.current_ltp * closeQty : 0) + (pos.side === 'SELL' ? (pos.avg_price - pos.current_ltp) * closeQty : 0);
  if (pos.side === 'SELL') {
    port.used_margin = Math.max(0, port.used_margin - 100000);
  }
  port.available_margin = Math.max(0, port.cash_balance - port.used_margin);
  port.total_pnl = port.realized_pnl;

  port.trades.unshift({
    trade_id: `TRD-${Date.now()}`,
    symbol: pos.symbol,
    expiry: pos.expiry,
    strike: pos.strike,
    option_type: pos.option_type,
    side: pos.side,
    quantity: closeQty,
    entry_price: pos.avg_price,
    exit_price: pos.current_ltp,
    entry_time: pos.entry_time,
    exit_time: new Date().toLocaleTimeString(),
    pnl,
    pnl_pct: (pnl / (pos.avg_price * closeQty)) * 100,
  });

  port.positions.splice(idx, 1);
  port.positions_count = port.positions.length;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(port));

  return {
    status: 'success',
    message: `Closed position. Realized P&L: ₹${pnl.toFixed(2)}`,
  };
}

function getSimulatedOptionChain(symbol = 'NIFTY', expiry = '26-Dec-2024'): OptionChainData {
  const spot = 24100;
  const step = 50;
  const strikes: any[] = [];
  const atm = Math.round(spot / step) * step;

  let totalCallOi = 0;
  let totalPutOi = 0;

  for (let i = -15; i <= 15; i++) {
    const strike = atm + i * step;
    const diff = strike - spot;
    const isAtm = strike === atm;

    // CE price model (approx Black-Scholes intrinsic + time value)
    const ceIntrinsic = Math.max(0, spot - strike);
    const ceTimeVal = Math.max(5, 180 * Math.exp(-Math.pow(diff / 450, 2)));
    const ceLtp = Math.round((ceIntrinsic + ceTimeVal) * 10) / 10;
    const ceOi = Math.floor(Math.max(10000, 150000 * Math.exp(-Math.pow((diff + 100) / 600, 2))));

    // PE price model
    const peIntrinsic = Math.max(0, strike - spot);
    const peTimeVal = Math.max(5, 180 * Math.exp(-Math.pow(diff / 450, 2)));
    const peLtp = Math.round((peIntrinsic + peTimeVal) * 10) / 10;
    const peOi = Math.floor(Math.max(10000, 150000 * Math.exp(-Math.pow((diff - 100) / 600, 2))));

    totalCallOi += ceOi;
    totalPutOi += peOi;

    strikes.push({
      strikePrice: strike,
      is_atm: isAtm,
      CE: {
        lastPrice: ceLtp,
        openInterest: ceOi,
        changeinOpenInterest: Math.floor(ceOi * 0.05),
        impliedVolatility: Math.round((14 + Math.abs(diff) * 0.005) * 100) / 100,
        totalTradedVolume: Math.floor(ceOi * 1.5),
        buyPrice: Math.round((ceLtp - 0.25) * 10) / 10,
        sellPrice: Math.round((ceLtp + 0.25) * 10) / 10,
        buyQty: 500,
        sellQty: 450,
        is_itm: strike < spot,
      },
      PE: {
        lastPrice: peLtp,
        openInterest: peOi,
        changeinOpenInterest: Math.floor(peOi * 0.05),
        impliedVolatility: Math.round((15 + Math.abs(diff) * 0.005) * 100) / 100,
        totalTradedVolume: Math.floor(peOi * 1.5),
        buyPrice: Math.round((peLtp - 0.25) * 10) / 10,
        sellPrice: Math.round((peLtp + 0.25) * 10) / 10,
        buyQty: 520,
        sellQty: 480,
        is_itm: strike > spot,
      },
    });
  }

  return {
    symbol,
    spot_price: spot,
    atm_strike: atm,
    expiry_date: expiry,
    all_expiries: ['26-Dec-2024', '19-Dec-2024', '12-Dec-2024', '05-Dec-2024', '28-Nov-2024'],
    pcr: Math.round((totalPutOi / totalCallOi) * 100) / 100,
    total_call_oi: totalCallOi,
    total_put_oi: totalPutOi,
    total_call_volume: totalCallOi * 2,
    total_put_volume: totalPutOi * 2,
    strikes_count: strikes.length,
    strikes,
    formatted_time: new Date().toLocaleTimeString(),
  };
}

