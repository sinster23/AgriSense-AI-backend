const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const analysisRoutes = require('./routes/analysisRoutes');
const errorHandler = require('./middleware/errorHandler');
const { ensureUploadDir } = require('./utils/fileHandler');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.use('/api', analysisRoutes);

// Error handling
app.use(errorHandler);

// Initialize
async function initialize() {
  await ensureUploadDir();
  console.log('📁 Upload directory initialized');
}

initialize();

module.exports = app;
