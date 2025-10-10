import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

// Suppress WalletConnect WebSocket errors (expected when not actively using WalletConnect)
const originalError = console.error;
const originalWarn = console.warn;

console.error = (...args: any[]) => {
  // Check if it's a WalletConnect-related error
  const errorStr = args[0]?.toString() || '';
  const errorMessage = args[0]?.message?.toString() || '';
  
  if (
    errorStr.includes('WebSocket connection failed') ||
    errorStr.includes('wss://relay.walletconnect') ||
    errorStr.includes('Socket stalled') ||
    errorStr.includes('relay.walletconnect.org') ||
    errorMessage.includes('WebSocket') ||
    errorMessage.includes('walletconnect')
  ) {
    // Silently ignore WalletConnect relay errors
    return;
  }
  
  // Pass through other errors
  originalError.apply(console, args);
};

console.warn = (...args: any[]) => {
  const warnStr = args[0]?.toString() || '';
  
  if (
    warnStr.includes('WalletConnect') ||
    warnStr.includes('relay.walletconnect')
  ) {
    return;
  }
  
  originalWarn.apply(console, args);
};

// Global error handler to catch unhandled errors
window.addEventListener('error', (event) => {
  const errorMessage = event.message || event.error?.message || '';
  
  if (
    errorMessage.includes('WebSocket') ||
    errorMessage.includes('walletconnect') ||
    errorMessage.includes('relay.walletconnect.org')
  ) {
    event.preventDefault();
    event.stopPropagation();
    return false;
  }
});

// Unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason?.message || event.reason?.toString() || '';
  
  if (
    reason.includes('WebSocket') ||
    reason.includes('walletconnect') ||
    reason.includes('relay.walletconnect.org')
  ) {
    event.preventDefault();
    event.stopPropagation();
    return false;
  }
});

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);