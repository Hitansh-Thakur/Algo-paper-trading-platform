export interface BacktestStrategy {
  id: string;
  name: string;
  category: 'Options Selling' | 'Options Buying' | 'Technical Indicator' | string;
  description: string;
  default_params: Record<string, any>;
}

export interface EquityCurvePoint {
  date: string;
  portfolio_value: number;
  benchmark_value: number;
  drawdown_pct: number;
}

export interface BacktestTrade {
  trade_id: string;
  strategy: string;
  symbol?: string;
  expiry?: string;
  entry_date: string;
  exit_date: string;
  strike: string | number;
  entry_spot: number;
  exit_spot: number;
  entry_premium: number;
  exit_premium: number;
  quantity: number;
  gross_pnl: number;
  charges: number;
  net_pnl: number;
  pnl_pct: number;
  exit_reason: string;
  required_capital?: number;
  balance_after_trade?: number;
}

export interface BacktestResults {
  initial_capital: number;
  final_capital: number;
  total_pnl: number;
  total_pnl_pct: number;
  cagr_pct: number;
  benchmark_pnl: number;
  benchmark_pct: number;
  total_trades: number;
  skipped_trades_count?: number;
  winning_trades_count: number;
  losing_trades_count: number;
  win_rate_pct: number;
  profit_factor: number;
  max_drawdown_amount: number;
  max_drawdown_pct: number;
  sharpe_ratio: number;
  avg_win: number;
  avg_loss: number;
  total_charges: number;
  start_date: string;
  end_date: string;
  total_sessions: number;
  equity_curve: EquityCurvePoint[];
  trades: BacktestTrade[];
}

export interface CacheStatus {
  is_cached: boolean;
  total_records: number;
  start_date?: string;
  end_date?: string;
  last_updated?: string;
  error?: string;
}

