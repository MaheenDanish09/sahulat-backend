import 'dotenv/config';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import app from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

  const httpServer = http.createServer(app);

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, '..', 'vite.config.js'),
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
