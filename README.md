# NIFTY 50 Live Option Chain, Paper Trading & Backtesting Terminal

A full-stack **options trading, paper execution, payoff analysis, and historical backtesting terminal** for Indian index derivatives (**NIFTY 50**, **BANK NIFTY**, **FINNIFTY**, **MIDCPNIFTY**), powered by **Flask** + [`pnsea`](https://pypi.org/project/pnsea/), a **2024 1-minute NSE historical dataset**, and a **React 18 + TypeScript + React Financial Charts** frontend.

> 📖 Looking for full API schemas, statutory charge formulas, and strategy parameter breakdowns? See **[README_DETAILED.md](./README_DETAILED.md)**.

---

## ⚡ Features

1. **Live NSE Option Chain & Market Hours Awareness**
   - Supports `NIFTY`, `BANKNIFTY`, `FINNIFTY`, and `MIDCPNIFTY` with dual-sided NSE layout (CE | Strike | PE).
   - Real-time **Spot Price**, **ATM Strike**, **PCR**, **Total OI / Volume**, ITM highlighting, ATM filters (`±10`, `±15`, `±25`, `All`), and strike search.
   - **IST Market Hours Gating** (`09:00 AM – 03:30 PM IST, Mon–Fri`): auto-refreshes live ticks during market hours and falls back to cached closing / 2024 historical snapshots when closed.
   - Quick **BUY / SELL** order triggers directly from any strike row.

2. **Option Detail, Candlestick Charts & Payoff Analyzer**
   - **Financial Charts**: `react-financial-charts` Candlestick OHLC + Volume + EMA 20 / EMA 50 + VWAP (`1m`, `5m`, `15m` in UI; up to `1h`/`1d` via API), `OHLCTooltip`, and `CrossHairCursor`.
   - **Black-Scholes Payoff Diagram**: Interactive T+0 to Expiry payoff curve with Breakeven, Max Profit/Loss, Probability of Profit (PoP), and net payoff after charges.
   - **Greeks & Breakdown**: Intrinsic vs. Extrinsic (Time) Value, Delta, Theta, Gamma, IV, OI, and Bid/Ask depth.
   - **Inline Order Ticket**: Market/Limit execution with Stop-Loss & Target brackets and live Risk:Reward preview.

3. **Paper Trading Engine & Portfolio Management**
   - Persistent virtual account (default **₹10,00,000** in `data/portfolio.json`), customizable capital and flat brokerage (**Account Settings**).
   - **Long (`BUY`)** and **Short (`SELL`)** option execution with `₹1,00,000/lot` margin lock, position averaging, and partial/full square-off.
   - **Automated Stop-Loss & Target Execution** evaluated live on every portfolio refresh, plus live SL/Target editing.
   - **Indian Equity Options Statutory Charges**: Brokerage, STT (`0.15%` sell), NSE Txn, SEBI Turnover, Stamp Duty (`0.003%` buy), and 18% GST.
   - **Executed Orders Log** & **Closed Trades History** with itemized fee breakdowns.
   - **Offline Fallback**: Switches to browser simulation + `localStorage` if the Flask backend is offline.

4. **Historical 2024 Backtesting Engine**
   - Backtests strictly against **245 trading days** of 1-minute NIFTY cash & **1,402 option contract CSVs** (`data/2024/`), with `ALL`, `H1`, `H2`, `Q1`–`Q4`, and `CUSTOM` date presets.
   - **7 Strategies**:
     - `NIFTY_917_MOMENTUM_CALL` — Opening Momentum V2 (with one-click live paper trade via `/api/strategy/execute-917`)
     - `SHORT_STRADDLE_WEEKLY` — Weekly ATM Short Straddle
     - `SHORT_STRANGLE_WEEKLY` — Weekly OTM Short Strangle
     - `TREND_OPTION_BUYING` — Trend-Following Option Buying (EMA/RSI + SL/Target)
     - `EMA_CROSSOVER` — Dual EMA Golden/Death Cross
     - `RSI_MEAN_REVERSION` — RSI Overbought/Oversold
     - `DONCHIAN_BREAKOUT` — Donchian 20-Day High Breakout
   - Reports Net P&L, **CAGR %**, **Sharpe Ratio**, **Max Drawdown**, **Win Rate**, **Profit Factor**, **Statutory Charges**, **NIFTY Buy & Hold Benchmark**, Equity Curve, and Trade Log.

---

## 🛠 Tech Stack

- **Backend**: Python 3.10+, Flask `3.1.3`, Flask-CORS `6.0.5`, `pnsea 1.2.1`, `pandas 3.1.0`, `requests 2.34.2`
- **Frontend**: React `18.3.1`, TypeScript, Vite `5.4.11`, Tailwind CSS `4.3.4`, `react-financial-charts 2.0.1`, D3, `lucide-react`

---

## 🚀 Quick Start

### 1. Install Dependencies

```bash
# Backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt

# Frontend (optional; pre-built assets are in frontend/dist/)
cd frontend
npm install
npm run build
```

### 2. Run the App

**Full-Stack via Flask (serves API + built React UI at `http://127.0.0.1:5000/`):**
```bash
.\run.bat
# or: .\venv\Scripts\activate && python app.py
```

**Frontend Dev Mode (Hot Reload at `http://localhost:5173/`, proxies `/api` to `:5000`):**
```bash
cd frontend
npm run dev
```

---

## 📂 Project Structure

```text
option trading/
├── app.py                        # Flask REST API & frontend static host
├── nse_provider.py               # pnsea NSE wrapper, caching & IST market hours
├── trading_engine.py             # Paper trading engine, margin, SL/TP & charges
├── historical_data_service.py    # 2024 1-minute cash & options dataset loader
├── backtesting_engine.py         # 7-strategy backtester & performance analytics
├── requirements.txt / run.bat    # Python dependencies & Windows launcher
├── README_DETAILED.md            # Full documentation, formulas & API schemas
├── data/                         # portfolio.json & 2024/ historical CSV dataset
└── frontend/                     # React + TypeScript + Vite + React Financial Charts
    ├── vite.config.ts
    ├── dist/                     # Production build served by Flask
    └── src/
        ├── App.tsx, context/, services/, types/, utils/
        └── components/           # Navbar, OrderModal, OptionChain, OptionDetail,
                                  # Charts, Portfolio, Orders, Settings, Backtesting
```

---

## 🔌 API Endpoints Overview

- **System & Market**: `GET /`, `GET /api/docs`, `GET /api/health`, `GET /api/market-status`, `GET /api/indices`
- **Market Data**: `GET /api/option-chain`, `GET /api/quote`, `GET /api/options/candles` (`/api/candles`)
- **Paper Trading**: `GET /api/account` (`/api/portfolio`), `POST /api/order`, `POST /api/position/update`, `POST /api/position/close`, `GET|POST /api/account/settings`, `POST /api/account/reset`
- **Backtesting & Live Strategy**: `GET /api/backtest/strategies`, `GET /api/backtest/data/status`, `POST /api/backtest/data/fetch`, `POST /api/backtest/run`, `POST /api/strategy/execute-917` (`/api/strategy/execute-916`)

---

## Author: Hitansh Thakur
