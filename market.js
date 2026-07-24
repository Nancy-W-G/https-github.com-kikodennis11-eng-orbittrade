function createMarketService() {
  const assets = [
    { symbol: 'EURUSD', price: 1.0824, change: 0.18, volume: '12.4M' },
    { symbol: 'BTCUSD', price: 61152.21, change: 1.24, volume: '8.1M' },
    { symbol: 'AAPL', price: 220.78, change: -0.43, volume: '5.2M' },
    { symbol: 'XAUUSD', price: 2352.11, change: 0.67, volume: '3.9M' }
  ];

  return {
    getSnapshot() {
      return assets.map(asset => ({
        ...asset,
        price: Number(asset.price.toFixed(2)),
        change: Number(asset.change.toFixed(2))
      }));
    },

    tick() {
      for (const asset of assets) {
        const drift = (Math.random() - 0.5) * 0.6;
        asset.price = Number(Math.max(0.5, asset.price + drift));
        asset.change = Number(((asset.price / 100) * (Math.random() - 0.4)).toFixed(2));
      }
    }
  };
}

module.exports = { createMarketService };
