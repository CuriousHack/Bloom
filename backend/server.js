const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();
const authRoutes = require('./modules/auth/route');

const app = express();
// The production host sits behind one trusted reverse proxy; use the client IP for limits.
app.set('trust proxy', 1);

// Middleware
// 1. Get the raw value from Render
const rawFrontend = process.env.FRONTEND_URL;

// 2. Format it into a valid Origin URL
const allowedOrigin = rawFrontend 
  ? (rawFrontend.includes('onrender.com') 
      ? (rawFrontend.startsWith('http') ? rawFrontend : `https://${rawFrontend}`)
      : `https://${rawFrontend}.onrender.com`) 
  : 'http://localhost:5173'; // Fallback for local Vite development

app.use(cors({
  // Using 'true' reflects the request origin (same as wildcard but safer)
  origin: allowedOrigin, 
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/cooperatives', require('./modules/cooperatives/route'));
app.use('/api/contributions', require('./modules/contributions/route'));

function healthCheck(req, res) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ status: 'Bloom API is unavailable', database: 'disconnected' });
  }
  res.json({ status: 'Bloom API is live' });
}

app.get('/api/health', healthCheck);

const PORT = process.env.PORT || 5000;

async function startServer() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required to start the API');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅ MongoDB Connected');

  return app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('❌ Unable to start API:', err.message);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer, healthCheck };
