# NIFTY 50 Live Option Chain, Paper Trading & Backtesting Terminal

A full-stack **options trading, paper execution, payoff analysis, and historical strategy backtesting terminal** for Indian index derivatives (**NIFTY 50**, **BANK NIFTY**, **FINNIFTY**, **MIDCPNIFTY**).

The backend is powered by **Flask**, the [`pnsea`](https://pypi.org/project/pnsea/) Python NSE client, and a **100% real 2024 1-minute historical NSE cash & options dataset** (`data/2024/`). The frontend is built with **React 18**, **TypeScript**, **Tailwind CSS v4**, and **React Financial Charts**.

---

## Table of Contents

- [Key Features](#-key-features)
  - [1. Live NSE Option Chain & Market Hours Awareness](#1-live-nse-option-chain--market-hours-awareness)
  - [2. Option Detail, Candlestick Charts & Black-Scholes Payoff](#2-option-detail-candlestick-charts--black-scholes-payoff)
  - [3. Paper Trading Engine, SL/Target Automation & Statutory Charges](#3-paper-trading-engine-sltarget-automation--statutory-charges)
  - [4. Historical 2024 Dataset & Strategy Backtesting Engine](#4-historical-2024-dataset--strategy-backtesting-engine)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Installation & Setup](#-installation--setup)
- [Running the Application](#-running-the-application)
- [Paper Trading Mechanics & Statutory Charges](#-paper-trading-mechanics--statutory-charges)
- [Backtesting Strategies Reference](#-backtesting-strategies-reference)
- [REST API Reference](#-rest-api-reference)
- [Offline & Fallback Behavior](#-offline--fallback-behavior)
- [Disclaimer](#-disclaimer)

---

## ⚡ Key Features

### 1. Live NSE Option Chain & Market Hours Awareness
- **Multi-Index Support**: Switch seamlessly between `NIFTY` (lot size 25), `BANKNIFTY` (lot size 15), `FINNIFTY` (lot size 25), and `MIDCPNIFTY` (lot size 50) via `NSEProvider`.
- **Dual-Sided NSE Layout**: **CALLS (CE)** on the left, **STRIKE PRICE** (with an **ATM** badge) in the center, and **PUTS (PE)** on the right.
- **Real-Time Market Summary**: Displays **Spot Price**, **ATM Strike**, **PCR (Put-Call Ratio by OI)**, **Total Call/Put OI**, and **Total Call/Put Volume** across all available expiries.
- **In-The-Money (ITM) Highlighting**: Automatically highlights ITM Calls (`strike < spot`) and ITM Puts (`strike > spot`).
- **Filtering & Search**: Narrow strikes around ATM (`±10`, `±15`, `±25`, or `All`) or search directly by strike price.
- **IST Market-Hours Gating**: Tracks NSE trading hours (**09:00 AM – 03:30 PM IST, Monday–Friday**) in both backend (`NSEProvider.is_market_open()`) and frontend (`frontend/src/utils/marketHours.ts`).
  - During market hours, auto-refresh polls live data with a countdown timer and supports instant force refresh.
  - Outside market hours, `NSEProvider` serves the cached closing chain without hammering NSE servers, and if live NSE fetching is unavailable, `/api/option-chain` gracefully falls back to reconstructing a real option chain from `data/2024/`.
- **Quick Trade Triggers**: Click any strike row to open the Option Detail view, or trigger quick **BUY / SELL** order modals directly from the chain.

### 2. Option Detail, Candlestick Charts & Black-Scholes Payoff
- **Interactive Financial Charts (`OptionFinancialChart.tsx`)**:
  - Built with `react-financial-charts` using `discontinuousTimeScaleProviderBuilder`.
  - Renders **OHLC Candlesticks**, **Volume Bar Series**, **EMA 20**, and **EMA 50** overlays, plus `OHLCTooltip`, `MovingAverageTooltip`, `CrossHairCursor`, and X/Y mouse coordinates.
  - Backed by `/api/options/candles` (resampling real 1-minute 2024 option contract bars into `1m`, `5m`, `15m` in the UI, or up to `30m`/`1h`/`1d` via API, along with EMA20, EMA50, and VWAP).
- **Black-Scholes Payoff Diagram (`OptionPayoffChart.tsx`)**:
  - Toggle between Candlestick and Payoff views on the Option Detail page.
  - Models **T+0 to Expiry** payoff curves using Black-Scholes (`r = 7%`, option IV) with an interactive day-slider and spot-price hover inspection.
  - Computes **Breakeven Point**, **Max Profit**, **Max Loss**, **Probability of Profit (PoP)**, and **Net Payoff after round-trip statutory charges**.
- **Contract Analytics**:
  - Displays **Intrinsic Value** vs. **Extrinsic (Time) Value** breakdown.
  - Estimates **Option Greeks** (**Delta**, **Theta**, **Gamma**) alongside **Implied Volatility (IV)**, **Open Interest**, **OI Change**, **Volume**, and **Bid/Ask** depth (`buyPrice`, `sellPrice`, `buyQty`, `sellQty`).
- **Inline Order Ticket**: Place **Market** or **Limit** orders with lot selector, optional **Stop-Loss** and **Target** brackets, live Risk:Reward ratio calculation, and active position SL/Target editing.

### 3. Paper Trading Engine, SL/Target Automation & Statutory Charges
- **Persistent Virtual Account**: Defaults to **₹10,00,000** (₹10 Lakhs) stored in `data/portfolio.json` with thread-safe (`threading.Lock`) updates.
- **Long & Short Option Trading**:
  - **BUY (Long)**: Debits upfront option premium (`price × quantity`) plus statutory charges.
  - **SELL (Option Writing)**: Credits option premium minus statutory charges while locking **₹1,00,000 per lot** (`MARGIN_PER_LOT_SELL`) in SPAN/Exposure margin.
  - **Position Averaging**: Adding to an existing position in the same contract and side recalculates weighted average entry price and accumulates locked margin.
- **Automated Stop-Loss & Target Execution**:
  - On every `/api/account` or `/api/portfolio` poll, `TradingEngine.get_portfolio_summary()` checks each open position's live LTP against its configured `stop_loss` and `target` levels (for both `BUY` and `SELL` sides) and automatically squares off triggered positions with an audit reason (`STOP LOSS HIT` or `TARGET HIT`).
  - Existing open positions can have their SL/Target updated at any time via `/api/position/update` or the **Positions** page modal.
- **Positions, Orders & Closed Trades**:
  - **Positions Tab (`PositionsPage.tsx`)**: Displays total account value, net P&L, unrealized vs. realized P&L, available/used margin, live per-position MTM, and one-click partial or full **Square Off**.
  - **Orders & Log Tab (`OrdersPage.tsx`)**: Separate views for **Executed Orders** (showing itemized charge tooltips for Brokerage, STT, Exchange Txn, Stamp Duty, GST) and **Closed Trades Log** (gross P&L, charges, net P&L, % return, and exit reason).
- **Account Settings (`AccountSettingsModal.tsx`)**:
  - Customize starting capital to any positive amount (quick presets from ₹25K to ₹25 Lakhs or custom input).
  - Customize flat per-order **Brokerage** (default ₹20/order) with a live sample 1-lot round-trip charge breakdown preview.
  - Toggle **Market-Hours-Only** polling and reset the account cleanly.

### 4. Historical 2024 Dataset & Strategy Backtesting Engine
- **100% Real 2024 Market Dataset (`data/2024/`)**:
  - **245 trading days** of 1-minute NIFTY 50 cash index OHLCV bars (`data/2024/2024Nifty/Nifty-2024{MON}.csv`), aggregated into daily OHLCV + 20-day Historical Volatility (`hv20`).
  - **1,402 option contract CSV files** organized across `2024JAN` through `2024DEC` (`NIFTY-{EXPIRY}-{TRADEDAY}.csv`) containing 1-minute OHLCV and Open Interest per strike/right.
  - Master NSE weekly and monthly expiry calendar (`data/2024/expiry.csv`).
- **7 Built-In Backtesting Strategies** spanning **Options Buying**, **Options Selling**, and **Technical Indicators**, executed strictly against the downloaded 2024 dataset range (`2024-01-01` to `2024-12-31`, with `ALL`, `H1`, `H2`, `Q1`–`Q4`, or `CUSTOM` date presets).
- **Comprehensive Performance Analytics**:
  - Total Net P&L (₹ and %), **CAGR %**, **Annualized Sharpe Ratio** (6.5% risk-free rate), **Max Drawdown** (₹ and %), **Win Rate %**, **Profit Factor**, **Average Win / Average Loss**, **Total Statutory Charges**, and **NIFTY 50 Buy & Hold Benchmark** comparison.
  - Interactive **Equity Curve** and **Trade-by-Trade Execution Table** with Win/Loss filters and search.
- **One-Click Live 9:17 AM Momentum Strategy Execution**: Trigger a live paper trade for the `NIFTY_917_MOMENTUM_CALL` setup directly from the Backtesting UI or `/api/strategy/execute-917`.

---

## 🛠 Tech Stack

| Layer | Technology | Version / Details |
| :--- | :--- | :--- |
| **Backend Web Framework** | Python, Flask, Flask-CORS | `Flask==3.1.3`, `flask-cors==6.0.5` |
| **NSE Market Data** | `pnsea`, `requests` | `pnsea==1.2.1`, `requests==2.34.2` |
| **Data & Backtesting** | `pandas`, `numpy` | `pandas==3.1.0` |
| **Frontend Framework** | React, TypeScript | `react ^18.3.1`, TypeScript |
| **Financial Charting** | `react-financial-charts`, D3 | `react-financial-charts ^2.0.1`, `d3-format`, `d3-scale`, `d3-time`, `d3-time-format` |
| **Styling & Icons** | Tailwind CSS v4, Lucide React | `tailwindcss ^4.3.4`, `@tailwindcss/vite ^4.3.4`, `lucide-react ^1.16.0` |
| **Build Tool** | Vite | `vite ^5.4.11` |

---

## 📂 Project Structure

```text
option trading/
├── app.py                              # Flask REST API server & static frontend host (port 5000)
├── nse_provider.py                     # Thread-safe pnsea NSE wrapper, 3s chain cache & IST market hours
├── trading_engine.py                   # Paper trading engine (orders, margin, SL/TP, statutory charges, persistence)
├── historical_data_service.py          # Real2024DataService & HistoricalDataService (1-min spot & options loader)
├── backtesting_engine.py               # 7-strategy backtester, indicators (EMA/RSI), statutory fees & analytics
├── requirements.txt                    # Python dependencies (pnsea, Flask, flask-cors, pandas, requests)
├── run.bat                             # Windows batch launcher using .\venv\Scripts\python.exe
├── data/
│   ├── portfolio.json                  # Persistent paper trading account state (balance, positions, orders, trades)
│   └── 2024/                           # Real 2024 NSE 1-minute historical dataset
│       ├── expiry.csv                  # Master 2024 weekly/monthly NSE expiry dates
│       ├── 2024Nifty/                  # Monthly 1-minute NIFTY 50 cash index CSVs (245 trading days)
│       └── 2024JAN ... 2024DEC/        # 1,402 daily option contract CSVs (1-minute OHLCV & OI per strike)
└── frontend/
    ├── package.json                    # React 18, Vite 5, Tailwind CSS v4, React Financial Charts
    ├── vite.config.ts                  # Vite config with /api -> http://127.0.0.1:5000 proxy
    ├── dist/                           # Production build served automatically by Flask at /
    └── src/
        ├── App.tsx                     # Root layout, view router, modals & footer
        ├── context/
        │   └── TradingContext.tsx      # Global state, polling loop, market hours tracking & toasts
        ├── services/
        │   └── api.ts                  # Typed REST client + localStorage/simulated offline fallbacks
        ├── types/
        │   ├── trading.ts              # Portfolio, OptionChain, Order, Trade & statutory charge calculator
        │   └── backtest.ts             # Strategy metadata, EquityCurvePoint, BacktestResults & CacheStatus
        ├── utils/
        │   └── marketHours.ts          # Asia/Kolkata (IST) market session calculator
        └── components/
            ├── Navbar.tsx              # Header with Spot/ATM ticker, IST status, nav tabs, balance & reset
            ├── OrderModal.tsx          # Quick BUY/SELL order modal with SL/Target & charge breakdown
            ├── ToastContainer.tsx      # Toast notifications
            ├── OptionChain/
            │   └── OptionChainPage.tsx # Dual-sided CE/PE chain, ITM highlights, ATM filters & strike search
            ├── OptionDetail/
            │   ├── OptionDetailPage.tsx    # Contract view, Greeks, Intrinsic/Time bar & order ticket
            │   └── OptionPayoffChart.tsx   # Black-Scholes T+0 to Expiry interactive payoff & PoP analyzer
            ├── Charts/
            │   └── OptionFinancialChart.tsx # React Financial Charts OHLC + Volume + EMA 20/50
            ├── Portfolio/
            │   └── PositionsPage.tsx   # Account summary cards, live positions, SL/TP editor & square off
            ├── Orders/
            │   └── OrdersPage.tsx      # Executed Orders log (with charge breakdown) & Closed Trades history
            ├── Settings/
            │   └── AccountSettingsModal.tsx # Custom capital, flat brokerage & market-hours settings
            └── Backtesting/
                └── BacktestingPage.tsx # Strategy runner, 2024 date presets, equity curve & trade log
```

---

## 🔧 Installation & Setup

### Prerequisites
- **Python 3.10+**
- **Node.js 18+ & npm** (required only if modifying or rebuilding the React frontend; pre-built assets live in `frontend/dist/`)

### 1. Backend Setup (Python)

```bash
# Create and activate a virtual environment (Windows PowerShell / CMD)
python -m venv venv
.\venv\Scripts\activate

# Install Python dependencies
pip install -r requirements.txt
```

*(On Linux/macOS, activate with `source venv/bin/activate`.)*

### 2. Frontend Setup (Optional — for development or rebuilding `frontend/dist`)

```bash
cd frontend
npm install

# Build production bundle into frontend/dist/ (served by Flask)
npm run build
```

---

## 🚀 Running the Application

### Option 1: Production / Full-Stack Mode via Flask (Recommended)
Flask serves both the REST API (`/api/*`) and the built React terminal (`frontend/dist/`):

```bash
# Windows quick launch
.\run.bat

# Or manually with virtual environment activated
.\venv\Scripts\activate
python app.py
```

Open **[http://127.0.0.1:5000/](http://127.0.0.1:5000/)** in your browser.  
*(Set the `PORT` environment variable to override the default port `5000`.)*

### Option 2: Frontend Development Mode (Vite Hot Reload)
Run the Flask backend in one terminal and Vite in another:

```bash
# Terminal 1: Start Flask backend on port 5000
.\venv\Scripts\activate
python app.py

# Terminal 2: Start Vite dev server on port 5173
cd frontend
npm run dev
```

Open **[http://localhost:5173/](http://localhost:5173/)** in your browser.  
`frontend/vite.config.ts` automatically proxies all `/api` requests to `http://127.0.0.1:5000`.

---

## 💰 Paper Trading Mechanics & Statutory Charges

### Margin & Cash Flow Rules
- **Default Virtual Capital**: `₹10,00,000.00` (configurable to any positive amount).
- **BUY (Long Options)**: Requires `Option Price × Quantity + Order Charges` in available cash. Proceeds upon exit are credited back to `cash_balance` net of exit charges.
- **SELL (Option Writing)**: Locks **`₹1,00,000` per lot** (`MARGIN_PER_LOT_SELL`) in `used_margin`. Entry premium is credited to `cash_balance` (minus entry charges). Upon square-off, locked margin is released and buyback cost + exit charges are settled.

### Statutory Regulatory Charges (Indian Equity Options)
Both the Python backend (`trading_engine.py` & `backtesting_engine.py`) and TypeScript frontend (`frontend/src/types/trading.ts`) apply identical Indian Equity Options fee rules calculated on **Premium Value** (`Option Price × Quantity`):

| Charge Component | Rate / Formula | Applied On |
| :--- | :--- | :--- |
| **Brokerage** | Flat per executed order (default `₹20.00`, customizable) | Both BUY & SELL legs |
| **STT (Securities Transaction Tax)** | `0.15%` of premium value | **SELL** leg only (`0%` on BUY) |
| **NSE Exchange Transaction Charge** | `0.03553%` of premium value | Both BUY & SELL legs |
| **SEBI Turnover Fee** | `0.0001%` (`₹10 / Crore`) of premium value | Both BUY & SELL legs |
| **Stamp Duty** | `0.003%` (`₹300 / Crore`) of premium value | **BUY** leg only (`0%` on SELL) |
| **GST** | `18.0%` of `(Brokerage + Exchange Txn + SEBI Turnover)` | Both BUY & SELL legs |

---

## 📊 Backtesting Strategies Reference

All backtests execute against the real **2024 NIFTY 50 dataset** (`data/2024/`), include statutory charges per leg, and return equity curves alongside NIFTY 50 benchmark returns.

| Strategy ID | Name | Category | Summary & Default Parameters |
| :--- | :--- | :--- | :--- |
| `NIFTY_917_MOMENTUM_CALL` | **NIFTY Opening Momentum V2 (Cash Spot + Options)** | Options Buying | Checks `09:15` and `09:16` 1-min spot candles (both green, C2 close > C1 close, C2 close in upper 25% of range), computes Opening Range (`ORH`/`ORL`), monitors `09:17`–`09:25` breakout above `ORH`, enters ATM or 1-Strike ITM Call at next minute open using real option bars, and exits at `+₹1,500` target, `-₹1,000` SL, or `09:30 AM` cutoff. Defaults: `initial_capital=200000`, `target_profit_inr=1500`, `stop_loss_inr=1000`, `strike_selection="ATM"`, `candle_strength_pct=75`, `entry_start_time="09:17"`, `max_entry_time="09:25"`, `lots=1`, `lot_size=25`, `slippage_pts=0.0`, `brokerage=20`. |
| `SHORT_STRADDLE_WEEKLY` | **Weekly ATM Short Straddle** | Options Selling | Sells weekly ATM Call & Put at `09:20 AM` on cycle open (automatically uses historical lot size `50` prior to `2024-04-26` and `25` on/after unless overridden) and monitors minute-by-minute real option bars for per-leg SL or combined decay target. Defaults: `initial_capital=500000`, `stop_loss_pct=30`, `target_decay_pct=60`, `lot_size=25`, `brokerage=20`. |
| `SHORT_STRANGLE_WEEKLY` | **Weekly OTM Short Strangle** | Options Selling | Sells OTM Call (`+offset`) and OTM Put (`-offset`) weekly for wider margin of safety. Defaults: `initial_capital=500000`, `otm_offset=200`, `stop_loss_pct=40`, `lot_size=25`, `brokerage=20`. |
| `TREND_OPTION_BUYING` | **Trend-Following Option Buying (SL & Target)** | Options Buying | Buys ATM Call on bullish EMA/RSI momentum and ATM Put on bearish momentum with fixed SL/Target rules. Defaults: `initial_capital=200000`, `fast_ema=9`, `slow_ema=21`, `target_pct=35`, `stop_loss_pct=20`, `lot_size=25`, `brokerage=20`. |
| `EMA_CROSSOVER` | **Dual EMA Trend Following (Golden/Death Cross)** | Technical Indicator | Long when Fast EMA crosses above Slow EMA; exits on Death Cross. Defaults: `initial_capital=500000`, `fast_ema=20`, `slow_ema=50`, `lot_size=25`, `brokerage=20`. |
| `RSI_MEAN_REVERSION` | **RSI Mean Reversion (Overbought / Oversold)** | Technical Indicator | Buys when RSI drops below oversold threshold and exits on overbought or stop loss. Defaults: `initial_capital=500000`, `rsi_period=14`, `oversold=30`, `overbought=70`, `lot_size=25`, `brokerage=20`. |
| `DONCHIAN_BREAKOUT` | **Donchian 20-Day High Breakout (Turtle)** | Technical Indicator | Enters Long on break above `breakout_period` high; exits below `exit_period` low. Defaults: `initial_capital=500000`, `breakout_period=20`, `exit_period=10`, `lot_size=25`, `brokerage=20`. |

---

## 🔌 REST API Reference

Base URL: `http://127.0.0.1:5000` (interactive JSON schema also available at `GET /api/docs`).

### Health & Market Status
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Serves React terminal UI (`Accept: text/html`) or returns API metadata JSON. |
| `GET` | `/api/docs` | Returns machine-readable API documentation and example payloads. |
| `GET` | `/api/health` | Health check returning `status`, `provider` (`pnsea`), and `is_market_open`. |
| `GET` | `/api/market-status` | Returns IST timestamp, `market_status` (`OPEN` / `CLOSED`), and `09:00 AM - 03:30 PM IST (Mon to Fri)` session info. |

### Option Chain, Quotes & Historical Candles
| Method | Endpoint | Query Parameters / Notes |
| :--- | :--- | :--- |
| `GET` | `/api/indices` | Lists supported indices (`NIFTY`, `BANKNIFTY`, `FINNIFTY`, `MIDCPNIFTY`) and lot sizes. |
| `GET` | `/api/option-chain` | `symbol` (default `NIFTY`), `expiry` (optional; defaults to nearest), `force` (`true`/`false` to bypass 3s cache). Falls back to real 2024 historical chain if NSE is unreachable. |
| `GET` | `/api/quote` | `symbol` (default `NIFTY`), `expiry` (required), `strike` (required), `option_type` (`CE`/`PE`, default `CE`). Returns real-time LTP. |
| `GET` | `/api/options/candles`<br>`/api/candles` | `strike` (required), `option_type` (`CE`/`PE`), `date` (`YYYY-MM-DD`, defaults to latest 2024 trading day), `expiry` (optional), `timeframe` (`1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `1d`; default `5m`). Returns resampled OHLCV, OI, EMA20, EMA50, and VWAP. |

### Paper Trading Account, Orders & Positions
| Method | Endpoint | Request Body / Description |
| :--- | :--- | :--- |
| `GET` | `/api/account`<br>`/api/portfolio` | Returns balances, margins, realized/unrealized P&L, open positions (evaluating SL/Target triggers on each call), latest 50 orders, and latest 50 closed trades. |
| `POST` | `/api/order` | Places an entry order. JSON: `{ symbol, expiry, strike, option_type, side, quantity, lot_size?, order_price?, stop_loss?, target? }`. |
| `POST` | `/api/position/update` | Updates SL/Target on an open position. JSON: `{ position_id, stop_loss?, target? }`. |
| `POST` | `/api/position/close` | Squares off an open position at market LTP. JSON: `{ position_id, quantity? }` (omitting `quantity` closes the entire position). |
| `GET` | `/api/account/settings` | Returns current capital, `brokerage_per_order`, `total_charges`, and statutory charge percentages. |
| `POST` | `/api/account/settings` | Updates account settings. JSON: `{ balance?, brokerage?, tax? }`. |
| `POST` | `/api/account/reset` | Resets account capital, clears positions/orders/trades. JSON: `{ initial_capital? }` (default `1000000.0`). |

### Backtesting & Live Strategy Execution
| Method | Endpoint | Request Body / Description |
| :--- | :--- | :--- |
| `GET` | `/api/backtest/strategies` | Lists all 7 strategies with descriptions, categories, and `default_params`. |
| `GET` | `/api/backtest/data/status` | Reports status, date span, and record count of the local `data/2024/` dataset. |
| `POST` | `/api/backtest/data/fetch` | Reloads the local 2024 dataset from `data/2024/`. JSON: `{ force_refresh?: boolean }`. |
| `POST` | `/api/backtest/run` | Executes a backtest. JSON: `{ strategy: "<STRATEGY_ID>", params: { start_date?, end_date?, initial_capital?, brokerage?, ... } }`. |
| `POST` | `/api/strategy/execute-917`<br>`/api/strategy/execute-916` | Places a live paper trade for the 9:17 AM Momentum Call strategy on the closest OTM Call strike. JSON: `{ lots?, target_profit_inr?, stop_loss_inr? }`. |

---

## 🔄 Offline & Fallback Behavior

The frontend (`frontend/src/services/api.ts`) is resilient to backend or market downtime:
- **Live Backend + NSE Open**: Streams live NSE quotes via `pnsea` with a 3-second thread-safe chain cache (`NSEProvider`) and 60-second expiry cache.
- **Market Closed / NSE Unreachable**: Backend serves cached closing snapshots or falls back to reconstructing a real closing option chain from `data/2024/`.
- **Backend Offline**: Frontend indicator switches from **NSE Live** to **Simulated**, using an in-browser Black-Scholes-approximated option chain, deterministic candlestick generator, and `localStorage`-persisted paper portfolio (`nifty_paper_portfolio`).

---

## ⚠️ Disclaimer

This software is a **simulated paper trading and historical backtesting environment** built strictly for educational, research, and strategy-testing purposes. No real brokerage connection is used, no real orders are routed to any exchange, and no real capital is at risk.
