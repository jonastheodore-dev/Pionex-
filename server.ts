import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { apiRouter } from './server/routes/api';
import { pionexClient } from './server/pionex/client';
import { arbitrageEngine } from './server/arbitrage/engine';
import { logger } from './server/logger';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Mount API routes FIRST
  app.use('/api', apiRouter);

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Start Pionex Market Data & Arbitrage Engine
  try {
    logger.info('CONNECTION', 'Initializing Pionex Triangular Arbitrage Engine...');
    await pionexClient.start();
    arbitrageEngine.init();
    logger.success('SCANNER', 'Arbitrage Engine successfully started and scanning.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error('SCANNER', `Engine startup error: ${msg}`);
  }

  // Vite middleware for development vs static build in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pionex Arbitrage Server running on http://0.0.0.0:${PORT}`);
  });

  // Graceful shutdown
  const shutdown = () => {
    logger.info('CONNECTION', 'Shutting down server gracefully...');
    pionexClient.stop();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
