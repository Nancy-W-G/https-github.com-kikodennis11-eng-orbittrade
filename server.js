const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createAuthStore } = require('./lib/auth');
const { createMarketService } = require('./lib/market');

const port = Number(process.env.PORT || 3000);
const publicDir = path.join(__dirname, 'public');

const authStore = createAuthStore();
const marketService = createMarketService();
const wsClients = new Set();

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function serveStatic(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml'
  }[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

function getToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

function requireAuth(req, res, next) {
  const token = getToken(req);
  const user = authStore.getUserByToken(token);
  if (!user) {
    sendJson(res, 401, { error: 'Authentication required.' });
    return;
  }
  req.user = user;
  next();
}

function parseJson(req, callback) {
  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', () => {
    try {
      callback(body ? JSON.parse(body) : {});
    } catch (error) {
      callback(null);
    }
  });
}

function sendWebSocketFrame(socket, payload) {
  const data = Buffer.from(payload, 'utf8');
  const length = data.length;
  const header = Buffer.alloc(length < 126 ? 2 : 4);
  header[0] = 0x81;
  if (length < 126) {
    header[1] = length;
    socket.write(Buffer.concat([header, data]));
    return;
  }
  header[1] = 126;
  header.writeUInt16BE(length, 2);
  socket.write(Buffer.concat([header, data]));
}

function broadcastState() {
  const payload = JSON.stringify({ type: 'market', data: marketService.getSnapshot() });
  for (const ws of wsClients) {
    if (ws && ws.socket && !ws.socket.destroyed) {
      sendWebSocketFrame(ws.socket, payload);
    }
  }
}

function handleWebSocketUpgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  const headers = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '',
    ''
  ];
  socket.write(headers.join('\r\n'));

  const client = {
    socket
  };
  wsClients.add(client);

  socket.on('data', chunk => {
    const firstByte = chunk[0];
    if (firstByte === 0x88) {
      socket.end();
      wsClients.delete(client);
    }
  });

  socket.on('close', () => wsClients.delete(client));
  socket.on('error', () => wsClients.delete(client));

  broadcastState();
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/ws') {
    if (req.headers.upgrade === 'websocket') {
      handleWebSocketUpgrade(req, res.socket);
      return;
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/health') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/register') {
    parseJson(req, data => {
      if (!data || !data.email || !data.password || !data.name) {
        sendJson(res, 400, { error: 'Name, email and password are required.' });
        return;
      }
      const result = authStore.registerUser(data);
      sendJson(res, result.ok ? 201 : 400, result);
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    parseJson(req, data => {
      if (!data || !data.email || !data.password) {
        sendJson(res, 400, { error: 'Email and password are required.' });
        return;
      }
      const result = authStore.loginUser(data);
      sendJson(res, result.ok ? 200 : 401, result);
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/auth/me') {
    requireAuth(req, res, () => {
      sendJson(res, 200, { user: req.user });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/market/prices') {
    sendJson(res, 200, { data: marketService.getSnapshot() });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/dashboard') {
    requireAuth(req, res, () => {
      sendJson(res, 200, { user: req.user, portfolio: authStore.getPortfolio(req.user.id) });
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/trades') {
    requireAuth(req, res, () => {
      parseJson(req, data => {
        if (!data) {
          sendJson(res, 400, { error: 'Invalid trade payload.' });
          return;
        }
        const trade = authStore.createTrade(req.user.id, data);
        sendJson(res, 201, { trade });
      });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/trades') {
    requireAuth(req, res, () => {
      sendJson(res, 200, { trades: authStore.listTrades(req.user.id) });
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/demo/reset') {
    requireAuth(req, res, () => {
      authStore.resetDemoBalance(req.user.id);
      sendJson(res, 200, { success: true, balance: authStore.getPortfolio(req.user.id).demoBalance });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/notifications') {
    requireAuth(req, res, () => {
      sendJson(res, 200, { notifications: authStore.getNotifications(req.user.id) });
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/kyc') {
    requireAuth(req, res, () => {
      parseJson(req, data => {
        authStore.updateKyc(req.user.id, data);
        sendJson(res, 200, { success: true, kyc: authStore.getPortfolio(req.user.id).kyc });
      });
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/users') {
    requireAuth(req, res, () => {
      if (!req.user.isAdmin) {
        sendJson(res, 403, { error: 'Admin access required.' });
        return;
      }
      sendJson(res, 200, { users: authStore.listUsers() });
    });
    return;
  }

  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  const filePath = path.join(publicDir, pathname);
  if (filePath.startsWith(publicDir) && fs.existsSync(filePath)) {
    serveStatic(res, filePath);
    return;
  }

  serveStatic(res, path.join(publicDir, 'index.html'));
});

server.listen(port, () => {
  console.log(`Binary options platform is running on http://localhost:${port}`);
});

setInterval(() => {
  marketService.tick();
  broadcastState();
}, 3000);
