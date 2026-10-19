import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { OptionChainData, AccountPortfolio, IndexInfo, OptionType, OrderSide, OptionContract } from '../types/trading';
import { api } from '../services/api';
import { isMarketOpen as checkIsMarketOpen, getMarketSessionInfo, MarketSessionInfo } from '../utils/marketHours';

export interface SelectedOptionDetails {
  symbol: string;
  strike: number;
  optionType: OptionType;
  expiry: string;
  contract?: OptionContract;
}

export interface OrderModalState {
  isOpen: boolean;
  symbol: string;
  strike: number;
  optionType: OptionType;
  expiry: string;
  side: OrderSide;
  ltp: number;
  lotSize: number;
  stopLoss?: number | null;
  target?: number | null;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface TradingContextType {
  // Data
  indices: IndexInfo[];
  selectedSymbol: string;
  selectedExpiry: string;
  optionChain: OptionChainData | null;
  portfolio: AccountPortfolio | null;
  selectedOption: SelectedOptionDetails | null;
  activeView: 'chain' | 'detail' | 'portfolio' | 'orders' | 'backtest';
  
  // Controls
  autoRefresh: boolean;
  refreshInterval: number;
  countdown: number;
  isLoadingChain: boolean;
  isLoadingPortfolio: boolean;
  backendOnline: boolean;
  toasts: ToastMessage[];
  orderModal: OrderModalState;
  isSettingsOpen: boolean;
  isMarketOpen: boolean;
  marketSession: MarketSessionInfo;
  marketHoursOnly: boolean;
  
  // Setters & Actions
  setSelectedSymbol: (symbol: string) => void;
  setSelectedExpiry: (expiry: string) => void;
  setActiveView: (view: 'chain' | 'detail' | 'portfolio' | 'orders' | 'backtest') => void;
  setAutoRefresh: (val: boolean) => void;
  setRefreshInterval: (seconds: number) => void;
  setMarketHoursOnly: (val: boolean) => void;
  refreshChain: (force?: boolean) => Promise<void>;
  refreshPortfolio: (force?: boolean) => Promise<void>;
  selectOptionForDetail: (details: SelectedOptionDetails) => void;
  clearSelectedOption: () => void;
  openSettingsModal: () => void;
  closeSettingsModal: () => void;
  updateSettings: (params: { balance?: number; brokerage?: number; tax?: number }) => Promise<void>;
  updatePositionSlTp: (positionId: string, stopLoss?: number | null, target?: number | null) => Promise<void>;
  openOrderModal: (params: {
    symbol: string;
    strike: number;
    optionType: OptionType;
    expiry: string;
    side: OrderSide;
    ltp: number;
    lotSize?: number;
    stopLoss?: number | null;
    target?: number | null;
  }) => void;
  closeOrderModal: () => void;
  executeOrder: (params: {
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
  }) => Promise<{ status: string; message: string }>;
  closePosition: (positionId: string, quantity?: number) => Promise<{ status: string; message: string }>;
  resetAccount: (capital?: number) => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  removeToast: (id: string) => void;
}

const TradingContext = createContext<TradingContextType | undefined>(undefined);

export const TradingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [indices, setIndices] = useState<IndexInfo[]>([
    { symbol: 'NIFTY', name: 'NIFTY 50', lot_size: 25 },
    { symbol: 'BANKNIFTY', name: 'BANK NIFTY', lot_size: 15 },
  ]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('NIFTY');
  const [selectedExpiry, setSelectedExpiry] = useState<string>('');
  const [optionChain, setOptionChain] = useState<OptionChainData | null>(null);
  const [portfolio, setPortfolio] = useState<AccountPortfolio | null>(() => {
    try {
      const saved = localStorage.getItem('nifty_paper_portfolio');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [selectedOption, setSelectedOption] = useState<SelectedOptionDetails | null>(null);
  const [activeView, setActiveView] = useState<'chain' | 'detail' | 'portfolio' | 'orders' | 'backtest'>('chain');

  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [refreshInterval, setRefreshInterval] = useState<number>(3); // 3 seconds
  const [countdown, setCountdown] = useState<number>(3);
  const [isLoadingChain, setIsLoadingChain] = useState<boolean>(false);
  const [isLoadingPortfolio, setIsLoadingPortfolio] = useState<boolean>(false);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Market hours controls: Mon-Fri 9:00 AM to 3:30 PM IST
  const [marketHoursOnly, setMarketHoursOnlyState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('nifty_market_hours_only');
      return saved !== 'false'; // default is true: only fetch 9:00 AM - 3:30 PM Mon-Fri
    } catch {
      return true;
    }
  });
  const [marketSession, setMarketSession] = useState<MarketSessionInfo>(() => getMarketSessionInfo());
  const [isMarketOpen, setIsMarketOpen] = useState<boolean>(() => checkIsMarketOpen());

  const setMarketHoursOnly = useCallback((val: boolean) => {
    setMarketHoursOnlyState(val);
    try {
      localStorage.setItem('nifty_market_hours_only', String(val));
    } catch {}
    showToast(
      val
        ? 'Market hours filter enabled (fetching only 9:00 AM – 3:30 PM Mon–Fri)'
        : 'Market hours filter disabled (fetching anytime)',
      'info'
    );
  }, [showToast]);

  const [orderModal, setOrderModal] = useState<OrderModalState>({
    isOpen: false,
    symbol: 'NIFTY',
    strike: 23800,
    optionType: 'CE',
    expiry: '',
    side: 'BUY',
    ltp: 150,
    lotSize: 25,
  });

  const timerRef = useRef<any>(null);

  // Fetch initial indices
  useEffect(() => {
    (async () => {
      const idxs = await api.getIndices();
      if (idxs && idxs.length > 0) {
        setIndices(idxs);
      }
      const isHealthy = await api.checkHealth();
      setBackendOnline(isHealthy);
    })();
  }, []);

  // Fetch Option Chain
  const refreshChain = useCallback(
    async (force = false) => {
      // If marketHoursOnly is active and market is closed, stop periodic fetching
      // (Allow initial fetch if optionChain is null, or if force is true)
      const currentIsOpen = checkIsMarketOpen();
      if (marketHoursOnly && !currentIsOpen && !force && optionChain) {
        return;
      }

      setIsLoadingChain(true);
      try {
        const chain = await api.getOptionChain(selectedSymbol, selectedExpiry || undefined, force);
        setOptionChain(chain);
        if (!selectedExpiry && chain.expiry_date) {
          setSelectedExpiry(chain.expiry_date);
        }
        setBackendOnline(true);
      } catch (err: any) {
        console.error('Failed to refresh option chain:', err);
        setBackendOnline(false);
      } finally {
        setIsLoadingChain(false);
      }
    },
    [selectedSymbol, selectedExpiry, marketHoursOnly, optionChain]
  );

  // Fetch Portfolio
  const refreshPortfolio = useCallback(
    async (force = false) => {
      const currentIsOpen = checkIsMarketOpen();
      if (marketHoursOnly && !currentIsOpen && !force && portfolio) {
        return;
      }

      setIsLoadingPortfolio(true);
      try {
        const p = await api.getPortfolio();
        if (p) {
          setPortfolio(p);
          localStorage.setItem('nifty_paper_portfolio', JSON.stringify(p));
        }
      } catch (err) {
        console.error('Failed to refresh portfolio:', err);
      } finally {
        setIsLoadingPortfolio(false);
      }
    },
    [marketHoursOnly, portfolio]
  );

  // Initial data load on symbol change (forced so initial view loads closing snapshot)
  useEffect(() => {
    refreshChain(true);
    refreshPortfolio(true);
  }, [selectedSymbol, selectedExpiry]);

  // Continuous 1-second ticker for market session & auto-refresh countdown
  useEffect(() => {
    const updateMarket = () => {
      const session = getMarketSessionInfo();
      setMarketSession(session);
      setIsMarketOpen(session.isOpen);
      return session;
    };

    updateMarket();

    const interval = setInterval(() => {
      const session = updateMarket();

      // If marketHoursOnly is active and market is closed (after 3:30 PM, before 9:00 AM, or weekend),
      // DO NOT fetch prices!
      if (marketHoursOnly && !session.isOpen) {
        return;
      }

      if (!autoRefresh) return;

      setCountdown((prev) => {
        if (prev <= 1) {
          refreshChain(false);
          refreshPortfolio(false);
          return refreshInterval;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [autoRefresh, refreshInterval, marketHoursOnly, refreshChain, refreshPortfolio]);

  // Navigate to Individual Option Page
  const selectOptionForDetail = useCallback((details: SelectedOptionDetails) => {
    setSelectedOption(details);
    setActiveView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearSelectedOption = useCallback(() => {
    setSelectedOption(null);
    setActiveView('chain');
  }, []);

  // Order modal handlers
  const openOrderModal = useCallback(
    (params: {
      symbol: string;
      strike: number;
      optionType: OptionType;
      expiry: string;
      side: OrderSide;
      ltp: number;
      lotSize?: number;
      stopLoss?: number | null;
      target?: number | null;
    }) => {
      const curIndex = indices.find((i) => i.symbol === params.symbol);
      setOrderModal({
        isOpen: true,
        symbol: params.symbol,
        strike: params.strike,
        optionType: params.optionType,
        expiry: params.expiry,
        side: params.side,
        ltp: params.ltp,
        lotSize: params.lotSize || curIndex?.lot_size || 25,
        stopLoss: params.stopLoss ?? null,
        target: params.target ?? null,
      });
    },
    [indices]
  );

  const closeOrderModal = useCallback(() => {
    setOrderModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  // Place order
  const executeOrder = useCallback(
    async (params: {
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
    }) => {
      try {
        const res = await api.placeOrder(params);
        if (res.status === 'success') {
          showToast(res.message, 'success');
          await refreshPortfolio();
          closeOrderModal();
        } else {
          showToast(res.message || 'Order failed', 'error');
        }
        return res;
      } catch (err: any) {
        showToast(err.message || 'Order execution error', 'error');
        return { status: 'error', message: err.message };
      }
    },
    [showToast, refreshPortfolio, closeOrderModal]
  );

  // Update SL and Target for an active position
  const updatePositionSlTp = useCallback(
    async (positionId: string, stopLoss?: number | null, target?: number | null) => {
      try {
        const res = await api.updatePosition({
          position_id: positionId,
          stop_loss: stopLoss ?? undefined,
          target: target ?? undefined,
        });
        if (res.status === 'success') {
          showToast(res.message, 'success');
          await refreshPortfolio();
        } else {
          showToast(res.message || 'Failed to update SL/TP', 'error');
        }
      } catch (err: any) {
        showToast(err.message || 'Error updating SL/TP', 'error');
      }
    },
    [showToast, refreshPortfolio]
  );

  // Close position
  const closePosition = useCallback(
    async (positionId: string, quantity?: number) => {
      try {
        const res = await api.closePosition(positionId, quantity);
        if (res.status === 'success') {
          showToast(res.message, 'success');
          await refreshPortfolio();
        } else {
          showToast(res.message || 'Failed to close position', 'error');
        }
        return res;
      } catch (err: any) {
        showToast(err.message || 'Square off error', 'error');
        return { status: 'error', message: err.message };
      }
    },
    [showToast, refreshPortfolio]
  );

  // Settings modal handlers
  const openSettingsModal = useCallback(() => setIsSettingsOpen(true), []);
  const closeSettingsModal = useCallback(() => setIsSettingsOpen(false), []);

  const updateSettings = useCallback(
    async (params: { balance?: number; brokerage?: number; tax?: number }) => {
      try {
        const res = await api.updateAccountSettings(params);
        showToast(res.message, 'success');
        await refreshPortfolio();
        closeSettingsModal();
      } catch (err: any) {
        showToast(err.message || 'Failed to update settings', 'error');
      }
    },
    [showToast, refreshPortfolio, closeSettingsModal]
  );

  // Reset account
  const resetAccount = useCallback(
    async (capital = 1000000) => {
      try {
        const res = await api.resetAccount(capital);
        showToast(res.message, 'info');
        await refreshPortfolio();
      } catch (err: any) {
        showToast(err.message || 'Reset failed', 'error');
      }
    },
    [showToast, refreshPortfolio]
  );

  return (
    <TradingContext.Provider
      value={{
        indices,
        selectedSymbol,
        selectedExpiry,
        optionChain,
        portfolio,
        selectedOption,
        activeView,
        autoRefresh,
        refreshInterval,
        countdown,
        isLoadingChain,
        isLoadingPortfolio,
        backendOnline,
        toasts,
        orderModal,
        isSettingsOpen,
        isMarketOpen,
        marketSession,
        marketHoursOnly,
        setSelectedSymbol,
        setSelectedExpiry,
        setActiveView,
        setAutoRefresh,
        setRefreshInterval,
        setMarketHoursOnly,
        refreshChain,
        refreshPortfolio,
        selectOptionForDetail,
        clearSelectedOption,
        openSettingsModal,
        closeSettingsModal,
        updateSettings,
        updatePositionSlTp,
        openOrderModal,
        closeOrderModal,
        executeOrder,
        closePosition,
        resetAccount,
        showToast,
        removeToast,
      }}
    >
      {children}
    </TradingContext.Provider>
  );
};

export const useTrading = () => {
  const context = useContext(TradingContext);
  if (!context) {
    throw new Error('useTrading must be used within a TradingProvider');
  }
  return context;
};

