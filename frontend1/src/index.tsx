import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

// Suppress WalletConnect WebSocket errors (expected when not actively using WalletConnect)
const originalError = console.error;
console.error = (...args: any[]) => {
  if (
    typeof args[0] === 'string' &&
    (args[0].includes('WebSocket connection failed') ||
     args[0].includes('wss://relay.walletconnect'))
  ) {
    // Silently ignore WalletConnect relay errors
    return;
  }
  originalError.apply(console, args);
};

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);