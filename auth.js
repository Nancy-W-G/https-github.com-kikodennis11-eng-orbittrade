function createAuthStore() {
  const users = new Map();
  const sessions = new Map();
  const trades = [];
  const notifications = [];

  function createUser(data) {
    const id = `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const user = {
      id,
      name: data.name,
      email: data.email,
      password: data.password,
      role: 'member',
      isAdmin: false,
      kyc: { status: 'pending' },
      balances: {
        demo: 10000,
        real: 0,
        wallet: 0
      }
    };
    users.set(id, user);
    sessions.set(id, { token: `token-${id}` });
    notifications.push({ id: `n-${Date.now()}`, userId: id, message: 'Welcome to OrbitTrade. Your demo account is ready.', type: 'info' });
    return user;
  }

  return {
    registerUser(data) {
      const exists = Array.from(users.values()).some(user => user.email === data.email);
      if (exists) {
        return { ok: false, error: 'Email already registered.' };
      }
      const user = createUser(data);
      return { ok: true, user, token: sessions.get(user.id).token };
    },

    loginUser(data) {
      const user = Array.from(users.values()).find(item => item.email === data.email && item.password === data.password);
      if (!user) {
        return { ok: false, error: 'Invalid email or password.' };
      }
      const session = sessions.get(user.id) || { token: `token-${user.id}` };
      sessions.set(user.id, session);
      return { ok: true, user, token: session.token };
    },

    getUserByToken(token) {
      for (const [id, session] of sessions.entries()) {
        if (session.token === token) {
          return users.get(id);
        }
      }
      return null;
    },

    getPortfolio(userId) {
      const user = users.get(userId);
      const recentTrades = trades.filter(trade => trade.userId === userId).slice(-5);
      return {
        demoBalance: user.balances.demo,
        realBalance: user.balances.real,
        walletBalance: user.balances.wallet,
        kyc: user.kyc,
        recentTrades
      };
    },

    createTrade(userId, payload) {
      const user = users.get(userId);
      const amount = Number(payload.amount || 100);
      const direction = payload.direction === 'down' ? 'DOWN' : 'UP';
      const outcome = Math.random() > 0.5 ? 'win' : 'loss';
      const profit = outcome === 'win' ? amount * 0.8 : -amount * 0.35;
      user.balances.demo += profit;
      const trade = {
        id: `trade-${Date.now()}`,
        userId,
        asset: payload.asset || 'EURUSD',
        direction,
        expiry: payload.expiry || '5m',
        timeframe: payload.timeframe || '1m',
        amount,
        outcome,
        profit,
        balance: user.balances.demo,
        createdAt: new Date().toISOString()
      };
      trades.push(trade);
      notifications.push({ id: `n-${Date.now()}`, userId, message: `${direction} trade ${outcome.toUpperCase()} for ${payload.asset || 'EURUSD'}.`, type: outcome === 'win' ? 'success' : 'warning' });
      return trade;
    },

    listTrades(userId) {
      return trades.filter(trade => trade.userId === userId).slice(-10).reverse();
    },

    resetDemoBalance(userId) {
      const user = users.get(userId);
      user.balances.demo = 10000;
      notifications.push({ id: `n-${Date.now()}`, userId, message: 'Demo funds reset successfully.', type: 'info' });
      return user.balances.demo;
    },

    getNotifications(userId) {
      return notifications.filter(item => item.userId === userId).slice(-10).reverse();
    },

    updateKyc(userId, data) {
      const user = users.get(userId);
      user.kyc = { status: 'review', ...data };
      notifications.push({ id: `n-${Date.now()}`, userId, message: 'KYC details submitted for review.', type: 'info' });
      return user.kyc;
    },

    listUsers() {
      return Array.from(users.values()).map(user => ({ id: user.id, name: user.name, email: user.email, role: user.role, kyc: user.kyc }));
    }
  };
}

module.exports = { createAuthStore };
