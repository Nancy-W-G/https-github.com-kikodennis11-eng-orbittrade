# OrbitTrade Platform

A polished binary options trading platform prototype built with Node.js, vanilla HTML/CSS/JS, and a simple REST/WebSocket backend.

## Run locally

```bash
node server.js
```

Then open http://localhost:3000.

## Deploy to production

This app is ready for deployment on services such as Render, Railway, Fly.io, or a VPS.

### Recommended setup
- Use Node 18+.
- Set the PORT environment variable.
- Serve the app via the included Node server.

### Example Render deployment
1. Create a new Web Service.
2. Connect this repository.
3. Set build command to: `npm install`
4. Set start command to: `node server.js`

## Notes
- The current version uses in-memory storage for demo purposes.
- Replace the mock market feed and auth store with a real database and live market API before public launch.
