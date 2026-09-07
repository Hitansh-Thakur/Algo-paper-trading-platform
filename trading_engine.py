import os
import json
import time
import uuid
import logging
from threading import Lock
from datetime import datetime

logger = logging.getLogger(__name__)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
PORTFOLIO_FILE = os.path.join(DATA_DIR, "portfolio.json")

DEFAULT_BALANCE = 1000000.0  # ₹10,00,000 (10 Lakhs)
MARGIN_PER_LOT_SELL = 100000.0  # ₹1,00,000 required margin to write 1 lot of options

# Equity Options Statutory Regulatory Charges (Equity_Options / INR)
# Calculation Basis: Premium Value (Option Price × Quantity)
GST_RATE_PERCENT = 18.0
STT_SELL_PERCENT = 0.15          # 0.15% on sell-side premium value (0% on buy)
NSE_TXN_PERCENT = 0.03553        # 0.03553% on both legs
SEBI_TURNOVER_PERCENT = 0.0001   # 0.0001% (₹10 / Crore) on both legs
STAMP_DUTY_BUY_PERCENT = 0.003   # 0.003% (₹300 / Crore) on buy-side premium value (0% on sell)

class TradingEngine:
    """
    Paper Trading Engine managing account balance, positions, orders,
    margin calculations, live P&L computation, and persistent storage.
    """
    def __init__(self, nse_provider, portfolio_file=PORTFOLIO_FILE):
        self.nse_provider = nse_provider
        self.portfolio_file = portfolio_file
        self.lock = Lock()
        
        os.makedirs(os.path.dirname(self.portfolio_file), exist_ok=True)
        self._load_portfolio()

    def _load_portfolio(self):
        with self.lock:
            if os.path.exists(self.portfolio_file):
                try:
                    with open(self.portfolio_file, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        self.initial_balance = float(data.get("initial_balance", DEFAULT_BALANCE))
                        self.cash_balance = float(data.get("cash_balance", DEFAULT_BALANCE))
                        self.used_margin = float(data.get("used_margin", 0.0))
                        self.realized_pnl = float(data.get("realized_pnl", 0.0))
                        self.brokerage_per_order = float(data.get("brokerage_per_order", 20.0))
                        self.tax_per_order = float(data.get("tax_per_order", 10.0))
                        self.total_charges = float(data.get("total_charges", 0.0))
                        self.positions = data.get("positions", [])
                        self.orders = data.get("orders", [])
                        self.trades = data.get("trades", [])
                        logger.info("Portfolio loaded from disk.")
                        return
                except Exception as e:
                    logger.error(f"Error loading portfolio: {e}")

            # Defaults
            self.initial_balance = DEFAULT_BALANCE
            self.cash_balance = DEFAULT_BALANCE
            self.used_margin = 0.0
            self.realized_pnl = 0.0
            self.brokerage_per_order = 20.0
            self.tax_per_order = 10.0
            self.total_charges = 0.0
            self.positions = []
            self.orders = []
            self.trades = []
            self._save_portfolio_unlocked()

    def _save_portfolio_unlocked(self):
        try:
            data = {
                "initial_balance": self.initial_balance,
                "cash_balance": self.cash_balance,
                "used_margin": self.used_margin,
                "realized_pnl": self.realized_pnl,
                "brokerage_per_order": self.brokerage_per_order,
                "tax_per_order": self.tax_per_order,
                "total_charges": self.total_charges,
                "positions": self.positions,
                "orders": self.orders,
                "trades": self.trades,
                "updated_at": datetime.now().isoformat()
            }
            with open(self.portfolio_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error saving portfolio: {e}")

    def calculate_order_charges(self, side: str, price: float, quantity: int, brokerage: float = None) -> dict:
        """
        Calculates statutory regulatory charges and brokerage for an individual options order based on premium value:
        - Calculation basis: Premium Value = Option Price × Quantity (not strike price)
        - Brokerage: flat per executed order (customizable variable, default self.brokerage_per_order)
        - STT: 0.15% on SELL-side premium value strictly (0% on buy)
        - Exchange Txn (NSE): 0.03553% on both legs
        - SEBI Turnover: 0.0001% on both legs (₹10 / Crore)
        - Stamp Duty: 0.003% on BUY-side premium value strictly (₹300 / Crore)
        - GST: 18.0% on (Brokerage + Exchange Txn + SEBI Turnover)
        """
        premium = round(max(0.0, float(price)) * max(1, int(quantity)), 2)
        b_rate = self.brokerage_per_order if brokerage is None else max(0.0, float(brokerage))
        side_upper = str(side).upper()

        stt = round(premium * (STT_SELL_PERCENT / 100.0), 2) if side_upper == "SELL" else 0.0
        exchange_txn = round(premium * (NSE_TXN_PERCENT / 100.0), 2)
        sebi_turnover = round(premium * (SEBI_TURNOVER_PERCENT / 100.0), 4)
        stamp_duty = round(premium * (STAMP_DUTY_BUY_PERCENT / 100.0), 2) if side_upper == "BUY" else 0.0

        gst_base = b_rate + exchange_txn + sebi_turnover
        gst = round(gst_base * (GST_RATE_PERCENT / 100.0), 2)

        total = round(b_rate + stt + exchange_txn + round(sebi_turnover, 2) + stamp_duty + gst, 2)

        return {
            "premium_value": premium,
            "brokerage": round(b_rate, 2),
            "stt": stt,
            "exchange_txn": exchange_txn,
            "sebi_turnover": round(sebi_turnover, 2),
            "stamp_duty": stamp_duty,
            "gst": gst,
            "total": total
        }

    def update_account_settings(self, balance=None, brokerage=None, tax=None):
        """Updates account balance (any positive amount) and per-trade brokerage."""
        with self.lock:
            if balance is not None:
                new_bal = max(1.0, float(balance))
                diff = new_bal - self.initial_balance
                self.initial_balance = new_bal
                self.cash_balance = max(0.0, self.cash_balance + diff)
            if brokerage is not None:
                self.brokerage_per_order = max(0.0, float(brokerage))
            if tax is not None:
                self.tax_per_order = max(0.0, float(tax))
            self._save_portfolio_unlocked()
            return {
                "status": "success",
                "message": "Account settings updated successfully",
                "settings": {
                    "initial_balance": self.initial_balance,
                    "cash_balance": self.cash_balance,
                    "brokerage_per_order": self.brokerage_per_order,
                    "total_charges": self.total_charges
                }
            }

    def reset_account(self, initial_capital=DEFAULT_BALANCE, brokerage=None, tax=None):
        """Resets paper trading account to any positive capital amount."""
        with self.lock:
            capital = max(1.0, float(initial_capital))
            self.initial_balance = capital
            self.cash_balance = capital
            self.used_margin = 0.0
            self.realized_pnl = 0.0
            if brokerage is not None:
                self.brokerage_per_order = max(0.0, float(brokerage))
            if tax is not None:
                self.tax_per_order = max(0.0, float(tax))
            self.total_charges = 0.0
            self.positions = []
            self.orders = []
            self.trades = []
            self._save_portfolio_unlocked()
            return {"status": "success", "message": f"Account reset to ₹{capital:,.2f}"}

    def place_order(self, symbol, expiry, strike, option_type, side, quantity, order_price=None, lot_size=25, stop_loss=None, target=None):
        """
        Places a BUY or SELL order for an option.
        - symbol: 'NIFTY'
        - expiry: '09-Nov-2026'
        - strike: float (e.g. 23800)
        - option_type: 'CE' or 'PE'
        - side: 'BUY' or 'SELL'
        - quantity: int (must be multiple of lot_size or positive integer)
        - stop_loss: float or None
        - target: float or None
        """
        with self.lock:
            strike = float(strike)
            option_type = option_type.upper()
            side = side.upper()
            quantity = int(quantity)

            sl_val = float(stop_loss) if stop_loss is not None and float(stop_loss) > 0 else None
            tp_val = float(target) if target is not None and float(target) > 0 else None

            if quantity <= 0:
                return {"status": "error", "message": "Quantity must be greater than 0"}

            # Get live price if not provided
            if order_price is None or float(order_price) <= 0:
                current_ltp = self.nse_provider.get_ltp(symbol, expiry, strike, option_type)
                if current_ltp <= 0:
                    return {"status": "error", "message": f"Could not determine valid live price for {symbol} {strike} {option_type}"}
                execution_price = current_ltp
            else:
                execution_price = float(order_price)

            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            total_premium = round(execution_price * quantity, 2)
            lots = quantity / lot_size

            # Calculate statutory charges on premium value
            charges_breakdown = self.calculate_order_charges(side, execution_price, quantity)
            order_charges = charges_breakdown["total"]

            if side == "BUY":
                # Option Buyer pays the total premium upfront + statutory charges
                total_cash_needed = total_premium + order_charges
                if self.cash_balance < total_cash_needed:
                    return {
                        "status": "error",
                        "message": f"Insufficient cash balance. Required: ₹{total_cash_needed:,.2f} (including ₹{order_charges:.2f} statutory charges & brokerage), Available: ₹{self.cash_balance:,.2f}"
                    }
                # Deduct premium and charges
                self.cash_balance -= total_cash_needed
                self.total_charges += order_charges
                margin_locked = total_premium

            elif side == "SELL":
                # Option Seller receives premium, but must hold SPAN/Exposure margin
                required_margin = round(lots * MARGIN_PER_LOT_SELL, 2)
                available_margin = self.cash_balance - self.used_margin
                if available_margin < required_margin:
                    return {
                        "status": "error",
                        "message": f"Insufficient margin to sell/write options. Required: ₹{required_margin:,.2f}, Available: ₹{available_margin:,.2f}"
                    }
                # Credit premium, lock margin, deduct charges
                self.used_margin += required_margin
                self.cash_balance = self.cash_balance + total_premium - order_charges
                self.total_charges += order_charges
                margin_locked = required_margin
            else:
                return {"status": "error", "message": f"Invalid side: {side}"}

            # Update or create Position
            existing_pos = None
            for pos in self.positions:
                if (pos["symbol"] == symbol and
                    pos["expiry"] == expiry and
                    pos["strike"] == strike and
                    pos["option_type"] == option_type and
                    pos["side"] == side):
                    existing_pos = pos
                    break

            order_id = f"ORD-{int(time.time()*1000)}"
            if existing_pos:
                # Average up/down
                old_qty = existing_pos["quantity"]
                old_avg = existing_pos["avg_price"]
                new_qty = old_qty + quantity
                new_avg = round(((old_avg * old_qty) + (execution_price * quantity)) / new_qty, 2)
                existing_pos["quantity"] = new_qty
                existing_pos["avg_price"] = new_avg
                existing_pos["margin_locked"] += margin_locked
                if sl_val is not None:
                    existing_pos["stop_loss"] = sl_val
                if tp_val is not None:
                    existing_pos["target"] = tp_val
                position_id = existing_pos["id"]
            else:
                position_id = f"POS-{uuid.uuid4().hex[:8].upper()}"
                new_position = {
                    "id": position_id,
                    "symbol": symbol,
                    "expiry": expiry,
                    "strike": strike,
                    "option_type": option_type,
                    "side": side,
                    "quantity": quantity,
                    "lot_size": lot_size,
                    "avg_price": execution_price,
                    "margin_locked": margin_locked,
                    "entry_time": now_str,
                    "current_ltp": execution_price,
                    "stop_loss": sl_val,
                    "target": tp_val,
                    "unrealized_pnl": 0.0,
                    "pnl_pct": 0.0
                }
                self.positions.append(new_position)

            # Record Order
            order_record = {
                "order_id": order_id,
                "timestamp": now_str,
                "symbol": symbol,
                "expiry": expiry,
                "strike": strike,
                "option_type": option_type,
                "side": side,
                "quantity": quantity,
                "lots": lots,
                "price": execution_price,
                "total_value": total_premium,
                "stop_loss": sl_val,
                "target": tp_val,
                "charges": order_charges,
                "charges_breakdown": charges_breakdown,
                "brokerage": charges_breakdown["brokerage"],
                "stt": charges_breakdown["stt"],
                "exchange_txn": charges_breakdown["exchange_txn"],
                "sebi_turnover": charges_breakdown["sebi_turnover"],
                "stamp_duty": charges_breakdown["stamp_duty"],
                "gst": charges_breakdown["gst"],
                "action": "ENTRY",
                "status": "EXECUTED"
            }
            self.orders.insert(0, order_record)

            self._save_portfolio_unlocked()
            return {
                "status": "success",
                "message": f"Successfully placed {side} order for {quantity} qty (strike {strike} {option_type}) @ ₹{execution_price:.2f}" +
                           (f" [SL: ₹{sl_val}]" if sl_val else "") +
                           (f" [Target: ₹{tp_val}]" if tp_val else ""),
                "order": order_record
            }

    def update_position_sl_tp(self, position_id, stop_loss=None, target=None):
        """Updates stop loss and target price for an active position."""
        with self.lock:
            for p in self.positions:
                if p["id"] == position_id:
                    if stop_loss is not None:
                        p["stop_loss"] = float(stop_loss) if float(stop_loss) > 0 else None
                    if target is not None:
                        p["target"] = float(target) if float(target) > 0 else None
                    self._save_portfolio_unlocked()
                    return {
                        "status": "success",
                        "message": f"Updated SL/Target for {p['symbol']} {p['strike']} {p['option_type']}",
                        "position": p
                    }
            return {"status": "error", "message": "Position not found"}

    def _close_position_unlocked(self, position_id, quantity_to_close=None, reason="MANUAL_EXIT", exit_price_override=None):
        target_pos = None
        pos_index = -1
        for i, p in enumerate(self.positions):
            if p["id"] == position_id:
                target_pos = p
                pos_index = i
                break

        if not target_pos:
            return {"status": "error", "message": "Position not found"}

        total_qty = target_pos["quantity"]
        if quantity_to_close is None or quantity_to_close >= total_qty:
            close_qty = total_qty
            is_full_close = True
        else:
            close_qty = int(quantity_to_close)
            is_full_close = False

        symbol = target_pos["symbol"]
        expiry = target_pos["expiry"]
        strike = target_pos["strike"]
        option_type = target_pos["option_type"]
        side = target_pos["side"]
        avg_price = target_pos["avg_price"]
        lot_size = target_pos.get("lot_size", 25)

        # Get latest LTP
        if exit_price_override is not None and float(exit_price_override) > 0:
            current_ltp = float(exit_price_override)
        else:
            current_ltp = self.nse_provider.get_ltp(symbol, expiry, strike, option_type)
            if current_ltp <= 0:
                current_ltp = target_pos.get("current_ltp", avg_price)

        exit_price = current_ltp
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        # Calculate PnL and cash adjustments
        if side == "BUY":
            proceeds = round(exit_price * close_qty, 2)
            pnl = round((exit_price - avg_price) * close_qty, 2)
            pnl_pct = round(((exit_price - avg_price) / avg_price) * 100, 2) if avg_price > 0 else 0
            self.cash_balance += proceeds
            ratio = close_qty / total_qty
            target_pos["margin_locked"] -= (target_pos["margin_locked"] * ratio)

        elif side == "SELL":
            buyback_cost = round(exit_price * close_qty, 2)
            pnl = round((avg_price - exit_price) * close_qty, 2)
            pnl_pct = round(((avg_price - exit_price) / avg_price) * 100, 2) if avg_price > 0 else 0
            
            ratio = close_qty / total_qty
            released_margin = round(target_pos["margin_locked"] * ratio, 2)
            self.used_margin = max(0.0, self.used_margin - released_margin)
            target_pos["margin_locked"] -= released_margin
            self.cash_balance -= buyback_cost

        # Calculate statutory exit charges on closing premium value
        exit_side = "SELL" if side == "BUY" else "BUY"
        exit_charges_breakdown = self.calculate_order_charges(exit_side, exit_price, close_qty)
        exit_charges = exit_charges_breakdown["total"]
        self.cash_balance = max(0.0, round(self.cash_balance - exit_charges, 2))
        self.total_charges += exit_charges
        net_pnl = round(pnl - exit_charges, 2)
        self.realized_pnl += net_pnl

        # Record Trade
        trade_record = {
            "trade_id": f"TRD-{int(time.time()*1000)}",
            "symbol": symbol,
            "expiry": expiry,
            "strike": strike,
            "option_type": option_type,
            "side": side,
            "quantity": close_qty,
            "entry_price": avg_price,
            "exit_price": exit_price,
            "entry_time": target_pos["entry_time"],
            "exit_time": now_str,
            "gross_pnl": pnl,
            "charges": exit_charges,
            "charges_breakdown": exit_charges_breakdown,
            "pnl": net_pnl,
            "pnl_pct": pnl_pct,
            "exit_reason": reason
        }
        self.trades.insert(0, trade_record)

        # Record Order
        exit_order = {
            "order_id": f"ORD-{int(time.time()*1000)}",
            "timestamp": now_str,
            "symbol": symbol,
            "expiry": expiry,
            "strike": strike,
            "option_type": option_type,
            "side": exit_side,
            "quantity": close_qty,
            "price": exit_price,
            "total_value": round(exit_price * close_qty, 2),
            "charges": exit_charges,
            "charges_breakdown": exit_charges_breakdown,
            "brokerage": exit_charges_breakdown["brokerage"],
            "stt": exit_charges_breakdown["stt"],
            "exchange_txn": exit_charges_breakdown["exchange_txn"],
            "sebi_turnover": exit_charges_breakdown["sebi_turnover"],
            "stamp_duty": exit_charges_breakdown["stamp_duty"],
            "gst": exit_charges_breakdown["gst"],
            "action": "EXIT",
            "status": "EXECUTED",
            "exit_reason": reason
        }
        self.orders.insert(0, exit_order)

        if is_full_close:
            self.positions.pop(pos_index)
        else:
            target_pos["quantity"] -= close_qty

        self._save_portfolio_unlocked()
        return {
            "status": "success",
            "message": f"Closed {side} position of {close_qty} qty @ ₹{exit_price:.2f} ({reason}). Net P&L: ₹{net_pnl:+,.2f} ({pnl_pct:+.2f}%)",
            "trade": trade_record
        }

    def close_position(self, position_id, quantity_to_close=None):
        """
        Closes an open position at current market price.
        Locks in Realized P&L, releases margin, and updates cash.
        """
        with self.lock:
            return self._close_position_unlocked(position_id, quantity_to_close=quantity_to_close, reason="MANUAL_EXIT")

    def get_portfolio_summary(self):
        """
        Calculates live P&L for all open positions using latest LTPs,
        evaluates automated Stop-Loss and Target limits,
        and aggregates account overview metrics.
        """
        with self.lock:
            total_unrealized_pnl = 0.0
            positions_data = []
            positions_to_auto_close = []

            for p in list(self.positions):
                pos = dict(p)
                symbol = pos["symbol"]
                expiry = pos["expiry"]
                strike = pos["strike"]
                option_type = pos["option_type"]
                side = pos["side"]
                qty = pos["quantity"]
                avg_price = pos["avg_price"]

                # Fetch latest LTP
                ltp = self.nse_provider.get_ltp(symbol, expiry, strike, option_type)
                if ltp <= 0:
                    ltp = pos.get("current_ltp", avg_price)

                pos["current_ltp"] = round(ltp, 2)
                p["current_ltp"] = round(ltp, 2)

                # Check Stop Loss / Target Trigger
                sl = pos.get("stop_loss")
                tp = pos.get("target")
                trigger_reason = None

                if sl is not None and float(sl) > 0:
                    sl_val = float(sl)
                    if side == "BUY" and ltp <= sl_val:
                        trigger_reason = f"STOP LOSS HIT (LTP ₹{ltp:.2f} <= SL ₹{sl_val:.2f})"
                    elif side == "SELL" and ltp >= sl_val:
                        trigger_reason = f"STOP LOSS HIT (LTP ₹{ltp:.2f} >= SL ₹{sl_val:.2f})"

                if not trigger_reason and tp is not None and float(tp) > 0:
                    tp_val = float(tp)
                    if side == "BUY" and ltp >= tp_val:
                        trigger_reason = f"TARGET HIT (LTP ₹{ltp:.2f} >= TP ₹{tp_val:.2f})"
                    elif side == "SELL" and ltp <= tp_val:
                        trigger_reason = f"TARGET HIT (LTP ₹{ltp:.2f} <= TP ₹{tp_val:.2f})"

                if trigger_reason:
                    positions_to_auto_close.append((pos["id"], trigger_reason, ltp))
                    continue

                if side == "BUY":
                    pnl = round((ltp - avg_price) * qty, 2)
                    pnl_pct = round(((ltp - avg_price) / avg_price) * 100, 2) if avg_price > 0 else 0
                    current_val = round(ltp * qty, 2)
                else:
                    pnl = round((avg_price - ltp) * qty, 2)
                    pnl_pct = round(((avg_price - ltp) / avg_price) * 100, 2) if avg_price > 0 else 0
                    current_val = round(ltp * qty, 2)

                pos["unrealized_pnl"] = pnl
                pos["pnl_pct"] = pnl_pct
                pos["current_value"] = current_val
                p["unrealized_pnl"] = pnl
                p["pnl_pct"] = pnl_pct
                total_unrealized_pnl += pnl
                positions_data.append(pos)

            # Process any auto-closed positions
            for pos_id, reason, close_ltp in positions_to_auto_close:
                logger.info(f"Triggering auto-close for position {pos_id}: {reason}")
                self._close_position_unlocked(pos_id, reason=reason, exit_price_override=close_ltp)

            total_pnl = round(self.realized_pnl + total_unrealized_pnl, 2)
            total_portfolio_value = round(self.initial_balance + total_pnl, 2)
            available_margin = round(max(0.0, self.cash_balance - self.used_margin), 2)

            return {
                "initial_balance": round(self.initial_balance, 2),
                "cash_balance": round(self.cash_balance, 2),
                "used_margin": round(self.used_margin, 2),
                "available_margin": available_margin,
                "realized_pnl": round(self.realized_pnl, 2),
                "unrealized_pnl": round(total_unrealized_pnl, 2),
                "total_pnl": total_pnl,
                "total_pnl_pct": round((total_pnl / self.initial_balance) * 100, 2) if self.initial_balance > 0 else 0,
                "portfolio_value": total_portfolio_value,
                "brokerage_per_order": round(self.brokerage_per_order, 2),
                "tax_per_order": round(self.tax_per_order, 2),
                "total_charges": round(self.total_charges, 2),
                "is_market_open": self.nse_provider.is_market_open(),
                "positions_count": len(positions_data),
                "positions": positions_data,
                "orders": self.orders[:50],  # Latest 50 orders
                "trades": self.trades[:50]   # Latest 50 closed trades
            }

    def execute_917_momentum_strategy(self, symbol="NIFTY", lots=1, target_profit_inr=1500.0, stop_loss_inr=1000.0):
        """
        Executes live paper trade for 9:17 AM Momentum Call Strategy:
        - Enters at 9:17 AM after the 2nd 1-minute candle of the day (9:16-9:17) has closed
        - Obtains current spot and nearest weekly expiry for NIFTY
        - Selects closest OTM Call (strike = (floor(spot/50) + 1) * 50)
        - Computes dynamic stop loss and profit target levels in option premium
        - Submits BUY order tagged with exact SL & Target triggers
        """
        try:
            chain_data = self.nse_provider.get_option_chain(symbol=symbol)
            spot = float(chain_data.get("spot_price") or chain_data.get("spot") or 0.0)
            expiries = chain_data.get("all_expiries") or chain_data.get("expiries") or []

            if spot <= 0 or not expiries:
                return {"status": "error", "message": "Failed to retrieve live option chain or spot price"}

            expiry = expiries[0]
            lot_size = chain_data.get("lot_size", 25)
            quantity = int(lot_size * max(1, int(lots)))

            # Calculate closest OTM Call strike (multiples of 50 strictly above spot)
            closest_otm_strike = float((int(spot // 50) + 1) * 50)

            # Get current LTP
            ltp = self.nse_provider.get_ltp(symbol, expiry, closest_otm_strike, "CE")
            if ltp <= 0:
                for item in chain_data.get("strikes", []):
                    if item.get("strikePrice") == closest_otm_strike:
                        ce_data = item.get("CE") or {}
                        ltp = float(ce_data.get("lastPrice", 0.0))
                        break

            if ltp <= 0:
                return {"status": "error", "message": f"Could not obtain LTP for {closest_otm_strike} CE"}

            # Calculate SL and TP prices for given quantity
            sl_pts = float(stop_loss_inr) / quantity
            tp_pts = float(target_profit_inr) / quantity
            sl_price = round(max(0.05, ltp - sl_pts), 2)
            tp_price = round(ltp + tp_pts, 2)

            res = self.place_order(
                symbol=symbol,
                expiry=expiry,
                strike=closest_otm_strike,
                option_type="CE",
                side="BUY",
                quantity=quantity,
                order_price=ltp,
                lot_size=lot_size,
                stop_loss=sl_price,
                target=tp_price
            )

            if res.get("status") == "success":
                res["strategy_info"] = {
                    "strategy": "NIFTY_917_MOMENTUM_CALL",
                    "entry_time": "09:17 AM",
                    "spot_at_entry": spot,
                    "closest_otm_strike": closest_otm_strike,
                    "expiry": expiry,
                    "target_profit_inr": target_profit_inr,
                    "stop_loss_inr": stop_loss_inr,
                    "target_price": tp_price,
                    "stop_loss_price": sl_price,
                    "mandatory_cutoff_time": "09:30 AM"
                }

            return res
        except Exception as e:
            logger.error(f"Error executing 9:17 momentum strategy: {e}")
            return {"status": "error", "message": str(e)}

    def execute_916_momentum_strategy(self, symbol="NIFTY", lots=1, target_profit_inr=1500.0, stop_loss_inr=1000.0):
        """Backwards compatibility alias for execute_917_momentum_strategy."""
        return self.execute_917_momentum_strategy(symbol, lots, target_profit_inr, stop_loss_inr)

