import React from 'react';
import { TradingProvider, useTrading } from './context/TradingContext';
import { Navbar } from './components/Navbar';
import { OptionChainPage } from './components/OptionChain/OptionChainPage';
import { OptionDetailPage } from './components/OptionDetail/OptionDetailPage';
import { PositionsPage } from './components/Portfolio/PositionsPage';
import { OrdersPage } from './components/Orders/OrdersPage';
import { BacktestingPage } from './components/Backtesting/BacktestingPage';
import { OrderModal } from './components/OrderModal';
import { AccountSettingsModal } from './components/Settings/AccountSettingsModal';
import { ToastContainer } from './components/ToastContainer';

const MainContent: React.FC = () => {
  const { activeView } = useTrading();

  return (
    <main className="max-w-[1600px] mx-auto px-4 py-4 min-h-[calc(100vh-130px)]">
      {activeView === 'chain' && <OptionChainPage />}
      {activeView === 'detail' && <OptionDetailPage />}
      {activeView === 'portfolio' && <PositionsPage />}
      {activeView === 'orders' && <OrdersPage />}
      {activeView === 'backtest' && <BacktestingPage />}
    </main>
  );
};

export const App: React.FC = () => {
  return (
    <TradingProvider>
      <div className="min-h-screen bg-[#080d1a] text-slate-100 flex flex-col font-sans">
        <Navbar />
        <MainContent />
        <OrderModal />
        <AccountSettingsModal />
        <ToastContainer />

        {/* Professional Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-slate-950/60 py-3 text-slate-500 text-[11px] font-mono">
          <div className="max-w-[1600px] mx-auto px-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              ⚡ NIFTY 50 Paper Trading Terminal • Powered by{' '}
              <a
                href="https://pypi.org/project/pnsea/"
                target="_blank"
                rel="noreferrer"
                className="text-blue-400 hover:underline"
              >
                pnsea (Python NSE API)
              </a>{' '}
              &amp; React Financial Charts
            </div>
            <div>
              Simulated paper trading environment for educational &amp; strategy testing purposes. No real money at risk.
            </div>
          </div>
        </footer>
      </div>
    </TradingProvider>
  );
};

export default App;

