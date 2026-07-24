const state = {
  user: null,
  token: localStorage.getItem('orbit-token') || null,
  dashboard: null,
  market: []
};

function setStatus(message, kind = 'info') {
  const dash = document.getElementById('dashboard-state');
  if (!dash) return;
  dash.innerHTML = `<div class="stat-box">${message}</div>`;
}

function setFormMode(mode) {
  document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.mode === mode));
  const submitButton = document.querySelector('#auth-form button');
  if (submitButton) {
    submitButton.textContent = mode === 'register' ? 'Create account' : 'Login';
  }
}

function createGuestAccount(label) {
  const suffix = Date.now();
  return {
    name: `${label} ${suffix}`,
    email: `${label.toLowerCase()}-${suffix}@orbittrade.dev`,
    password: 'Orbit2026!'
  };
}

function renderMarket(data) {
  const container = document.getElementById('market-list');
  if (!container) return;
  container.innerHTML = data.map(asset => `
    <article class="info-card">
      <h3>${asset.symbol}</h3>
      <p><strong>${asset.price.toFixed(2)}</strong></p>
      <p>${asset.change >= 0 ? '+' : ''}${asset.change.toFixed(2)}%</p>
      <small>Volume ${asset.volume}</small>
    </article>
  `).join('');
}

function renderDashboard() {
  const container = document.getElementById('dashboard-state');
  if (!container) return;
  if (!state.user) {
    container.innerHTML = '<div class="stat-box">Create an account to access the dashboard.</div>';
    return;
  }
  const portfolio = state.dashboard || {};
  container.innerHTML = `
    <div class="stat-box"><small>Demo Balance</small><strong>$${(portfolio.demoBalance || 0).toFixed(2)}</strong></div>
    <div class="stat-box"><small>Real Balance</small><strong>$${(portfolio.realBalance || 0).toFixed(2)}</strong></div>
    <div class="stat-box"><small>Wallet</small><strong>$${(portfolio.walletBalance || 0).toFixed(2)}</strong></div>
  `;
}

function renderTrades(trades = []) {
  const container = document.getElementById('trade-history');
  if (!container) return;
  if (!trades.length) {
    container.innerHTML = '<div class="trade-item">No trades yet. Launch your first position.</div>';
    return;
  }
  container.innerHTML = trades.slice(0, 6).map(trade => `
    <div class="trade-item">
      <strong>${trade.asset}</strong> ${trade.direction} • ${trade.outcome} • $${trade.amount}
      <div>${trade.createdAt}</div>
    </div>
  `).join('');
}

async function fetchJson(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(url, { ...options, headers });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function loadMarket() {
  const data = await fetchJson('/api/market/prices');
  state.market = data.data;
  renderMarket(state.market);
}

async function loadDashboard() {
  if (!state.token) {
    renderDashboard();
    return;
  }
  try {
    const data = await fetchJson('/api/dashboard');
    state.user = data.user;
    state.dashboard = data.portfolio;
    renderDashboard();
    const trades = await fetchJson('/api/trades');
    renderTrades(trades.trades);
  } catch (error) {
    setStatus(error.message, 'error');
  }
}

async function authenticate(mode, payload = null) {
  const name = payload?.name || document.getElementById('auth-name').value.trim();
  const email = payload?.email || document.getElementById('auth-email').value.trim();
  const password = payload?.password || document.getElementById('auth-password').value;

  try {
    const body = mode === 'register' ? { name, email, password } : { email, password };
    const result = await fetchJson(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (result.ok || result.token) {
      state.user = result.user;
      state.token = result.token;
      localStorage.setItem('orbit-token', result.token);
      renderDashboard();
      await loadDashboard();
      setStatus(`Logged in as ${result.user.name}`, 'success');
    }
  } catch (error) {
    setStatus(error.message, 'error');
  }
}

async function submitTrade(direction) {
  if (!state.token) {
    setStatus('Please log in to trade.', 'error');
    return;
  }
  const data = {
    asset: document.getElementById('asset-select').value,
    timeframe: document.getElementById('timeframe-select').value,
    amount: Number(document.getElementById('investment-input').value || 100),
    direction
  };
  try {
    const result = await fetchJson('/api/trades', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    await loadDashboard();
    setStatus(`Trade placed: ${result.trade.direction} ${result.trade.outcome}`, 'success');
  } catch (error) {
    setStatus(error.message, 'error');
  }
}

function setupUI() {
  const form = document.getElementById('auth-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const mode = document.querySelector('.mode-btn.active').dataset.mode;
    await authenticate(mode);
  });

  document.querySelectorAll('.mode-btn').forEach(button => {
    button.addEventListener('click', () => {
      setFormMode(button.dataset.mode);
    });
  });

  document.getElementById('call-btn').addEventListener('click', () => submitTrade('up'));
  document.getElementById('put-btn').addEventListener('click', () => submitTrade('down'));
  document.getElementById('login-open').addEventListener('click', () => setFormMode('login'));
  document.getElementById('register-open').addEventListener('click', () => setFormMode('register'));
  document.getElementById('demo-open').addEventListener('click', () => authenticate('register', createGuestAccount('Demo')));
  document.getElementById('live-open').addEventListener('click', () => authenticate('register', createGuestAccount('Live')));

  const bars = document.getElementById('hero-chart');
  if (bars) {
    const values = [30, 50, 42, 70, 65, 78, 60, 88, 74, 92, 86, 96];
    bars.innerHTML = values.map(value => `<div style="height:${value}%"></div>`).join('');
  }
}

(async function init() {
  setupUI();
  await loadMarket();
  await loadDashboard();
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
  socket.addEventListener('message', (event) => {
    const payload = JSON.parse(event.data);
    if (payload.type === 'market') {
      state.market = payload.data;
      renderMarket(state.market);
    }
  });
})();
