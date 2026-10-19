export type OptionType = 'CE' | 'PE';
export type OrderSide = 'BUY' | 'SELL';

export interface OptionContract {
  lastPrice: number;
  openInterest: number;
  changeinOpenInterest: number;
  impliedVolatility: number;
  totalTradedVolume: number;
  buyPrice: number;
  sellPrice: number;
  buyQty: number;
  sellQty: number;
  is_itm: boolean;
}

export interface StrikeRow {
  strikePrice: number;
  is_atm: boolean;
  CE: OptionContract;
  PE: OptionContract;
}

export interface OptionChainData {
  symbol: string;
  spot_price: number;
  atm_strike: number;
  expiry_date: string;
  all_expiries: string[];
  pcr: number;
  total_call_oi: number;
  total_put_oi: number;
  total_call_volume: number;
  total_put_volume: number;
  strikes_count: number;
  strikes: StrikeRow[];
  timestamp?: number;
  formatted_time?: string;
  is_market_open?: boolean;
  market_status?: 'OPEN' | 'CLOSED';
}

export interface MarketSessionInfo {
  isOpen: boolean;
  status: 'OPEN' | 'CLOSED';
  statusText: string;
  badgeText: string;
  timeIST: string;
  sessionHours: string;
  message: string;
}

export interface Position {
  id: string;
  symbol: string;
  expiry: string;
  strike: number;
  option_type: OptionType;
  side: OrderSide;
  quantity: number;
  avg_price: number;
  current_ltp: number;
  entry_time: string;
  stop_loss?: number | null;
  target?: number | null;
  unrealized_pnl: number;
  pnl_pct: number;
  current_value: number;
}

export interface ChargesBreakdown {
  premium_value: number;
  brokerage: number;
  stt: number;
  exchange_txn: number;
  sebi_turnover: number;
  stamp_duty: number;
  gst: number;
  total: number;
}

export interface OrderRecord {
  order_id: string;
  timestamp: string;
  symbol: string;
  expiry: string;
  strike: number;
  option_type: OptionType;
  side: OrderSide;
  quantity: number;
  price: number;
  total_value: number;
  stop_loss?: number | null;
  target?: number | null;
  charges?: number;
  charges_breakdown?: ChargesBreakdown;
  brokerage?: number;
  stt?: number;
  exchange_txn?: number;
  sebi_turnover?: number;
  stamp_duty?: number;
  gst?: number;
  action: string;
  status: string;
  exit_reason?: string;
}

export interface TradeRecord {
  trade_id: string;
  symbol: string;
  expiry: string;
  strike: number;
  option_type: OptionType;
  side: OrderSide;
  quantity: number;
  entry_price: number;
  exit_price: number;
  entry_time: string;
  exit_time: string;
  gross_pnl?: number;
  charges?: number;
  charges_breakdown?: ChargesBreakdown;
  pnl: number;
  pnl_pct: number;
  exit_reason?: string;
}

export interface AccountSettings {
  initial_balance: number;
  cash_balance: number;
  brokerage_per_order: number;
  tax_per_order?: number;
  total_charges: number;
  statutory_rules?: {
    stt_sell_percent: number;
    exchange_txn_percent: number;
    sebi_turnover_percent: number;
    stamp_duty_buy_percent: number;
    gst_rate_percent: number;
  };
}

export interface AccountPortfolio {
  initial_balance: number;
  cash_balance: number;
  used_margin: number;
  available_margin: number;
  realized_pnl: number;
  unrealized_pnl: number;
  total_pnl: number;
  total_pnl_pct: number;
  portfolio_value: number;
  brokerage_per_order?: number;
  tax_per_order?: number;
  total_charges?: number;
  positions_count: number;
  positions: Position[];
  orders: OrderRecord[];
  trades: TradeRecord[];
}

export interface IndexInfo {
  symbol: string;
  name: string;
  lot_size: number;
}

export interface CandleData {
  date: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema20?: number;
  ema50?: number;
}

/**
 * Calculates statutory regulatory charges and brokerage for an individual options order based on premium value:
 * - Segment: Equity_Options (INR)
 * - Calculation Basis: Premium Value (Option Price × Quantity)
 * - Brokerage: Flat per executed order (customizable variable, default ₹20)
 * - STT: 0.15% on Sell-side premium value strictly (0% on buy)
 * - Exchange Transaction Charges (NSE): 0.03553% on both legs
 * - SEBI Turnover: 0.0001% on both legs (₹10 / Crore)
 * - Stamp Duty: 0.003% on Buy-side premium value strictly (₹300 / Crore)
 * - GST: 18.0% on (Brokerage + Exchange Txn + SEBI Turnover)
 */
export function calculateOrderCharges(
  side: OrderSide,
  price: number,
  quantity: number,
  brokeragePerOrder = 20
): ChargesBreakdown {
  const premium = Math.round(Math.max(0, price) * Math.max(1, quantity) * 100) / 100;
  const bRate = Math.max(0, brokeragePerOrder);
  const sideUpper = side.toUpperCase();

  // STT: 0.15% on Sell side only
  const stt = sideUpper === 'SELL' ? Math.round(premium * 0.0015 * 100) / 100 : 0.0;
  // Exchange Txn (NSE): 0.03553% on both legs
  const exchangeTxn = Math.round(premium * 0.0003553 * 100) / 100;
  // SEBI Turnover: 0.0001% (₹10 / Crore) on both legs
  const sebiTurnover = Math.round(premium * 0.000001 * 10000) / 10000;
  // Stamp duty: 0.003% (₹300 / Crore) on Buy side only
  const stampDuty = sideUpper === 'BUY' ? Math.round(premium * 0.00003 * 100) / 100 : 0.0;
  // GST: 18% on (Brokerage + Exchange + SEBI)
  const gstBase = bRate + exchangeTxn + sebiTurnover;
  const gst = Math.round(gstBase * 0.18 * 100) / 100;

  const total =
    Math.round(
      (bRate + stt + exchangeTxn + Math.round(sebiTurnover * 100) / 100 + stampDuty + gst) * 100
    ) / 100;

  return {
    premium_value: premium,
    brokerage: Math.round(bRate * 100) / 100,
    stt,
    exchange_txn: exchangeTxn,
    sebi_turnover: Math.round(sebiTurnover * 100) / 100,
    stamp_duty: stampDuty,
    gst,
    total,
  };
}
