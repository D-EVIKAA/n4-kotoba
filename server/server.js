require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const apiRoutes = require('./routes/api');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = [
    process.env.CLIENT_URL || 'http://localhost:3000',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:4173',
  ];

  const isAllowedDynamicOrigin = (origin) =>
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(
      origin
    ) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || isAllowedDynamicOrigin(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Ensure UTF-8 JSON headers
  app.use('/api', (req, res, next) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    next();
  });

  app.use('/api', apiRoutes);
  app.use('/api', notFoundHandler);

  app.get('/', (req, res) => {
    res.json({
      name: 'N4 Kotoba API',
      status: 'running',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    });
  });

  app.use(errorHandler);
  return app;
}

const PORT = Number(process.env.PORT) || 5050;

if (require.main === module) {
  connectDB()
    .then(() => {
      const app = createApp();
      console.log(`MongoDB connected: ${mongoose.connection.name} (${mongoose.connection.host})`);
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`N4 Kotoba API server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to connect to MongoDB:', err.message);
      process.exit(1);
    });
}

module.exports = { createApp };
