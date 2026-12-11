const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
require('dotenv').config();
const authRoutes = require('./modules/auth/route');

const app = express();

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

// Database Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.log("❌ Connection Error:", err));

app.use('/api/auth', authRoutes);
app.use('/api/cooperatives', require('./modules/cooperatives/route'));
app.use('/api/contributions', require('./modules/contributions/route'));

// Add a simple health check instead (Optional but helpful for Render)
app.get('/api/health', (req, res) => res.json({ status: 'Bloom API is live' }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
