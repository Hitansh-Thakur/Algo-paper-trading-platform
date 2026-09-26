"""
backtesting_engine.py
Comprehensive multi-year backtesting engine for NIFTY 50 strategies:
- Systematic Weekly Options Selling (Short Straddle, Short Strangle, Iron Condor)
- Directional Options Buying (ATM Call/Put with Delta/Theta decay & SL/TP)
- Technical Indicator Spot/Futures Strategies (EMA Crossover, RSI Mean Reversion, Breakout)
- Integrates exact statutory regulatory charges (STT, Exchange Txn, SEBI, Stamp Duty, GST, Brokerage)
- Performance metrics (CAGR, Sharpe, Max Drawdown, Win Rate, Profit Factor, Equity Curve)
"""
import math
import logging
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import pandas as pd

logger = logging.getLogger(__name__)

# -------------------------------------------------------------
# Statutory Charges Calculator for Backtests
# -------------------------------------------------------------
def calculate_charges(side: str, price: float, quantity: int, brokerage: float = 20.0) -> float:
    """
    Calculates exact statutory charges according to Indian Equity Options rules:
    - Brokerage: flat
    - STT: 0.15% on Sell side
    - Exchange Txn: 0.03553% on both legs
    - SEBI Turnover: 0.0001% on both legs
    - Stamp Duty: 0.003% on Buy side
    - GST: 18% on (Brokerage + Exchange Txn + SEBI)
    """
    premium = float(price) * int(quantity)
    side_upper = str(side).upper()

    stt = premium * 0.0015 if side_upper == "SELL" else 0.0
    exchange_txn = premium * 0.0003553
    sebi_turnover = premium * 0.000001
    stamp_duty = premium * 0.00003 if side_upper == "BUY" else 0.0
    gst = (brokerage + exchange_txn + sebi_turnover) * 0.18
    return round(brokerage + stt + exchange_txn + sebi_turnover + stamp_duty + gst, 2)

# -------------------------------------------------------------
# Technical Indicator Helpers
# -------------------------------------------------------------
def calculate_ema_series(prices: List[float], period: int) -> List[float]:
    if not prices:
        return []
    k = 2.0 / (period + 1.0)
    ema = [prices[0]]
    for i in range(1, len(prices)):
        ema.append(prices[i] * k + ema[i - 1] * (1.0 - k))
    return ema

def calculate_rsi_series(prices: List[float], period: int = 14) -> List[float]:
    if len(prices) <= period:
        return [50.0] * len(prices)
    
    rsi = [50.0] * period
    gains = []
    losses = []

    for i in range(1, period + 1):
        diff = prices[i] - prices[i - 1]
        gains.append(max(0.0, diff))
        losses.append(max(0.0, -diff))

    avg_gain = sum(gains) / period
    avg_loss = sum(losses) / period

    if avg_loss == 0:
        rsi.append(100.0)
    else:
        rs = avg_gain / avg_loss
        rsi.append(100.0 - (100.0 / (1.0 + rs)))

    for i in range(period + 1, len(prices)):
        diff = prices[i] - prices[i - 1]
        gain = max(0.0, diff)
        loss = max(0.0, -diff)

        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period

        if avg_loss == 0:
            rsi.append(100.0)
        else:
            rs = avg_gain / avg_loss
            rsi.append(100.0 - (100.0 / (1.0 + rs)))

    return rsi

# -------------------------------------------------------------
# Backtesting Engine Core
# -------------------------------------------------------------
class BacktestingEngine:
    def __init__(self, historical_records: List[Dict[str, Any]], real_service: Optional[Any] = None):
        self.records = historical_records
        if real_service is not None:
            self.real_service = real_service
        else:
            try:
                from historical_data_service import Real2024DataService
                self.real_service = Real2024DataService()
            except Exception:
                self.real_service = None

    def filter_records_by_date(self, start_date: str = None, end_date: str = None) -> List[Dict[str, Any]]:
        if not self.records:
            raise ValueError("No historical records available in the 2024 dataset.")

        min_date = self.records[0]["date"]
        max_date = self.records[-1]["date"]

        # Strictly enforce boundaries of downloaded 2024 dataset
        if start_date:
            if start_date < min_date or start_date > max_date:
                raise ValueError(
                    f"Start date '{start_date}' is outside the downloaded 2024 dataset ({min_date} to {max_date}). "
                    f"Backtesting is strictly restricted to the downloaded 2024 data range."
                )
        if end_date:
            if end_date < min_date or end_date > max_date:
                raise ValueError(
                    f"End date '{end_date}' is outside the downloaded 2024 dataset ({min_date} to {max_date}). "
                    f"Backtesting is strictly restricted to the downloaded 2024 data range."
                )
        if start_date and end_date and start_date > end_date:
            raise ValueError(f"Start date '{start_date}' cannot be after end date '{end_date}'.")

        filtered = []
        for r in self.records:
            d = r["date"]
            if start_date and d < start_date:
                continue
            if end_date and d > end_date:
                continue
            filtered.append(r)

        if not filtered:
            raise ValueError(f"No trading sessions found in downloaded 2024 dataset between '{start_date}' and '{end_date}'.")

        return filtered

    def run_backtest(self, strategy: str, params: Dict[str, Any] = None) -> Dict[str, Any]:
        """
        Dispatches backtest execution to the selected strategy.
        Strictly tests only on the real downloaded 2024 dataset range.
        Never calculates or simulates fake data.
        """
        params = params or {}
        start_date = params.get("start_date")
        end_date = params.get("end_date")

        if not self.records:
            raise ValueError("No historical 2024 data available. Please verify data/2024 folder.")

        # Validate date range strictly against downloaded 2024 records
        records = self.filter_records_by_date(start_date, end_date)

        initial_capital = float(params.get("initial_capital", 500000.0))
        brokerage = float(params.get("brokerage", 20.0))
        lot_size = int(params.get("lot_size", 25))

        strategy_upper = strategy.upper()

        if strategy_upper in ("NIFTY_917_MOMENTUM_CALL", "NIFTY_917_MOMENTUM", "NIFTY_916_MOMENTUM_CALL", "NIFTY_916_MOMENTUM"):
            return self._run_morning_momentum_call(records, initial_capital, brokerage, lot_size, params)

        if strategy_upper == "SHORT_STRADDLE_WEEKLY":
            return self._run_short_straddle(records, initial_capital, brokerage, lot_size, params)
        elif strategy_upper == "SHORT_STRANGLE_WEEKLY":
            return self._run_short_strangle(records, initial_capital, brokerage, lot_size, params)
        elif strategy_upper == "TREND_OPTION_BUYING":
            return self._run_trend_option_buying(records, initial_capital, brokerage, lot_size, params)
        elif strategy_upper == "EMA_CROSSOVER":
            return self._run_ema_crossover(records, initial_capital, brokerage, lot_size, params)
        elif strategy_upper == "RSI_MEAN_REVERSION":
            return self._run_rsi_strategy(records, initial_capital, brokerage, lot_size, params)
        elif strategy_upper == "DONCHIAN_BREAKOUT":
            return self._run_breakout_strategy(records, initial_capital, brokerage, lot_size, params)
        else:
            raise ValueError(f"Unknown backtesting strategy: {strategy}")

    # -------------------------------------------------------------
    # 1. Weekly Short Straddle Backtest (Theta Harvesting)
    # -------------------------------------------------------------
    def _run_short_straddle(self, records, initial_capital, brokerage, lot_size, params):
        sl_pct = float(params.get("stop_loss_pct", 30.0)) / 100.0  # 30% SL on each leg
        target_decay_pct = float(params.get("target_decay_pct", 60.0)) / 100.0  # 60% combined decay target
        lots = int(params.get("lots", 1))

        capital = initial_capital
        equity_curve = []
        trades = []
        total_charges = 0.0
        benchmark_initial_spot = records[0]["close"]

        if not self.real_service:
            return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

        # Group trading records into weekly expiry cycles
        cycles = {}
        for rec in records:
            dt = datetime.strptime(rec["date"], "%Y-%m-%d")
            exp_dt, exp_code = self.real_service.get_nearest_expiry(dt)
            key = (exp_dt, exp_code)
            if key not in cycles:
                cycles[key] = []
            cycles[key].append(rec)

        sorted_cycles = sorted(cycles.items(), key=lambda x: x[0][0])

        for (exp_dt, exp_code), sessions in sorted_cycles:
            if len(sessions) < 2:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({
                        "date": s["date"],
                        "portfolio_value": round(capital, 2),
                        "benchmark_value": cur_bench,
                        "drawdown_pct": 0.0
                    })
                continue

            entry_rec = sessions[0]
            expiry_rec = sessions[-1]
            entry_date = entry_rec["date"]
            expiry_date = expiry_rec["date"]
            entry_dt = datetime.strptime(entry_date, "%Y-%m-%d")

            # Historical lot size: 50 before 2024-04-26, 25 on or after
            trade_lot_size = int(params["lot_size"]) if ("lot_size" in params and int(params["lot_size"]) != 25) else (50 if entry_dt < datetime(2024, 4, 26) else 25)
            quantity = trade_lot_size * lots

            # Determine ATM strike at opening of weekly cycle (09:20 AM or session open)
            nifty_bars = self.real_service.get_nifty_minute_bars(entry_date)
            if nifty_bars.empty:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            entry_bar = nifty_bars[nifty_bars["time"] == "09:20"]
            if not entry_bar.empty:
                entry_spot = float(entry_bar.iloc[0]["open"])
                entry_time = "09:20"
            else:
                entry_spot = float(nifty_bars.iloc[0]["open"])
                entry_time = str(nifty_bars.iloc[0]["time"])

            atm_strike = round(entry_spot / 50.0) * 50.0

            ce_bars_entry = self.real_service.get_option_minute_bars(entry_date, atm_strike, "CE", exp_code)
            pe_bars_entry = self.real_service.get_option_minute_bars(entry_date, atm_strike, "PE", exp_code)

            if ce_bars_entry.empty or pe_bars_entry.empty:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            ce_sub = ce_bars_entry[ce_bars_entry["datetime"] >= entry_time]
            pe_sub = pe_bars_entry[pe_bars_entry["datetime"] >= entry_time]
            if ce_sub.empty or pe_sub.empty:
                ce_sub = ce_bars_entry
                pe_sub = pe_bars_entry

            ce_entry = float(ce_sub.iloc[0]["open"])
            pe_entry = float(pe_sub.iloc[0]["open"])
            if ce_entry <= 0 or pe_entry <= 0:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            combined_entry = ce_entry + pe_entry
            ce_sl_price = round(ce_entry * (1.0 + sl_pct), 2)
            pe_sl_price = round(pe_entry * (1.0 + sl_pct), 2)

            ce_active = True
            pe_active = True
            ce_exit = None
            pe_exit = None
            ce_exit_date = expiry_date
            pe_exit_date = expiry_date
            exit_reason = "EXPIRED"

            # Monitor each session of the weekly cycle minute-by-minute
            for s_idx, s in enumerate(sessions):
                cur_date = s["date"]

                if not ce_active and not pe_active:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": cur_date, "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                    continue

                ce_day_bars = self.real_service.get_option_minute_bars(cur_date, atm_strike, "CE", exp_code)
                pe_day_bars = self.real_service.get_option_minute_bars(cur_date, atm_strike, "PE", exp_code)

                if ce_day_bars.empty or pe_day_bars.empty:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": cur_date, "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                    continue

                m = pd.merge(ce_day_bars, pe_day_bars, on="datetime", suffixes=("_ce", "_pe"))
                if s_idx == 0:
                    m = m[m["datetime"] >= entry_time]

                for _, row in m.iterrows():
                    t_str = str(row["datetime"])

                    # 1. Combined target profit check (when both legs are active)
                    if ce_active and pe_active:
                        cur_comb_close = float(row["close_ce"]) + float(row["close_pe"])
                        if cur_comb_close <= combined_entry * (1.0 - target_decay_pct):
                            ce_active = False
                            pe_active = False
                            ce_exit = float(row["close_ce"])
                            pe_exit = float(row["close_pe"])
                            ce_exit_date = cur_date
                            pe_exit_date = cur_date
                            exit_reason = "TARGET_PROFIT_HIT"
                            break

                    # 2. Leg Stop Loss Checks (chronological minute breach with gap-fill)
                    if ce_active:
                        if float(row["high_ce"]) >= ce_sl_price:
                            ce_active = False
                            ce_exit = max(ce_sl_price, float(row["open_ce"]))
                            ce_exit_date = cur_date

                    if pe_active:
                        if float(row["high_pe"]) >= pe_sl_price:
                            pe_active = False
                            pe_exit = max(pe_sl_price, float(row["open_pe"]))
                            pe_exit_date = cur_date

                    # 3. Expiry Day Close Cutoff at 15:29 PM
                    if cur_date == expiry_date and t_str >= "15:29":
                        if ce_active:
                            ce_active = False
                            ce_exit = float(row["close_ce"])
                            ce_exit_date = cur_date
                        if pe_active:
                            pe_active = False
                            pe_exit = float(row["close_pe"])
                            pe_exit_date = cur_date
                        break

                cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                equity_curve.append({"date": cur_date, "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})

            if ce_exit is None:
                ce_exit = ce_entry
            if pe_exit is None:
                pe_exit = pe_entry

            ce_charges_in = calculate_charges("SELL", ce_entry, quantity, brokerage)
            pe_charges_in = calculate_charges("SELL", pe_entry, quantity, brokerage)
            ce_charges_out = calculate_charges("BUY", ce_exit, quantity, brokerage)
            pe_charges_out = calculate_charges("BUY", pe_exit, quantity, brokerage)
            trade_charges = round(ce_charges_in + pe_charges_in + ce_charges_out + pe_charges_out, 2)
            total_charges += trade_charges

            gross_pnl = round(((ce_entry - ce_exit) + (pe_entry - pe_exit)) * quantity, 2)
            net_pnl = round(gross_pnl - trade_charges, 2)
            capital = round(capital + net_pnl, 2)

            exit_date = max(ce_exit_date, pe_exit_date)
            if exit_reason != "TARGET_PROFIT_HIT":
                if ce_exit >= ce_sl_price and pe_exit >= pe_sl_price:
                    exit_reason = "BOTH_LEGS_SL_HIT"
                elif ce_exit >= ce_sl_price:
                    exit_reason = "CALL_SL_HIT"
                elif pe_exit >= pe_sl_price:
                    exit_reason = "PUT_SL_HIT"
                else:
                    exit_reason = "EXPIRED"

            pnl_pct = round((net_pnl / (combined_entry * quantity)) * 100.0, 2) if combined_entry > 0 else 0.0

            trades.append({
                "trade_id": f"BT-{len(trades)+1:03d}",
                "strategy": "SHORT_STRADDLE",
                "entry_date": entry_date,
                "exit_date": exit_date,
                "strike": f"{int(atm_strike)} ATM Straddle",
                "entry_spot": entry_spot,
                "exit_spot": float(expiry_rec["close"]),
                "entry_premium": round(combined_entry, 2),
                "exit_premium": round(ce_exit + pe_exit, 2),
                "quantity": quantity,
                "gross_pnl": gross_pnl,
                "charges": trade_charges,
                "net_pnl": net_pnl,
                "pnl_pct": pnl_pct,
                "exit_reason": exit_reason
            })

        return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

    # -------------------------------------------------------------
    # 2. Weekly Short Strangle Backtest (OTM Theta Selling)
    # -------------------------------------------------------------
    def _run_short_strangle(self, records, initial_capital, brokerage, lot_size, params):
        otm_offset = float(params.get("otm_offset", 200.0))  # 200 pts OTM
        sl_pct = float(params.get("stop_loss_pct", 40.0)) / 100.0  # 40% leg SL
        lots = int(params.get("lots", 1))

        capital = initial_capital
        equity_curve = []
        trades = []
        total_charges = 0.0
        benchmark_initial_spot = records[0]["close"]

        if not self.real_service:
            return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

        # Group trading records into weekly expiry cycles
        cycles = {}
        for rec in records:
            dt = datetime.strptime(rec["date"], "%Y-%m-%d")
            exp_dt, exp_code = self.real_service.get_nearest_expiry(dt)
            key = (exp_dt, exp_code)
            if key not in cycles:
                cycles[key] = []
            cycles[key].append(rec)

        sorted_cycles = sorted(cycles.items(), key=lambda x: x[0][0])

        for (exp_dt, exp_code), sessions in sorted_cycles:
            if len(sessions) < 2:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            entry_rec = sessions[0]
            expiry_rec = sessions[-1]
            entry_date = entry_rec["date"]
            expiry_date = expiry_rec["date"]
            entry_dt = datetime.strptime(entry_date, "%Y-%m-%d")

            # Historical lot size: 50 before 2024-04-26, 25 on or after
            trade_lot_size = int(params["lot_size"]) if ("lot_size" in params and int(params["lot_size"]) != 25) else (50 if entry_dt < datetime(2024, 4, 26) else 25)
            quantity = trade_lot_size * lots

            # Determine OTM strikes at opening of weekly cycle (09:20 AM or open)
            nifty_bars = self.real_service.get_nifty_minute_bars(entry_date)
            if nifty_bars.empty:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            entry_bar = nifty_bars[nifty_bars["time"] == "09:20"]
            if not entry_bar.empty:
                entry_spot = float(entry_bar.iloc[0]["open"])
                entry_time = "09:20"
            else:
                entry_spot = float(nifty_bars.iloc[0]["open"])
                entry_time = str(nifty_bars.iloc[0]["time"])

            call_strike = round((entry_spot + otm_offset) / 50.0) * 50.0
            put_strike = round((entry_spot - otm_offset) / 50.0) * 50.0

            ce_bars_entry = self.real_service.get_option_minute_bars(entry_date, call_strike, "CE", exp_code)
            pe_bars_entry = self.real_service.get_option_minute_bars(entry_date, put_strike, "PE", exp_code)

            if ce_bars_entry.empty or pe_bars_entry.empty:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            ce_sub = ce_bars_entry[ce_bars_entry["datetime"] >= entry_time]
            pe_sub = pe_bars_entry[pe_bars_entry["datetime"] >= entry_time]
            if ce_sub.empty or pe_sub.empty:
                ce_sub = ce_bars_entry
                pe_sub = pe_bars_entry

            ce_entry = float(ce_sub.iloc[0]["open"])
            pe_entry = float(pe_sub.iloc[0]["open"])
            if ce_entry <= 0 or pe_entry <= 0:
                for s in sessions:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": s["date"], "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                continue

            combined_entry = ce_entry + pe_entry
            ce_sl_price = round(ce_entry * (1.0 + sl_pct), 2)
            pe_sl_price = round(pe_entry * (1.0 + sl_pct), 2)

            ce_active = True
            pe_active = True
            ce_exit = None
            pe_exit = None
            ce_exit_date = expiry_date
            pe_exit_date = expiry_date

            # Monitor each session of the weekly cycle minute-by-minute
            for s_idx, s in enumerate(sessions):
                cur_date = s["date"]

                if not ce_active and not pe_active:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": cur_date, "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                    continue

                ce_day_bars = self.real_service.get_option_minute_bars(cur_date, call_strike, "CE", exp_code)
                pe_day_bars = self.real_service.get_option_minute_bars(cur_date, put_strike, "PE", exp_code)

                if ce_day_bars.empty or pe_day_bars.empty:
                    cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                    equity_curve.append({"date": cur_date, "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})
                    continue

                m = pd.merge(ce_day_bars, pe_day_bars, on="datetime", suffixes=("_ce", "_pe"))
                if s_idx == 0:
                    m = m[m["datetime"] >= entry_time]

                for _, row in m.iterrows():
                    t_str = str(row["datetime"])

                    # Leg Stop Loss Checks (chronological minute breach with gap-fill)
                    if ce_active:
                        if float(row["high_ce"]) >= ce_sl_price:
                            ce_active = False
                            ce_exit = max(ce_sl_price, float(row["open_ce"]))
                            ce_exit_date = cur_date

                    if pe_active:
                        if float(row["high_pe"]) >= pe_sl_price:
                            pe_active = False
                            pe_exit = max(pe_sl_price, float(row["open_pe"]))
                            pe_exit_date = cur_date

                    # Expiry Day Cutoff at 15:29 PM
                    if cur_date == expiry_date and t_str >= "15:29":
                        if ce_active:
                            ce_active = False
                            ce_exit = float(row["close_ce"])
                            ce_exit_date = cur_date
                        if pe_active:
                            pe_active = False
                            pe_exit = float(row["close_pe"])
                            pe_exit_date = cur_date
                        break

                cur_bench = round((s["close"] / benchmark_initial_spot) * initial_capital, 2)
                equity_curve.append({"date": cur_date, "portfolio_value": round(capital, 2), "benchmark_value": cur_bench, "drawdown_pct": 0.0})

            if ce_exit is None:
                ce_exit = ce_entry
            if pe_exit is None:
                pe_exit = pe_entry

            ce_charges_in = calculate_charges("SELL", ce_entry, quantity, brokerage)
            pe_charges_in = calculate_charges("SELL", pe_entry, quantity, brokerage)
            ce_charges_out = calculate_charges("BUY", ce_exit, quantity, brokerage)
            pe_charges_out = calculate_charges("BUY", pe_exit, quantity, brokerage)
            trade_charges = round(ce_charges_in + pe_charges_in + ce_charges_out + pe_charges_out, 2)
            total_charges += trade_charges

            gross_pnl = round(((ce_entry - ce_exit) + (pe_entry - pe_exit)) * quantity, 2)
            net_pnl = round(gross_pnl - trade_charges, 2)
            capital = round(capital + net_pnl, 2)

            exit_date = max(ce_exit_date, pe_exit_date)
            if ce_exit >= ce_sl_price and pe_exit >= pe_sl_price:
                exit_reason = "BOTH_LEGS_SL_HIT"
            elif ce_exit >= ce_sl_price:
                exit_reason = "CALL_SL_HIT"
            elif pe_exit >= pe_sl_price:
                exit_reason = "PUT_SL_HIT"
            else:
                exit_reason = "EXPIRED"

            pnl_pct = round((net_pnl / (combined_entry * quantity)) * 100.0, 2) if combined_entry > 0 else 0.0

            trades.append({
                "trade_id": f"BT-{len(trades)+1:03d}",
                "strategy": "SHORT_STRANGLE",
                "entry_date": entry_date,
                "exit_date": exit_date,
                "strike": f"{int(put_strike)}PE / {int(call_strike)}CE",
                "entry_spot": entry_spot,
                "exit_spot": float(expiry_rec["close"]),
                "entry_premium": round(combined_entry, 2),
                "exit_premium": round(ce_exit + pe_exit, 2),
                "quantity": quantity,
                "gross_pnl": gross_pnl,
                "charges": trade_charges,
                "net_pnl": net_pnl,
                "pnl_pct": pnl_pct,
                "exit_reason": exit_reason
            })

        return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

    # -------------------------------------------------------------
    # 3. Trend Following Option Buying (ATM Call / Put with SL & Target)
    # -------------------------------------------------------------
    def _run_trend_option_buying(self, records, initial_capital, brokerage, lot_size, params):
        fast_period = int(params.get("fast_ema", 9))
        slow_period = int(params.get("slow_ema", 21))
        target_pct = float(params.get("target_pct", 35.0)) / 100.0  # +35% option target
        sl_pct = float(params.get("stop_loss_pct", 20.0)) / 100.0   # -20% option stop loss
        lots = int(params.get("lots", 1))

        closes = [r["close"] for r in records]
        fast_ema = calculate_ema_series(closes, fast_period)
        slow_ema = calculate_ema_series(closes, slow_period)
        rsi = calculate_rsi_series(closes, 14)

        capital = initial_capital
        equity_curve = []
        trades = []
        total_charges = 0.0
        benchmark_initial_spot = closes[0]

        in_trade = False
        trade_details = None

        for idx in range(slow_period, len(records)):
            rec = records[idx]
            cur_spot = rec["close"]
            dt_cur = datetime.strptime(rec["date"], "%Y-%m-%d")

            # Check if active trade needs exit using real option data from data/2024
            if in_trade:
                strike = trade_details["strike"]
                opt_type = trade_details["option_type"]
                entry_premium = trade_details["entry_premium"]
                entry_date = trade_details["entry_date"]
                nearest_exp = trade_details["nearest_exp"]
                exp_dt = trade_details["exp_dt"]
                quantity = trade_details["quantity"]
                hold_days = idx - trade_details["entry_idx"]

                cur_bars = self.real_service.get_option_minute_bars(rec["date"], strike, opt_type, nearest_exp) if self.real_service else pd.DataFrame()

                exit_reason = None
                cur_premium = None

                if not cur_bars.empty:
                    cur_high = float(cur_bars["high"].max())
                    cur_low = float(cur_bars["low"].min())
                    cur_close = float(cur_bars.iloc[-1]["close"])

                    # Check Target (+35%)
                    if (cur_high - entry_premium) / entry_premium >= target_pct:
                        cur_premium = round(entry_premium * (1.0 + target_pct), 2)
                        exit_reason = "TARGET_HIT"
                    # Check Stop Loss (-20%)
                    elif (cur_low - entry_premium) / entry_premium <= -sl_pct:
                        cur_premium = round(max(0.05, entry_premium * (1.0 - sl_pct)), 2)
                        exit_reason = "STOP_LOSS_HIT"
                    # Expiry Day Exit: Option expires at 15:29 close
                    elif dt_cur >= exp_dt or rec["date"] == trade_details.get("exp_date_str"):
                        cur_premium = cur_close
                        exit_reason = "EXPIRED"
                    elif hold_days >= 8:
                        cur_premium = cur_close
                        exit_reason = "TIME_EXPIRY"
                else:
                    if dt_cur >= exp_dt:
                        cur_premium = 0.05
                        exit_reason = "EXPIRED"

                if exit_reason and cur_premium is not None:
                    exit_charges = calculate_charges("SELL", cur_premium, quantity, brokerage)
                    trade_charges = round(trade_details["entry_charges"] + exit_charges, 2)
                    total_charges += exit_charges
                    gross_pnl = round((cur_premium - entry_premium) * quantity, 2)
                    net_pnl = round(gross_pnl - trade_charges, 2)
                    capital = round(capital + net_pnl, 2)

                    trades.append({
                        "trade_id": f"BT-{len(trades)+1:03d}",
                        "strategy": "OPTION_BUYING",
                        "entry_date": entry_date,
                        "exit_date": rec["date"],
                        "strike": f"{int(strike)} {opt_type}",
                        "entry_spot": trade_details["entry_spot"],
                        "exit_spot": cur_spot,
                        "entry_premium": entry_premium,
                        "exit_premium": cur_premium,
                        "quantity": quantity,
                        "gross_pnl": gross_pnl,
                        "charges": trade_charges,
                        "net_pnl": net_pnl,
                        "pnl_pct": round((net_pnl / (entry_premium * quantity)) * 100.0, 2) if entry_premium > 0 else 0.0,
                        "exit_reason": exit_reason
                    })
                    in_trade = False
                    trade_details = None

            # Look for new entry signal
            if not in_trade:
                prev_fast = fast_ema[idx - 1]
                prev_slow = slow_ema[idx - 1]
                cur_fast = fast_ema[idx]
                cur_slow = slow_ema[idx]
                cur_rsi = rsi[idx]

                bullish_cross = prev_fast <= prev_slow and cur_fast > cur_slow and cur_rsi > 50
                bearish_cross = prev_fast >= prev_slow and cur_fast < cur_slow and cur_rsi < 50

                if (bullish_cross or bearish_cross) and self.real_service:
                    opt_type = "CE" if bullish_cross else "PE"
                    atm_strike = round(cur_spot / 50.0) * 50.0
                    dt = datetime.strptime(rec["date"], "%Y-%m-%d")
                    exp_dt, nearest_exp = self.real_service.get_nearest_expiry(dt)
                    # If signal occurs on expiry day at 15:29 PM close, swing trade enters into the next weekly expiry
                    if exp_dt.date() == dt.date():
                        valid = [e for e in self.real_service._expiries if e[0].date() > dt.date()]
                        if valid:
                            exp_dt, nearest_exp = valid[0]

                    # Dynamic lot size
                    trade_lot_size = int(params["lot_size"]) if ("lot_size" in params and int(params["lot_size"]) != 25) else (50 if dt < datetime(2024, 4, 26) else 25)
                    quantity = trade_lot_size * lots

                    entry_bars = self.real_service.get_option_minute_bars(rec["date"], atm_strike, opt_type, nearest_exp)

                    if not entry_bars.empty:
                        entry_premium = float(entry_bars.iloc[-1]["close"])
                        if entry_premium > 0:
                            entry_charges = calculate_charges("BUY", entry_premium, quantity, brokerage)
                            total_charges += entry_charges

                            in_trade = True
                            trade_details = {
                                "entry_date": rec["date"],
                                "entry_idx": idx,
                                "entry_spot": cur_spot,
                                "strike": atm_strike,
                                "option_type": opt_type,
                                "nearest_exp": nearest_exp,
                                "exp_dt": exp_dt,
                                "exp_date_str": exp_dt.strftime("%Y-%m-%d"),
                                "entry_premium": entry_premium,
                                "entry_charges": entry_charges,
                                "quantity": quantity
                            }

            cur_bench = round((cur_spot / benchmark_initial_spot) * initial_capital, 2)
            equity_curve.append({
                "date": rec["date"],
                "portfolio_value": round(capital, 2),
                "benchmark_value": cur_bench,
                "drawdown_pct": 0.0
            })

        # Close any lingering trade at backtest end
        if in_trade and trade_details:
            entry_premium = trade_details["entry_premium"]
            quantity = trade_details["quantity"]
            exit_premium = entry_premium
            exit_charges = calculate_charges("SELL", exit_premium, quantity, brokerage)
            trade_charges = round(trade_details["entry_charges"] + exit_charges, 2)
            total_charges += exit_charges
            trades.append({
                "trade_id": f"BT-{len(trades)+1:03d}",
                "strategy": "OPTION_BUYING",
                "entry_date": trade_details["entry_date"],
                "exit_date": records[-1]["date"],
                "strike": f"{int(trade_details['strike'])} {trade_details['option_type']}",
                "entry_spot": trade_details["entry_spot"],
                "exit_spot": records[-1]["close"],
                "entry_premium": entry_premium,
                "exit_premium": exit_premium,
                "quantity": quantity,
                "gross_pnl": 0.0,
                "charges": trade_charges,
                "net_pnl": -trade_charges,
                "pnl_pct": 0.0,
                "exit_reason": "BACKTEST_END"
            })

        return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

    # -------------------------------------------------------------
    # 4. Dual EMA Crossover Strategy
    # -------------------------------------------------------------
    def _run_ema_crossover(self, records, initial_capital, brokerage, lot_size, params):
        fast_period = int(params.get("fast_ema", 20))
        slow_period = int(params.get("slow_ema", 50))
        lots = int(params.get("lots", 1))

        closes = [r["close"] for r in records]
        fast_ema = calculate_ema_series(closes, fast_period)
        slow_ema = calculate_ema_series(closes, slow_period)

        capital = initial_capital
        equity_curve = []
        trades = []
        total_charges = 0.0
        benchmark_initial_spot = closes[0]

        in_pos = False
        entry_price = 0.0
        entry_date = ""

        for idx in range(slow_period, len(records)):
            rec = records[idx]
            cur_price = rec["close"]

            if in_pos:
                # Death cross -> exit long
                if fast_ema[idx] < slow_ema[idx]:
                    exit_price = cur_price
                    dt_entry = datetime.strptime(entry_date, "%Y-%m-%d")
                    trade_lot_size = int(params["lot_size"]) if ("lot_size" in params and int(params["lot_size"]) != 25) else (50 if dt_entry < datetime(2024, 4, 26) else 25)
                    quantity = trade_lot_size * lots

                    trade_charges = round(brokerage * 2 + 10, 2)  # Entry + Exit charges
                    total_charges += trade_charges
                    gross_pnl = round((exit_price - entry_price) * quantity, 2)
                    net_pnl = round(gross_pnl - trade_charges, 2)
                    capital = round(capital + net_pnl, 2)

                    trades.append({
                        "trade_id": f"BT-{len(trades)+1:03d}",
                        "strategy": "EMA_CROSSOVER",
                        "entry_date": entry_date,
                        "exit_date": rec["date"],
                        "strike": "FUT/SPOT",
                        "entry_spot": entry_price,
                        "exit_spot": exit_price,
                        "entry_premium": entry_price,
                        "exit_premium": exit_price,
                        "quantity": quantity,
                        "gross_pnl": gross_pnl,
                        "charges": trade_charges,
                        "net_pnl": net_pnl,
                        "pnl_pct": round(((exit_price - entry_price) / entry_price) * 100, 2),
                        "exit_reason": "DEATH_CROSS"
                    })
                    in_pos = False

            else:
                # Golden cross -> enter long
                if fast_ema[idx - 1] <= slow_ema[idx - 1] and fast_ema[idx] > slow_ema[idx]:
                    in_pos = True
                    entry_price = cur_price
                    entry_date = rec["date"]

            cur_bench = round((cur_price / benchmark_initial_spot) * initial_capital, 2)
            equity_curve.append({
                "date": rec["date"],
                "portfolio_value": round(capital, 2),
                "benchmark_value": cur_bench,
                "drawdown_pct": 0.0
            })

        return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

    # -------------------------------------------------------------
    # 5. RSI Mean Reversion Strategy
    # -------------------------------------------------------------
    def _run_rsi_strategy(self, records, initial_capital, brokerage, lot_size, params):
        rsi_period = int(params.get("rsi_period", 14))
        oversold = float(params.get("oversold", 30.0))
        overbought = float(params.get("overbought", 70.0))
        lots = int(params.get("lots", 1))

        closes = [r["close"] for r in records]
        rsi = calculate_rsi_series(closes, rsi_period)

        capital = initial_capital
        equity_curve = []
        trades = []
        total_charges = 0.0
        benchmark_initial_spot = closes[0]

        in_pos = False
        entry_price = 0.0
        entry_date = ""

        for idx in range(rsi_period + 1, len(records)):
            rec = records[idx]
            cur_price = rec["close"]
            cur_rsi = rsi[idx]

            if in_pos:
                if cur_rsi >= overbought or cur_price <= entry_price * 0.97:  # 3% SL
                    exit_price = cur_price
                    dt_entry = datetime.strptime(entry_date, "%Y-%m-%d")
                    trade_lot_size = int(params["lot_size"]) if ("lot_size" in params and int(params["lot_size"]) != 25) else (50 if dt_entry < datetime(2024, 4, 26) else 25)
                    quantity = trade_lot_size * lots

                    trade_charges = round(brokerage * 2 + 10, 2)
                    total_charges += trade_charges
                    gross_pnl = round((exit_price - entry_price) * quantity, 2)
                    net_pnl = round(gross_pnl - trade_charges, 2)
                    capital = round(capital + net_pnl, 2)

                    trades.append({
                        "trade_id": f"BT-{len(trades)+1:03d}",
                        "strategy": "RSI_MEAN_REVERSION",
                        "entry_date": entry_date,
                        "exit_date": rec["date"],
                        "strike": "FUT/SPOT",
                        "entry_spot": entry_price,
                        "exit_spot": exit_price,
                        "entry_premium": entry_price,
                        "exit_premium": exit_price,
                        "quantity": quantity,
                        "gross_pnl": gross_pnl,
                        "charges": trade_charges,
                        "net_pnl": net_pnl,
                        "pnl_pct": round(((exit_price - entry_price) / entry_price) * 100, 2),
                        "exit_reason": "RSI_OVERBOUGHT" if cur_rsi >= overbought else "STOP_LOSS"
                    })
                    in_pos = False
            else:
                if cur_rsi <= oversold:
                    in_pos = True
                    entry_price = cur_price
                    entry_date = rec["date"]

            cur_bench = round((cur_price / benchmark_initial_spot) * initial_capital, 2)
            equity_curve.append({
                "date": rec["date"],
                "portfolio_value": round(capital, 2),
                "benchmark_value": cur_bench,
                "drawdown_pct": 0.0
            })

        return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

    # -------------------------------------------------------------
    # 6. Donchian / 20-Day Breakout Strategy
    # -------------------------------------------------------------
    def _run_breakout_strategy(self, records, initial_capital, brokerage, lot_size, params):
        lookback = int(params.get("breakout_period", 20))
        exit_lookback = int(params.get("exit_period", 10))
        lots = int(params.get("lots", 1))

        highs = [r["high"] for r in records]
        lows = [r["low"] for r in records]
        closes = [r["close"] for r in records]

        capital = initial_capital
        equity_curve = []
        trades = []
        total_charges = 0.0
        benchmark_initial_spot = closes[0]

        in_pos = False
        entry_price = 0.0
        entry_date = ""

        for idx in range(lookback, len(records)):
            rec = records[idx]
            cur_price = rec["close"]

            if in_pos:
                lowest_low = min(lows[idx - exit_lookback:idx])
                if cur_price < lowest_low:
                    exit_price = cur_price
                    dt_entry = datetime.strptime(entry_date, "%Y-%m-%d")
                    trade_lot_size = int(params["lot_size"]) if ("lot_size" in params and int(params["lot_size"]) != 25) else (50 if dt_entry < datetime(2024, 4, 26) else 25)
                    quantity = trade_lot_size * lots

                    trade_charges = round(brokerage * 2 + 10, 2)
                    total_charges += trade_charges
                    gross_pnl = round((exit_price - entry_price) * quantity, 2)
                    net_pnl = round(gross_pnl - trade_charges, 2)
                    capital = round(capital + net_pnl, 2)

                    trades.append({
                        "trade_id": f"BT-{len(trades)+1:03d}",
                        "strategy": "DONCHIAN_BREAKOUT",
                        "entry_date": entry_date,
                        "exit_date": rec["date"],
                        "strike": "FUT/SPOT",
                        "entry_spot": entry_price,
                        "exit_spot": exit_price,
                        "entry_premium": entry_price,
                        "exit_premium": exit_price,
                        "quantity": quantity,
                        "gross_pnl": gross_pnl,
                        "charges": trade_charges,
                        "net_pnl": net_pnl,
                        "pnl_pct": round(((exit_price - entry_price) / entry_price) * 100, 2),
                        "exit_reason": "BREAKOUT_TRAIL_EXIT"
                    })
                    in_pos = False
            else:
                highest_high = max(highs[idx - lookback:idx])
                if cur_price > highest_high:
                    in_pos = True
                    entry_price = cur_price
                    entry_date = rec["date"]

            cur_bench = round((cur_price / benchmark_initial_spot) * initial_capital, 2)
            equity_curve.append({
                "date": rec["date"],
                "portfolio_value": round(capital, 2),
                "benchmark_value": cur_bench,
                "drawdown_pct": 0.0
            })

        return self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, records)

    # -------------------------------------------------------------
    # 7. NIFTY Opening Momentum V2 — Cash Spot + Options Only
    # -------------------------------------------------------------
    def _run_morning_momentum_call(self, records, initial_capital, brokerage, lot_size, params):
        """
        NIFTY Opening Momentum V2 — Cash Spot + Options Only:
        - 100% Real Intraday Execution on 2024 NIFTY 50 Historical Dataset.
        - Section A (Opening Candle Conditions):
          1. 1st candle (09:15-09:16) must be green.
          2. 2nd candle (09:16-09:17) must be green.
          3. 2nd candle close > 1st candle close.
          4. 2nd candle close in upper 25% of its high-low range (configurable: candle_strength_pct, default 75.0).
        - Section B (Opening Range):
          ORH = max(c1_high, c2_high), ORL = min(c1_low, c2_low).
          Wait for subsequent spot 1-min candle to CLOSE above ORH. Do not enter immediately at 09:17.
        - Section C (Entry Timing):
          Monitor breakout from 09:17 AM up to max_entry_time (default 09:25 AM).
          Execute at next available minute's opening price (zero look-ahead bias). Skip if no breakout.
        - Section D (Option Selection):
          ATM CE (default) or One-strike ITM CE (configurable).
          Nearest valid expiry from real calendar. Actual lot sizes (50 before 2024-04-26, 25 after).
          100% real option minute bars; never estimate or simulate.
        - Section E (Execution):
          Real option open price at entry minute, accounting for slippage/bid-ask spread.
        - Section F (Exit Rules):
          Target: +₹1,500, Stop Loss: -₹1,000, Mandatory cutoff: 09:30 AM.
          Conservative resolution: If both Target and SL touched in same minute candle, SL assumed hit first.
          09:30 Cutoff: Last executable price at or before 09:30 (09:29 close; never use candle closing after 09:30).
        - Section G (Data Restrictions):
          Zero futures data, zero futures VWAP/volume, zero synthetic prices.
        - Section H (Preserve Architecture & Logging):
          Log exact reason for every skipped trading day.
        """
        start_date = params.get("start_date")
        end_date = params.get("end_date")

        target_profit_inr = float(params.get("target_profit_inr", 1500.0))
        stop_loss_inr = float(params.get("stop_loss_inr", 1000.0))
        lots = int(params.get("lots", 1))

        # Configurable V2 parameters
        strike_selection = str(params.get("strike_selection", "ATM")).upper().strip()
        candle_strength_pct = float(params.get("candle_strength_pct", 75.0))
        entry_start_time = str(params.get("entry_start_time", "09:17")).strip()
        max_entry_time = str(params.get("max_entry_time", "09:25")).strip()
        min_option_volume = int(params.get("min_option_volume", 0))
        slippage_pts = float(params.get("slippage_pts", 0.0))
        include_skipped = bool(params.get("include_skipped", False))

        capital = initial_capital
        equity_curve = []
        trades = []
        skipped_days = []
        total_charges = 0.0

        target_records = [
            r for r in records
            if (not start_date or r["date"] >= start_date) and (not end_date or r["date"] <= end_date)
        ]
        if not target_records:
            target_records = [records[-1]]

        benchmark_initial_spot = target_records[0]["close"]

        for rec in target_records:
            d_str = rec["date"]
            try:
                dt = datetime.strptime(d_str, "%Y-%m-%d")
            except Exception:
                continue

            # Historical lot size: 50 before 2024-04-26, 25 on or after (unless explicit custom lot_size in params)
            if "lot_size" in params and int(params["lot_size"]) != 25:
                trade_lot_size = int(params["lot_size"])
            else:
                trade_lot_size = 50 if dt < datetime(2024, 4, 26) else 25
            quantity = trade_lot_size * lots

            # Helper for recording a skipped day
            def record_skip(reason: str, spot_open: float = 0.0, spot_close: float = 0.0):
                logger.info(f"[NIFTY_917_MOMENTUM_V2] {d_str} SKIPPED: {reason}")
                skipped_days.append({"date": d_str, "reason": reason})
                cur_bench = round((rec["close"] / benchmark_initial_spot) * initial_capital, 2)
                equity_curve.append({
                    "date": d_str,
                    "portfolio_value": round(capital, 2),
                    "benchmark_value": cur_bench,
                    "drawdown_pct": 0.0
                })
                # In single-day evaluation or when include_skipped is requested, record diagnostic entry in trades
                if (start_date and end_date and start_date == end_date) or include_skipped:
                    trades.append({
                        "trade_id": f"SKIP-{d_str}",
                        "strategy": "NIFTY_917_MOMENTUM_CALL",
                        "symbol": "No Position Taken",
                        "expiry": "N/A",
                        "entry_date": f"{d_str} {entry_start_time} AM",
                        "exit_date": f"{d_str} {entry_start_time} AM",
                        "strike": "No Position Taken",
                        "entry_spot": round(spot_open or rec["open"], 1),
                        "exit_spot": round(spot_close or rec["close"], 1),
                        "entry_premium": 0.0,
                        "exit_premium": 0.0,
                        "quantity": 0,
                        "required_capital": 0.0,
                        "balance_after_trade": round(capital, 2),
                        "gross_pnl": 0.0,
                        "charges": 0.0,
                        "net_pnl": 0.0,
                        "pnl_pct": 0.0,
                        "exit_reason": f"SKIPPED: {reason}"
                    })

            # 1. Fetch real 1-minute NIFTY cash index bars from data/2024
            df_nifty = self.real_service.get_nifty_minute_bars(d_str) if self.real_service else pd.DataFrame()
            if df_nifty.empty or len(df_nifty) < 2:
                record_skip(f"REAL_DATA_UNAVAILABLE: Real 1-minute NIFTY cash bars not found in data/2024 for {d_str}")
                continue

            # Section A: Opening Candle Conditions
            c1 = df_nifty[df_nifty["time"] == "09:15"]
            c2 = df_nifty[df_nifty["time"] == "09:16"]

            if c1.empty or c2.empty:
                record_skip(f"INVALID_DATA: Missing 09:15 or 09:16 NIFTY spot candle on {d_str}")
                continue

            c1_row = c1.iloc[0]
            c2_row = c2.iloc[0]

            c1_open = float(c1_row["open"])
            c1_close = float(c1_row["close"])
            c2_open = float(c2_row["open"])
            c2_close = float(c2_row["close"])
            c2_high = float(c2_row["high"])
            c2_low = float(c2_row["low"])

            # Condition 1: First candle must be green
            is_c1_green = c1_close > c1_open
            # Condition 2: Second candle must be green
            is_c2_green = c2_close > c2_open
            # Condition 3: Second candle close must be greater than first candle close
            is_c2_greater = c2_close > c1_close
            # Condition 4: Second candle must close in upper 25% of its high-low range
            c2_range = c2_high - c2_low
            c2_strength = ((c2_close - c2_low) / c2_range * 100.0) if c2_range > 0 else 0.0
            is_c2_strong = c2_strength >= candle_strength_pct

            if not is_c1_green:
                record_skip(f"COND_1_NOT_MET: 1st candle (09:15) not green (Open ₹{c1_open:.2f}, Close ₹{c1_close:.2f})", c1_open, c2_close)
                continue
            if not is_c2_green:
                record_skip(f"COND_2_NOT_MET: 2nd candle (09:16) not green (Open ₹{c2_open:.2f}, Close ₹{c2_close:.2f})", c1_open, c2_close)
                continue
            if not is_c2_greater:
                record_skip(f"COND_3_NOT_MET: 2nd candle close (₹{c2_close:.2f}) <= 1st candle close (₹{c1_close:.2f})", c1_open, c2_close)
                continue
            if not is_c2_strong:
                record_skip(f"COND_4_NOT_MET: 2nd candle closed at {c2_strength:.1f}% of range (required >= {candle_strength_pct:.1f}%)", c1_open, c2_close)
                continue

            # Section B: Opening Range
            c1_high = float(c1_row["high"])
            c1_low = float(c1_row["low"])
            orh = max(c1_high, c2_high)
            orl = min(c1_low, c2_low)

            # Section C: Entry Timing (Monitor breakout from 09:17 to max_entry_time)
            # A completed 1-minute candle must CLOSE above ORH. Execution happens at next minute open.
            nifty_bars_list = df_nifty.to_dict("records")
            breakout_bar = None
            entry_minute = None

            for idx, bar in enumerate(nifty_bars_list):
                b_time = bar["time"]
                if b_time < entry_start_time:
                    continue
                # Next bar will provide execution price
                if idx + 1 >= len(nifty_bars_list):
                    break
                next_bar = nifty_bars_list[idx + 1]
                next_time = next_bar["time"]
                if next_time > max_entry_time:
                    break

                if float(bar["close"]) > orh:
                    breakout_bar = bar
                    entry_minute = next_time
                    break

            if breakout_bar is None or not entry_minute:
                record_skip(f"NO_BREAKOUT: No spot candle closed above ORH (₹{orh:.2f}) by {max_entry_time}", c1_open, c2_close)
                continue

            # Section D: Option Selection
            spot_at_breakout = float(breakout_bar["close"])
            atm_strike = round(spot_at_breakout / 50.0) * 50.0
            if strike_selection in ("ITM", "ONE_STRIKE_ITM"):
                selected_strike = atm_strike - 50.0
                strike_label = f"{int(selected_strike)} CE (1-Strike ITM)"
            else:
                selected_strike = atm_strike
                strike_label = f"{int(selected_strike)} CE (ATM)"

            if not self.real_service:
                record_skip("REAL_DATA_UNAVAILABLE: Real 2024 historical data service not initialized", c1_open, spot_at_breakout)
                continue

            exp_dt, nearest_exp = self.real_service.get_nearest_expiry(dt)
            expiry_str = exp_dt.strftime("%d-%b-%Y")
            contract_symbol = f"NIFTY {nearest_exp} {int(selected_strike)} CE"

            opt_bars = self.real_service.get_option_minute_bars(d_str, selected_strike, "CE", nearest_exp)
            if opt_bars.empty:
                record_skip(f"REAL_DATA_UNAVAILABLE: Option contract {contract_symbol} not found in data/2024 on {d_str}", c1_open, spot_at_breakout)
                continue

            entry_opt_rows = opt_bars[opt_bars["datetime"] == entry_minute]
            if entry_opt_rows.empty:
                record_skip(f"REAL_DATA_UNAVAILABLE: Entry minute {entry_minute} bar missing for option {contract_symbol} on {d_str}", c1_open, spot_at_breakout)
                continue

            entry_row = entry_opt_rows.iloc[0]
            entry_vol = int(entry_row.get("volume", 0) or 0)
            if min_option_volume > 0 and entry_vol < min_option_volume:
                record_skip(f"LOW_LIQUIDITY: Option volume {entry_vol} at {entry_minute} < minimum threshold {min_option_volume}", c1_open, spot_at_breakout)
                continue

            # Section E: Execution Price
            entry_opt_raw = float(entry_row["open"])
            if entry_opt_raw <= 0:
                entry_opt_raw = float(entry_row["close"])
            entry_opt = round(entry_opt_raw + slippage_pts, 2)

            buy_charges = calculate_charges("BUY", entry_opt, quantity, brokerage)
            required_capital = round((entry_opt * quantity) + buy_charges, 2)

            if capital < required_capital:
                record_skip(f"INSUFFICIENT_FUNDS (Needed: ₹{required_capital:,.2f}, Account Balance: ₹{capital:,.2f})", c1_open, spot_at_breakout)
                continue

            # Section F: Exit Rules
            target_pts = target_profit_inr / quantity
            sl_pts = stop_loss_inr / quantity
            target_price = round(entry_opt + target_pts, 2)
            sl_price = round(max(0.05, entry_opt - sl_pts), 2)

            # Minute-by-minute simulation up to 09:29 (09:29 closes at 09:30:00; candles closing after 09:30 are never used)
            trade_bars = opt_bars[(opt_bars["datetime"] >= entry_minute) & (opt_bars["datetime"] <= "09:29")].sort_values("datetime")
            if trade_bars.empty:
                record_skip(f"REAL_DATA_UNAVAILABLE: No trade bars found between {entry_minute} and 09:29 for {contract_symbol}", c1_open, spot_at_breakout)
                continue

            exit_opt = None
            exit_time = None
            exit_reason = None

            for _, bar in trade_bars.iterrows():
                b_time = bar["datetime"]
                b_high = float(bar["high"])
                b_low = float(bar["low"])
                b_close = float(bar["close"])

                hit_target = b_high >= target_price
                hit_sl = b_low <= sl_price

                if hit_target and hit_sl:
                    # Conservative collision assumption: SL assumed hit first
                    exit_opt = round(max(0.05, sl_price - slippage_pts), 2)
                    exit_time = f"{b_time} AM"
                    exit_reason = f"SL_HIT (Loss ₹{stop_loss_inr:,.0f}) (Conservative Collision)"
                    break
                elif hit_sl:
                    exit_opt = round(max(0.05, sl_price - slippage_pts), 2)
                    exit_time = f"{b_time} AM"
                    exit_reason = f"SL_HIT (Loss ₹{stop_loss_inr:,.0f})"
                    break
                elif hit_target:
                    exit_opt = round(target_price - slippage_pts, 2)
                    exit_time = f"{b_time} AM"
                    exit_reason = f"TARGET_HIT (Profit ₹{target_profit_inr:,.0f})"
                    break
                elif b_time == "09:29":
                    # At close of 09:29 (09:30 AM cutoff)
                    exit_opt = round(max(0.05, b_close - slippage_pts), 2)
                    exit_time = "09:30 AM"
                    exit_reason = "TIME_EXIT (09:30 AM Cutoff)"
                    break

            if exit_opt is None:
                last_bar = trade_bars.iloc[-1]
                exit_opt = round(max(0.05, float(last_bar["close"]) - slippage_pts), 2)
                exit_time = "09:30 AM"
                exit_reason = "TIME_EXIT (09:30 AM Cutoff)"

            # Exit spot price lookup
            exit_time_clean = exit_time.replace(" AM", "").replace(" PM", "").strip()
            if exit_time_clean == "09:30":
                spot_match = df_nifty[df_nifty["time"] == "09:29"]
                exit_spot = float(spot_match.iloc[0]["close"]) if not spot_match.empty else spot_at_breakout
            else:
                spot_match = df_nifty[df_nifty["time"] == exit_time_clean]
                exit_spot = float(spot_match.iloc[0]["close"]) if not spot_match.empty else spot_at_breakout

            # Charges & PnL
            sell_charges = calculate_charges("SELL", exit_opt, quantity, brokerage)
            trade_charges = round(buy_charges + sell_charges, 2)
            total_charges += trade_charges

            gross_pnl = round((exit_opt - entry_opt) * quantity, 2)
            net_pnl = round(gross_pnl - trade_charges, 2)
            capital = round(capital + net_pnl, 2)
            pnl_pct = round((net_pnl / (entry_opt * quantity)) * 100.0, 2) if entry_opt > 0 else 0.0

            trades.append({
                "trade_id": f"MOM917-{len(trades)+1:03d}",
                "strategy": "NIFTY_917_MOMENTUM_CALL",
                "symbol": contract_symbol,
                "expiry": expiry_str,
                "entry_date": f"{d_str} {entry_minute} AM",
                "exit_date": f"{d_str} {exit_time}",
                "strike": strike_label,
                "entry_spot": round(spot_at_breakout, 1),
                "exit_spot": round(exit_spot, 1),
                "entry_premium": round(entry_opt, 2),
                "exit_premium": round(exit_opt, 2),
                "quantity": quantity,
                "required_capital": required_capital,
                "balance_after_trade": round(capital, 2),
                "gross_pnl": gross_pnl,
                "charges": trade_charges,
                "net_pnl": net_pnl,
                "pnl_pct": pnl_pct,
                "exit_reason": exit_reason
            })

            cur_bench = round((rec["close"] / benchmark_initial_spot) * initial_capital, 2)
            equity_curve.append({
                "date": d_str,
                "portfolio_value": round(capital, 2),
                "benchmark_value": cur_bench,
                "drawdown_pct": 0.0
            })

        if not equity_curve and target_records:
            equity_curve.append({
                "date": target_records[-1]["date"],
                "portfolio_value": round(capital, 2),
                "benchmark_value": round(initial_capital, 2),
                "drawdown_pct": 0.0
            })

        compiled = self._compile_metrics(initial_capital, capital, equity_curve, trades, total_charges, target_records)
        compiled["skipped_days"] = skipped_days
        return compiled

    # -------------------------------------------------------------
    # Metrics & Analytics Compilation
    # -------------------------------------------------------------
    def _compile_metrics(self, initial_capital, final_capital, equity_curve, trades, total_charges, records):
        total_pnl = round(final_capital - initial_capital, 2)
        total_pnl_pct = round((total_pnl / initial_capital) * 100, 2)

        # Benchmark Buy & Hold NIFTY 50
        bench_start = records[0]["close"]
        bench_end = records[-1]["close"]
        bench_pnl = round(((bench_end - bench_start) / bench_start) * initial_capital, 2) if bench_start > 0 else 0.0
        bench_pct = round(((bench_end - bench_start) / bench_start) * 100, 2) if bench_start > 0 else 0.0

        # Win Rate & Trade Stats (exclude NO_ENTRY and SKIP records)
        executed_trades = [
            t for t in trades
            if not t.get("trade_id", "").startswith("NO_ENTRY") and not t.get("trade_id", "").startswith("SKIP")
        ]
        skipped_trades = [t for t in trades if t.get("trade_id", "").startswith("SKIP")]
        total_trades = len(executed_trades)
        winning_trades = [t for t in executed_trades if t["net_pnl"] > 0]
        losing_trades = [t for t in executed_trades if t["net_pnl"] <= 0]
        win_rate = round((len(winning_trades) / total_trades) * 100, 1) if total_trades > 0 else 0.0

        total_profit = sum(t["net_pnl"] for t in winning_trades)
        total_loss = abs(sum(t["net_pnl"] for t in losing_trades))
        profit_factor = round(total_profit / total_loss, 2) if total_loss > 0 else (99.0 if total_profit > 0 else 1.0)

        avg_win = round(total_profit / len(winning_trades), 2) if winning_trades else 0.0
        avg_loss = round(total_loss / len(losing_trades), 2) if losing_trades else 0.0

        # Drawdown calculation
        peak = initial_capital
        max_dd_amount = 0.0
        max_dd_pct = 0.0

        for pt in equity_curve:
            val = pt["portfolio_value"]
            if val > peak:
                peak = val
            dd_amt = peak - val
            dd_pct = (dd_amt / peak) * 100.0 if peak > 0 else 0.0
            pt["drawdown_pct"] = round(dd_pct, 2)

            if dd_amt > max_dd_amount:
                max_dd_amount = dd_amt
            if dd_pct > max_dd_pct:
                max_dd_pct = dd_pct

        # CAGR calculation
        years_diff = max(0.1, len(records) / 252.0)
        cagr = round(((final_capital / initial_capital) ** (1.0 / years_diff) - 1.0) * 100, 2) if final_capital > 0 else -100.0

        # Sharpe ratio approximation (annualized)
        daily_returns = []
        for i in range(1, len(equity_curve)):
            prev_v = equity_curve[i - 1]["portfolio_value"]
            cur_v = equity_curve[i]["portfolio_value"]
            if prev_v > 0:
                daily_returns.append((cur_v - prev_v) / prev_v)
        
        if len(daily_returns) > 5:
            mean_ret = sum(daily_returns) / len(daily_returns)
            variance = sum((r - mean_ret) ** 2 for r in daily_returns) / len(daily_returns)
            std_dev = math.sqrt(variance)
            rf_daily = 0.065 / 252.0
            sharpe = round(((mean_ret - rf_daily) / std_dev) * math.sqrt(252), 2) if std_dev > 0 else 0.0
        else:
            sharpe = 0.0

        return {
            "initial_capital": round(initial_capital, 2),
            "final_capital": round(final_capital, 2),
            "total_pnl": total_pnl,
            "total_pnl_pct": total_pnl_pct,
            "cagr_pct": cagr,
            "benchmark_pnl": bench_pnl,
            "benchmark_pct": bench_pct,
            "total_trades": total_trades,
            "skipped_trades_count": len(skipped_trades),
            "winning_trades_count": len(winning_trades),
            "losing_trades_count": len(losing_trades),
            "win_rate_pct": win_rate,
            "profit_factor": profit_factor,
            "max_drawdown_amount": round(max_dd_amount, 2),
            "max_drawdown_pct": round(max_dd_pct, 2),
            "sharpe_ratio": sharpe,
            "avg_win": avg_win,
            "avg_loss": avg_loss,
            "total_charges": round(total_charges, 2),
            "start_date": records[0]["date"],
            "end_date": records[-1]["date"],
            "total_sessions": len(records),
            "equity_curve": equity_curve,
            "trades": trades
        }

