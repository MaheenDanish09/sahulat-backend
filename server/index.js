import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import walletRoutes from './routes/walletRoutes.js';
import { initializeSocketIO } from './socket/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function listenOnAvailablePort(httpServer, requestedPort) {
  return new Promise((resolve, reject) => {
    let port = requestedPort;
    const lastPort = Math.min(requestedPort + 20, 65535);

    const tryListen = () => {
      const onListening = () => {
        httpServer.off('error', onError);
        resolve(httpServer.address().port);
      };

      const onError = (err) => {
        httpServer.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && port < lastPort) {
          port += 1;
          tryListen();
          return;
        }
        reject(err);
      };

      httpServer.once('listening', onListening);
      httpServer.once('error', onError);
      httpServer.listen(port, '0.0.0.0');
    };

    tryListen();
  });
}

async function startServer() {
  await connectDatabase();

  const app = express();
  const httpServer = http.createServer(app);

  // Attach JWT-authenticated Socket.IO server on the shared HTTP server
  initializeSocketIO(httpServer);

  const allowedFrontendOrigin = env.appUrl.replace(/\/+$/, '');
  app.use((req, res, next) => {
    const origin = req.get('Origin');
    const isAllowedOrigin =
      Boolean(origin) && origin.replace(/\/+$/, '') === allowedFrontendOrigin;

    if (isAllowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, Idempotency-Key'
      );
      res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
      return res.sendStatus(isAllowedOrigin ? 204 : 403);
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // REST API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/providers', providerRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'sahulat-api' });
  });

  // Multer & API error handler
  app.use((err, req, res, next) => {
    if (err && err.name === 'MulterError') {
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    }
    if (err && req.path.startsWith('/api/')) {
      return res.status(400).json({ error: err.message || 'Request error.' });
    }
    next(err);
  });

  if (env.nodeEnv === 'production') {
    const distPath = path.resolve(rootDir, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(rootDir, 'vite.config.js'),
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = await listenOnAvailablePort(httpServer, env.port);
  if (port !== env.port) {
    console.log(`[Sahulat] Port ${env.port} is in use; using ${port} instead.`);
  }
  console.log(`[Sahulat] Local: http://localhost:${port}`);
}

startServer().catch((err) => {
  console.error('[Sahulat] Failed to start server:', err);
  process.exit(1);
});
