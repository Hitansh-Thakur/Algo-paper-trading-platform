import os
import sys
import logging
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from nse_provider import NSEProvider
from trading_engine import TradingEngine
from historical_data_service import HistoricalDataService
from backtesting_engine import BacktestingEngine

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("OptionTradingBackend")

app = Flask(__name__)
# Enable CORS for all domains so the frontend bot / web UI can call from any origin (e.g. Vite, React, Vue, or localhost)
CORS(app)

# Initialize data provider, paper trading engine, and historical service
nse_provider = NSEProvider(cache_ttl_seconds=3)
trading_engine = TradingEngine(nse_provider=nse_provider)
historical_service = HistoricalDataService()

AVAILABLE_BACKTEST_STRATEGIES = [
    {
        "id": "NIFTY_917_MOMENTUM_CALL",
        "name": "NIFTY Opening Momentum V2 (Cash Spot + Options)",
        "category": "Options Buying",
        "description": "NIFTY Opening Momentum V2: Checks 09:15 and 09:16 spot candles (both green, C2 close > C1 close, C2 close in upper 25% of range). Computes Opening Range (ORH/ORL). Monitors for breakout candle closing above ORH from 09:17 to 09:25 AM. Enters ATM or 1-Strike ITM Call option at next minute open using 100% real option bars. Exits at +₹1,500 target, -₹1,000 SL (conservative collision assumption), or mandatory 09:30 AM cutoff.",
        "default_params": {
            "initial_capital": 200000,
            "target_profit_inr": 1500.0,
            "stop_loss_inr": 1000.0,
            "strike_selection": "ATM",
            "candle_strength_pct": 75.0,
            "entry_start_time": "09:17",
            "max_entry_time": "09:25",
            "min_option_volume": 0,
            "slippage_pts": 0.0,
            "lot_size": 25,
            "lots": 1,
            "brokerage": 20.0
        }
    },
    {
        "id": "SHORT_STRADDLE_WEEKLY",
        "name": "Weekly ATM Short Straddle",
        "category": "Options Selling",
        "description": "Sells weekly ATM Call & Put to systematically harvest theta decay. Exits on expiry day or on predefined Stop Loss / Target Profit.",
        "default_params": {
            "initial_capital": 500000,
            "stop_loss_pct": 30.0,
            "target_decay_pct": 60.0,
            "lot_size": 25,
            "brokerage": 20.0
        }
    },
    {
        "id": "SHORT_STRANGLE_WEEKLY",
        "name": "Weekly OTM Short Strangle",
        "category": "Options Selling",
        "description": "Sells OTM Call (+offset) and OTM Put (-offset) with a wider safety margin and higher probability of profit (POP).",
        "default_params": {
            "initial_capital": 500000,
            "otm_offset": 200.0,
            "stop_loss_pct": 40.0,
            "lot_size": 25,
            "brokerage": 20.0
        }
    },
    {
        "id": "TREND_OPTION_BUYING",
        "name": "Trend-Following Option Buying (SL & Target)",
        "category": "Options Buying",
        "description": "Buys ATM Call on bullish EMA/RSI momentum and ATM Put on bearish momentum. Strict Stop Loss and Take Profit risk management.",
        "default_params": {
            "initial_capital": 200000,
            "fast_ema": 9,
            "slow_ema": 21,
            "target_pct": 35.0,
            "stop_loss_pct": 20.0,
            "lot_size": 25,
            "brokerage": 20.0
        }
    },
    {
        "id": "EMA_CROSSOVER",
        "name": "Dual EMA Trend Following (Golden/Death Cross)",
        "category": "Technical Indicator",
        "description": "Long on Fast EMA crossing above Slow EMA; exits on Death Cross.",
        "default_params": {
            "initial_capital": 500000,
            "fast_ema": 20,
            "slow_ema": 50,
            "lot_size": 25,
            "brokerage": 20.0
        }
    },
    {
        "id": "RSI_MEAN_REVERSION",
        "name": "RSI Mean Reversion (Overbought / Oversold)",
        "category": "Technical Indicator",
        "description": "Buys when RSI drops below oversold threshold; exits when overbought or on stop loss.",
        "default_params": {
            "initial_capital": 500000,
            "rsi_period": 14,
            "oversold": 30.0,
            "overbought": 70.0,
            "lot_size": 25,
            "brokerage": 20.0
        }
    },
    {
        "id": "DONCHIAN_BREAKOUT",
        "name": "Donchian 20-Day High Breakout (Turtle)",
        "category": "Technical Indicator",
        "description": "Enters Long when Close breaks 20-day High; exits when Close breaks below 10-day Low.",
        "default_params": {
            "initial_capital": 500000,
            "breakout_period": 20,
            "exit_period": 10,
            "lot_size": 25,
            "brokerage": 20.0
        }
    }
]

FRONTEND_DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend", "dist")

@app.route("/", methods=["GET"])
def api_index():
    """Serves React web terminal UI for browser requests, or returns API metadata directory."""
    accept_header = request.headers.get("Accept", "")
    if "text/html" in accept_header and os.path.exists(os.path.join(FRONTEND_DIST, "index.html")):
        return send_from_directory(FRONTEND_DIST, "index.html")

    return jsonify({
        "name": "NIFTY 50 Option Chain & Paper Trading API",
        "description": "Live NSE Nifty 50 option chain backend powered by pnsea library with complete paper trading capabilities.",
        "version": "1.0.0",
        "endpoints": {
            "GET /api/docs": "Complete API documentation with schemas and examples",
            "GET /api/indices": "List supported tradeable indices and lot sizes",
            "GET /api/option-chain?symbol=NIFTY&expiry=09-Nov-2026": "Fetch live option chain with spot, strikes, PCR, ATM, and CE/PE metrics",
            "GET /api/quote?symbol=NIFTY&expiry=...&strike=23800&option_type=CE": "Fetch real-time LTP and quote for a specific contract",
            "GET /api/account": "Get paper trading account summary, open positions with live P&L, order book, and trades",
            "POST /api/order": "Place BUY or SELL order for any CE/PE option",
            "POST /api/position/close": "Square off an open position at current market price",
            "POST /api/account/reset": "Reset paper trading account balance (default ₹10,00,000)"
        }
    })

@app.route("/assets/<path:filename>")
def serve_assets(filename):
    """Serves React static assets from frontend/dist/assets."""
    return send_from_directory(os.path.join(FRONTEND_DIST, "assets"), filename)

@app.route("/api/docs", methods=["GET"])
def api_docs():
    """Detailed API documentation for frontend bots / developers."""
    return jsonify({
        "api_title": "Nifty 50 Live Paper Trading REST API",
        "base_url": "http://127.0.0.1:5000",
        "routes": [
            {
                "path": "/api/indices",
                "method": "GET",
                "description": "Returns supported indices (NIFTY, BANKNIFTY, etc.) and lot sizes.",
                "example_response": {
                    "status": "success",
                    "indices": [
                        {"symbol": "NIFTY", "name": "NIFTY 50", "lot_size": 25},
                        {"symbol": "BANKNIFTY", "name": "BANK NIFTY", "lot_size": 15}
                    ]
                }
            },
            {
                "path": "/api/option-chain",
                "method": "GET",
                "description": "Fetches live NSE option chain for an index.",
                "query_params": {
                    "symbol": "Index symbol (default: 'NIFTY')",
                    "expiry": "Expiry date string e.g. '09-Nov-2026' (optional; defaults to nearest expiry)",
                    "force": "boolean 'true'/'false' to bypass cache (default: false)"
                },
                "example_response": {
                    "status": "success",
                    "data": {
                        "symbol": "NIFTY",
                        "spot_price": 23776.35,
                        "atm_strike": 23800,
                        "expiry_date": "09-Nov-2026",
                        "all_expiries": ["09-Nov-2026", "17-Nov-2026"],
                        "pcr": 0.85,
                        "total_call_oi": 1500000,
                        "total_put_oi": 1275000,
                        "strikes": [
                            {
                                "strikePrice": 23800,
                                "is_atm": True,
                                "CE": {
                                    "lastPrice": 157.9,
                                    "openInterest": 126414,
                                    "changeinOpenInterest": 75326,
                                    "impliedVolatility": 13.98,
                                    "totalTradedVolume": 1448565,
                                    "buyPrice": 157.6,
                                    "sellPrice": 157.95,
                                    "buyQty": 325,
                                    "sellQty": 195,
                                    "is_itm": False
                                },
                                "PE": {
                                    "lastPrice": 202.2,
                                    "openInterest": 96170,
                                    "changeinOpenInterest": 67562,
                                    "impliedVolatility": 18.53,
                                    "totalTradedVolume": 1824047,
                                    "buyPrice": 201.65,
                                    "sellPrice": 202.15,
                                    "buyQty": 325,
                                    "sellQty": 325,
                                    "is_itm": True
                                }
                            }
                        ]
                    }
                }
            },
            {
                "path": "/api/quote",
                "method": "GET",
                "description": "Get real-time price for a single contract.",
                "query_params": {
                    "symbol": "NIFTY",
                    "expiry": "09-Nov-2026",
                    "strike": 23800,
                    "option_type": "CE"
                },
                "example_response": {
                    "status": "success",
                    "symbol": "NIFTY",
                    "expiry": "09-Nov-2026",
                    "strike": 23800,
                    "option_type": "CE",
                    "ltp": 157.9
                }
            },
            {
                "path": "/api/account",
                "method": "GET",
                "description": "Returns paper account metrics, open positions with live P&L, orders, and closed trades.",
                "example_response": {
                    "status": "success",
                    "portfolio": {
                        "initial_balance": 1000000.0,
                        "cash_balance": 996052.5,
                        "used_margin": 0.0,
                        "available_margin": 996052.5,
                        "realized_pnl": 0.0,
                        "unrealized_pnl": 125.0,
                        "total_pnl": 125.0,
                        "total_pnl_pct": 0.01,
                        "portfolio_value": 1000125.0,
                        "positions_count": 1,
                        "positions": [
                            {
                                "id": "POS-A1B2C3D4",
                                "symbol": "NIFTY",
                                "expiry": "09-Nov-2026",
                                "strike": 23800,
                                "option_type": "CE",
                                "side": "BUY",
                                "quantity": 25,
                                "lot_size": 25,
                                "avg_price": 157.9,
                                "current_ltp": 162.9,
                                "current_value": 4072.5,
                                "unrealized_pnl": 125.0,
                                "pnl_pct": 3.17,
                                "entry_time": "2026-11-04 12:15:00"
                            }
                        ]
                    }
                }
            },
            {
                "path": "/api/order",
                "method": "POST",
                "description": "Places a BUY or SELL order for any CE/PE option.",
                "request_body": {
                    "symbol": "NIFTY",
                    "expiry": "09-Nov-2026",
                    "strike": 23800,
                    "option_type": "CE",
                    "side": "BUY",
                    "quantity": 25,
                    "lot_size": 25,
                    "order_price": 157.9
                },
                "example_response": {
                    "status": "success",
                    "message": "Successfully placed BUY order for 25 qty (strike 23800.0 CE) @ ₹157.90",
                    "order": {
                        "order_id": "ORD-1730000000",
                        "status": "EXECUTED"
                    }
                }
            },
            {
                "path": "/api/position/close",
                "method": "POST",
                "description": "Squares off an open position at current market LTP.",
                "request_body": {
                    "position_id": "POS-A1B2C3D4",
                    "quantity": 25
                },
                "example_response": {
                    "status": "success",
                    "message": "Closed BUY position of 25 qty @ ₹162.90. P&L: ₹+125.00 (+3.17%)"
                }
            },
            {
                "path": "/api/account/reset",
                "method": "POST",
                "description": "Resets paper trading account capital.",
                "request_body": {
                    "initial_capital": 1000000
                },
                "example_response": {
                    "status": "success",
                    "message": "Account reset to ₹1,000,000.00"
                }
            }
        ]
    })

@app.route("/api/indices", methods=["GET"])
def get_indices():
    """Returns supported indices and metadata."""
    try:
        indices = nse_provider.get_supported_indices()
        return jsonify({"status": "success", "indices": indices})
    except Exception as e:
        logger.error(f"Error fetching indices: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/option-chain", methods=["GET"])
def get_option_chain():
    """
    Returns live option chain for symbol and expiry date.
    Query params:
      - symbol: default 'NIFTY'
      - expiry: default nearest expiry
      - force: default false
    """
    symbol = request.args.get("symbol", "NIFTY").upper()
    expiry = request.args.get("expiry", None)
    force = request.args.get("force", "false").lower() == "true"

    try:
        chain_data = nse_provider.get_option_chain(symbol=symbol, expiry_date=expiry, force_refresh=force)
        if not chain_data:
            real_chain = historical_service.real_2024.get_real_option_chain(expiry_str=expiry)
            if real_chain:
                return jsonify({"status": "success", "data": real_chain, "is_historical_real": True})
            return jsonify({"status": "error", "message": "Failed to fetch option chain from NSE. Please retry in a moment."}), 502
        return jsonify({"status": "success", "data": chain_data})
    except Exception as e:
        logger.error(f"Error getting option chain: {e}")
        real_chain = historical_service.real_2024.get_real_option_chain(expiry_str=expiry)
        if real_chain:
            return jsonify({"status": "success", "data": real_chain, "is_historical_real": True})
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/options/candles", methods=["GET"])
@app.route("/api/candles", methods=["GET"])
def get_option_candles():
    """
    Returns real resampled historical candles for a specific option contract from the 2024 real dataset.
    Query params:
      - strike: strike price e.g. 21750 (required)
      - option_type: 'CE' or 'PE' (default: 'CE')
      - date: trade date e.g. '2024-01-05' (default: latest available 2024 trading day)
      - expiry: expiry string e.g. '11JAN24' or '11-Jan-2024' (optional; auto-resolved)
      - timeframe: '1m', '3m', '5m', '15m', '30m', '1h' (default: '5m')
    """
    strike_str = request.args.get("strike")
    if not strike_str:
        return jsonify({"status": "error", "message": "strike parameter is required"}), 400

    try:
        strike = float(strike_str)
    except ValueError:
        return jsonify({"status": "error", "message": "Invalid strike parameter"}), 400

    option_type = request.args.get("option_type", "CE").upper()
    date_str = request.args.get("date")
    expiry = request.args.get("expiry")
    timeframe = request.args.get("timeframe", "5m").lower()

    if not date_str:
        days = historical_service.real_2024.get_trading_days()
        date_str = days[-1] if days else "2024-12-31"

    candles = historical_service.real_2024.get_option_candles(
        trade_date_str=date_str,
        strike=strike,
        option_type=option_type,
        expiry_str=expiry,
        timeframe=timeframe
    )

    return jsonify({
        "status": "success",
        "symbol": request.args.get("symbol", "NIFTY").upper(),
        "strike": strike,
        "option_type": option_type,
        "date": date_str,
        "timeframe": timeframe,
        "candles_count": len(candles),
        "candles": candles
    })

@app.route("/api/quote", methods=["GET"])
def get_quote():
    """Returns real-time LTP quote for a specific option."""
    symbol = request.args.get("symbol", "NIFTY").upper()
    expiry = request.args.get("expiry")
    strike = request.args.get("strike")
    option_type = request.args.get("option_type", "CE").upper()

    if not expiry or not strike:
        return jsonify({"status": "error", "message": "Missing expiry or strike parameter"}), 400

    try:
        ltp = nse_provider.get_ltp(symbol, expiry, float(strike), option_type)
        return jsonify({
            "status": "success",
            "symbol": symbol,
            "expiry": expiry,
            "strike": float(strike),
            "option_type": option_type,
            "ltp": ltp
        })
    except Exception as e:
        logger.error(f"Error getting quote: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/account", methods=["GET"])
@app.route("/api/portfolio", methods=["GET"])
def get_account():
    """Returns paper trading account summary, positions with live P&L, orders, and closed trades."""
    try:
        summary = trading_engine.get_portfolio_summary()
        return jsonify({"status": "success", "portfolio": summary})
    except Exception as e:
        logger.error(f"Error fetching portfolio: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/order", methods=["POST"])
def place_order():
    """
    Places a BUY or SELL order.
    Body JSON:
      symbol: "NIFTY",
      expiry: "09-Nov-2026",
      strike: 23800,
      option_type: "CE" or "PE",
      side: "BUY" or "SELL",
      quantity: 25,
      lot_size: 25 (optional),
      order_price: 157.9 (optional)
    """
    data = request.get_json() or {}
    symbol = data.get("symbol", "NIFTY").upper()
    expiry = data.get("expiry")
    strike = data.get("strike")
    option_type = data.get("option_type", "").upper()
    side = data.get("side", "").upper()
    quantity = data.get("quantity")
    lot_size = data.get("lot_size", 25)
    order_price = data.get("order_price", None)
    stop_loss = data.get("stop_loss", None)
    target = data.get("target", None)

    if not expiry or strike is None or not option_type or not side or not quantity:
        return jsonify({
            "status": "error",
            "message": "Missing required fields: (symbol, expiry, strike, option_type, side, quantity)"
        }), 400

    try:
        result = trading_engine.place_order(
            symbol=symbol,
            expiry=expiry,
            strike=strike,
            option_type=option_type,
            side=side,
            quantity=quantity,
            order_price=order_price,
            lot_size=lot_size,
            stop_loss=stop_loss,
            target=target
        )
        status_code = 200 if result.get("status") == "success" else 400
        return jsonify(result), status_code
    except Exception as e:
        logger.error(f"Error placing order: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/position/update", methods=["POST"])
def update_position():
    """Updates stop loss and target for an active position."""
    data = request.get_json() or {}
    position_id = data.get("position_id")
    stop_loss = data.get("stop_loss")
    target = data.get("target")

    if not position_id:
        return jsonify({"status": "error", "message": "Position ID is required"}), 400

    try:
        result = trading_engine.update_position_sl_tp(
            position_id=position_id,
            stop_loss=stop_loss,
            target=target
        )
        status_code = 200 if result.get("status") == "success" else 400
        return jsonify(result), status_code
    except Exception as e:
        logger.error(f"Error updating position: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/position/close", methods=["POST"])
def close_position():
    """
    Squares off an open position at current market LTP.
    Body JSON:
      position_id: "POS-...",
      quantity: 25 (optional; if omitted closes entire position)
    """
    data = request.get_json() or {}
    position_id = data.get("position_id")
    quantity = data.get("quantity", None)

    if not position_id:
        return jsonify({"status": "error", "message": "Position ID is required"}), 400

    try:
        result = trading_engine.close_position(position_id=position_id, quantity_to_close=quantity)
        status_code = 200 if result.get("status") == "success" else 400
        return jsonify(result), status_code
    except Exception as e:
        logger.error(f"Error closing position: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/account/settings", methods=["GET", "POST"])
def account_settings():
    """Gets or updates paper trading account settings: balance, brokerage."""
    if request.method == "POST":
        data = request.get_json() or {}
        balance = data.get("balance")
        brokerage = data.get("brokerage")
        tax = data.get("tax")

        if balance is not None:
            try:
                b_val = float(balance)
                if b_val <= 0:
                    return jsonify({"status": "error", "message": "Account balance must be a positive number"}), 400
            except ValueError:
                return jsonify({"status": "error", "message": "Invalid balance value"}), 400

        try:
            res = trading_engine.update_account_settings(balance=balance, brokerage=brokerage, tax=tax)
            return jsonify(res)
        except Exception as e:
            logger.error(f"Error updating account settings: {e}")
            return jsonify({"status": "error", "message": str(e)}), 500
    else:
        try:
            summary = trading_engine.get_portfolio_summary()
            return jsonify({
                "status": "success",
                "settings": {
                    "initial_balance": summary.get("initial_balance"),
                    "cash_balance": summary.get("cash_balance"),
                    "brokerage_per_order": summary.get("brokerage_per_order", 20.0),
                    "total_charges": summary.get("total_charges", 0.0),
                    "statutory_rules": {
                        "stt_sell_percent": 0.15,
                        "exchange_txn_percent": 0.03553,
                        "sebi_turnover_percent": 0.0001,
                        "stamp_duty_buy_percent": 0.003,
                        "gst_rate_percent": 18.0
                    }
                }
            })
        except Exception as e:
            logger.error(f"Error fetching account settings: {e}")
            return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/account/reset", methods=["POST"])
def reset_account():
    """Resets paper trading account capital to any positive amount."""
    data = request.get_json() or {}
    initial_capital = data.get("initial_capital", 1000000.0)

    try:
        cap_val = float(initial_capital)
        if cap_val <= 0:
            return jsonify({"status": "error", "message": "Initial capital must be a positive number"}), 400
        result = trading_engine.reset_account(initial_capital=cap_val)
        return jsonify(result)
    except ValueError:
        return jsonify({"status": "error", "message": "Invalid capital value"}), 400
    except Exception as e:
        logger.error(f"Error resetting account: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/backtest/strategies", methods=["GET"])
def backtest_strategies():
    """Returns available backtesting strategies with metadata and default parameters."""
    return jsonify({
        "status": "success",
        "strategies": AVAILABLE_BACKTEST_STRATEGIES
    })

@app.route("/api/backtest/data/status", methods=["GET"])
def backtest_data_status():
    """Returns status of cached historical NIFTY 50 dataset."""
    status = historical_service.get_cache_status()
    return jsonify({
        "status": "success",
        "cache": status
    })

@app.route("/api/backtest/data/fetch", methods=["POST"])
def backtest_data_fetch():
    """Reloads 100% real historical NIFTY 50 dataset directly from data/2024."""
    data = request.get_json() or {}
    force = bool(data.get("force_refresh", False))

    try:
        records = historical_service.fetch_and_cache_nifty(force_refresh=force)
        return jsonify({
            "status": "success",
            "message": f"Successfully loaded {len(records)} daily sessions from local data/2024 folder.",
            "total_records": len(records),
            "start_date": records[0]["date"] if records else None,
            "end_date": records[-1]["date"] if records else None
        })
    except Exception as e:
        logger.error(f"Error loading historical data: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/backtest/run", methods=["POST"])
def backtest_run():
    """Executes a backtest for a strategy on 100% real historical 2024 NIFTY 50 data."""
    data = request.get_json() or {}
    strategy = data.get("strategy")
    params = data.get("params", {})

    if not strategy:
        return jsonify({"status": "error", "message": "Strategy ID is required"}), 400

    try:
        # Load 100% real historical records directly from data/2024
        records = historical_service.load_historical_data()
        if not records:
            return jsonify({"status": "error", "message": "No historical data found in data/2024 folder."}), 400

        engine = BacktestingEngine(records, real_service=historical_service.real_2024)
        results = engine.run_backtest(strategy, params)
        return jsonify({
            "status": "success",
            "results": results
        })
    except ValueError as ve:
        logger.warning(f"Backtest validation error: {ve}")
        return jsonify({"status": "error", "message": str(ve)}), 400
    except Exception as e:
        logger.error(f"Error executing backtest: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/strategy/execute-917", methods=["POST"])
@app.route("/api/strategy/execute-916", methods=["POST"])
def execute_strategy_917():
    """
    Executes live paper trade order for the 9:17 AM 2-Green-Candle Momentum Call Strategy:
    - Enters after 2nd 1-minute candle closes at 9:17 AM
    - Automatically finds closest OTM Call option
    - Enforces target profit (₹1,500 default) and stop loss (₹1,000 default)
    """
    data = request.get_json() or {}
    lots = int(data.get("lots", 1))
    target_profit = float(data.get("target_profit_inr", 1500.0))
    stop_loss = float(data.get("stop_loss_inr", 1000.0))

    try:
        res = trading_engine.execute_917_momentum_strategy(
            symbol="NIFTY",
            lots=lots,
            target_profit_inr=target_profit,
            stop_loss_inr=stop_loss
        )
        return jsonify(res)
    except Exception as e:
        logger.error(f"Error executing 9:17 strategy live: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/market-status", methods=["GET"])
def get_market_status():
    """
    Returns live market session status for Indian Stock Exchanges (NSE):
    Live trading hours: 9:00 AM to 3:30 PM IST, Monday to Friday.
    Market closes strictly after 3:30 PM, stopping live price fetching.
    """
    from datetime import datetime, timezone, timedelta
    ist = timezone(timedelta(hours=5, minutes=30))
    now_ist = datetime.now(ist)
    is_open = nse_provider.is_market_open()
    status_str = "OPEN" if is_open else "CLOSED"
    message = (
        "Market is currently OPEN. Live market prices are streaming."
        if is_open
        else "Market is CLOSED. Live market is only refreshed between 9:00 AM and 3:30 PM IST, Monday to Friday. Price fetching is stopped."
    )
    return jsonify({
        "status": "success",
        "is_market_open": is_open,
        "market_status": status_str,
        "current_time_ist": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
        "market_hours": "09:00 AM - 03:30 PM IST (Mon to Fri)",
        "message": message
    })

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "app": "Nifty 50 Paper Trading API",
        "provider": "pnsea",
        "is_market_open": nse_provider.is_market_open(),
        "market_status": "OPEN" if nse_provider.is_market_open() else "CLOSED"
    })

if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass
    port = int(os.environ.get("PORT", 5000))
    print(f"\n=======================================================")
    print(f"[*] Nifty 50 Paper Trading API & Terminal Running!")
    print(f"    Terminal UI: http://127.0.0.1:{port}/")
    print(f"    API Docs:    http://127.0.0.1:{port}/api/docs")
    print(f"=======================================================\n")
    app.run(host="0.0.0.0", port=port, debug=False, threaded=True)
