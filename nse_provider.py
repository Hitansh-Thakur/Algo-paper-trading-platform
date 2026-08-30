import time
import logging
from threading import Lock
from datetime import datetime, timezone, timedelta
from pnsea import NSE

logger = logging.getLogger(__name__)

class NSEProvider:
    """
    Wrapper around pnsea.NSE with thread-safe caching, automatic session refresh,
    and fallback mechanisms to provide fast, reliable live Nifty 50 option chain data.
    """
    @staticmethod
    def is_market_open() -> bool:
        """
        Checks if the current time is within regular NSE trading hours:
        Monday to Friday, 9:00 AM to 3:30 PM IST.
        Returns False after 3:30 PM, before 9:00 AM, and on weekends.
        """
        ist = timezone(timedelta(hours=5, minutes=30))
        now_ist = datetime.now(ist)
        # Weekday: Monday is 0, Sunday is 6
        if now_ist.weekday() >= 5:
            return False
        total_minutes = now_ist.hour * 60 + now_ist.minute
        # 9:00 AM = 540, 3:30 PM (15:30) = 930
        return 540 <= total_minutes <= 930

    def __init__(self, cache_ttl_seconds=3):
        self.cache_ttl = cache_ttl_seconds
        self.lock = Lock()
        self.nse = None
        self._init_client()
        
        # Cache structures:
        # key: (symbol, expiry_date) -> {'timestamp': float, 'data': dict}
        self.chain_cache = {}
        # key: symbol -> {'timestamp': float, 'expiries': list}
        self.expiry_cache = {}
        # Last known spot price: symbol -> float
        self.last_known_spot = {}
        # Fast price lookup: (symbol, expiry, strike, option_type) -> float
        self.last_known_ltp = {}

    def _init_client(self):
        try:
            logger.info("Initializing pnsea NSE client...")
            self.nse = NSE()
            logger.info("pnsea NSE client successfully initialized.")
        except Exception as e:
            logger.error(f"Error initializing pnsea NSE client: {e}")
            self.nse = None

    def get_supported_indices(self):
        """Returns list of tradeable index symbols and lot sizes."""
        return [
            {"symbol": "NIFTY", "name": "NIFTY 50", "lot_size": 25},
            {"symbol": "BANKNIFTY", "name": "BANK NIFTY", "lot_size": 15},
            {"symbol": "FINNIFTY", "name": "NIFTY FINANCIAL SERVICES", "lot_size": 25},
            {"symbol": "MIDCPNIFTY", "name": "NIFTY MIDCAP SELECT", "lot_size": 50},
        ]

    def get_expiry_dates(self, symbol="NIFTY"):
        """Fetches expiry dates for a symbol with short caching."""
        with self.lock:
            now = time.time()
            if symbol in self.expiry_cache and (now - self.expiry_cache[symbol]["timestamp"]) < 60:
                return self.expiry_cache[symbol]["expiries"]

            try:
                if not self.nse:
                    self._init_client()
                expiries = self.nse.options.expiry_dates(symbol)
                if expiries:
                    self.expiry_cache[symbol] = {"timestamp": now, "expiries": expiries}
                    return expiries
            except Exception as e:
                logger.warning(f"Error fetching expiry dates for {symbol}: {e}")
                if symbol in self.expiry_cache:
                    return self.expiry_cache[symbol]["expiries"]
                self._init_client()

            return []

    def get_option_chain(self, symbol="NIFTY", expiry_date=None, force_refresh=False):
        """
        Fetches live option chain for symbol and expiry_date using pnsea.
        Returns a rich dictionary ready for API responses.
        """
        with self.lock:
            now = time.time()
            cache_key = (symbol, expiry_date)

            if not force_refresh and cache_key in self.chain_cache:
                cached = self.chain_cache[cache_key]
                # When market is closed (after 3:30 PM, before 9:00 AM, or weekend),
                # serve the cached closing chain without repeatedly hitting NSE servers.
                if not self.is_market_open() or (now - cached["timestamp"]) < self.cache_ttl:
                    return cached["data"]

            try:
                if not self.nse:
                    self._init_client()

                # Call pnsea option_chain
                df, all_expiry_dates, spot = self.nse.options.option_chain(symbol, expiry_date=expiry_date)
                
                if df is None or df.empty:
                    logger.warning(f"Empty dataframe returned for {symbol} expiry {expiry_date}")
                    if cache_key in self.chain_cache:
                        return self.chain_cache[cache_key]["data"]
                    return None

                # Clean and fill NaNs
                df = df.fillna(0)

                # Store spot price
                spot_val = float(spot) if (spot and spot > 0) else self.last_known_spot.get(symbol, 0.0)
                if spot_val > 0:
                    self.last_known_spot[symbol] = spot_val

                # Store expiry dates in cache
                if all_expiry_dates:
                    self.expiry_cache[symbol] = {"timestamp": now, "expiries": all_expiry_dates}

                # Determine active expiry
                active_expiry = expiry_date if expiry_date else (all_expiry_dates[0] if all_expiry_dates else "")

                # Calculate ATM strike
                all_strike_prices = [float(row.get("strikePrice", 0)) for _, row in df.iterrows() if float(row.get("strikePrice", 0)) > 0]
                atm_strike = None
                if all_strike_prices and spot_val > 0:
                    atm_strike = min(all_strike_prices, key=lambda s: abs(s - spot_val))

                total_call_oi = 0
                total_put_oi = 0
                total_call_vol = 0
                total_put_vol = 0

                # Convert DataFrame rows into list of strike objects
                strikes = []
                for _, row in df.iterrows():
                    strike_price = float(row.get("strikePrice", 0))
                    if strike_price <= 0:
                        continue

                    ce_ltp = float(row.get("CE_lastPrice", 0))
                    pe_ltp = float(row.get("PE_lastPrice", 0))

                    ce_oi = int(row.get("CE_openInterest", 0))
                    pe_oi = int(row.get("PE_openInterest", 0))
                    ce_vol = int(row.get("CE_totalTradedVolume", 0))
                    pe_vol = int(row.get("PE_totalTradedVolume", 0))

                    total_call_oi += ce_oi
                    total_put_oi += pe_oi
                    total_call_vol += ce_vol
                    total_put_vol += pe_vol

                    # Update fast lookup map
                    self.last_known_ltp[(symbol, active_expiry, strike_price, "CE")] = ce_ltp
                    self.last_known_ltp[(symbol, active_expiry, strike_price, "PE")] = pe_ltp

                    is_atm = (strike_price == atm_strike)
                    is_call_itm = bool(spot_val > 0 and strike_price < spot_val)
                    is_put_itm = bool(spot_val > 0 and strike_price > spot_val)

                    strike_item = {
                        "strikePrice": strike_price,
                        "is_atm": is_atm,
                        "CE": {
                            "lastPrice": ce_ltp,
                            "openInterest": ce_oi,
                            "changeinOpenInterest": int(row.get("CE_changeinOpenInterest", 0)),
                            "impliedVolatility": round(float(row.get("CE_impliedVolatility", 0)), 2),
                            "totalTradedVolume": ce_vol,
                            "buyPrice": float(row.get("CE_buyPrice1", 0)),
                            "sellPrice": float(row.get("CE_sellPrice1", 0)),
                            "buyQty": int(row.get("CE_buyQuantity1", 0)),
                            "sellQty": int(row.get("CE_sellQuantity1", 0)),
                            "is_itm": is_call_itm
                        },
                        "PE": {
                            "lastPrice": pe_ltp,
                            "openInterest": pe_oi,
                            "changeinOpenInterest": int(row.get("PE_changeinOpenInterest", 0)),
                            "impliedVolatility": round(float(row.get("PE_impliedVolatility", 0)), 2),
                            "totalTradedVolume": pe_vol,
                            "buyPrice": float(row.get("PE_buyPrice1", 0)),
                            "sellPrice": float(row.get("PE_sellPrice1", 0)),
                            "buyQty": int(row.get("PE_buyQuantity1", 0)),
                            "sellQty": int(row.get("PE_sellQuantity1", 0)),
                            "is_itm": is_put_itm
                        }
                    }
                    strikes.append(strike_item)

                # Sort by strike price
                strikes.sort(key=lambda s: s["strikePrice"])

                # PCR calculation (Put Call Ratio by Open Interest)
                pcr = round(total_put_oi / total_call_oi, 2) if total_call_oi > 0 else 0.0

                payload = {
                    "symbol": symbol,
                    "expiry_date": active_expiry,
                    "all_expiries": all_expiry_dates,
                    "spot_price": round(spot_val, 2),
                    "atm_strike": atm_strike,
                    "pcr": pcr,
                    "total_call_oi": total_call_oi,
                    "total_put_oi": total_put_oi,
                    "total_call_volume": total_call_vol,
                    "total_put_volume": total_put_vol,
                    "strikes_count": len(strikes),
                    "strikes": strikes,
                    "timestamp": now,
                    "formatted_time": time.strftime("%Y-%m-%d %H:%M:%S"),
                    "is_market_open": self.is_market_open(),
                    "market_status": "OPEN" if self.is_market_open() else "CLOSED",
                    "market_hours": "09:00 - 15:30 IST (Mon-Fri)"
                }

                # Save to cache
                self.chain_cache[cache_key] = {"timestamp": now, "data": payload}
                if not expiry_date and active_expiry:
                    self.chain_cache[(symbol, active_expiry)] = {"timestamp": now, "data": payload}

                return payload

            except Exception as e:
                logger.error(f"Error fetching option chain: {e}", exc_info=True)
                if cache_key in self.chain_cache:
                    logger.info("Serving stale cached chain due to fetch error.")
                    return self.chain_cache[cache_key]["data"]
                self._init_client()
                return None

    def get_ltp(self, symbol, expiry, strike, option_type):
        """
        Fast lookup for the LTP of a specific option.
        If not in fast lookup, fetches the chain for that expiry.
        """
        strike_val = float(strike)
        opt_type = option_type.upper()
        key = (symbol, expiry, strike_val, opt_type)
        
        if key in self.last_known_ltp and self.last_known_ltp[key] > 0:
            return self.last_known_ltp[key]
        
        # If market is closed and we already have a cached chain, avoid querying NSE
        cache_key = (symbol, expiry)
        if not self.is_market_open() and cache_key in self.chain_cache:
            return self.last_known_ltp.get(key, 0.0)

        # Try fetching chain for that expiry
        chain = self.get_option_chain(symbol=symbol, expiry_date=expiry)
        if chain and key in self.last_known_ltp:
            return self.last_known_ltp[key]

        return 0.0
