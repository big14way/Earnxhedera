import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { EARNX_CONTRACTS } from './contractAddresses';

// Import ABI
import EarnXHederaPriceManagerABI from '../abis/EarnXHederaPriceManager.json';

export const usePriceManager = () => {
  const [contract, setContract] = useState(null);
  const [prices, setPrices] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    initializeContract();
  }, []);

  const initializeContract = async () => {
    try {
      if (typeof window.ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const contract = new ethers.Contract(
          EARNX_CONTRACTS.PRICE_MANAGER,
          EarnXHederaPriceManagerABI.abi,
          provider
        );
        setContract(contract);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const getPrices = async () => {
    if (!contract) return;
    
    setLoading(true);
    try {
      const [ethPrice, usdcPrice, btcPrice, linkPrice] = await Promise.all([
        contract.getETHPrice(),
        contract.getUSDCPrice(),
        contract.getBTCPrice(),
        contract.getLINKPrice()
      ]);
      
      const priceData = {
        ETH: ethers.formatUnits(ethPrice, 8),
        USDC: ethers.formatUnits(usdcPrice, 8),
        BTC: ethers.formatUnits(btcPrice, 8),
        LINK: ethers.formatUnits(linkPrice, 8),
        lastUpdated: new Date().toISOString()
      };
      
      setPrices(priceData);
      return priceData;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return {
    contract,
    prices,
    loading,
    error,
    getPrices,
    isConnected: !!contract
  };
};
