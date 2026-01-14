const express = require('express');
const router = express.Router();
const analysisController = require('../controllers/analysisController');
const { upload } = require('../utils/fileHandler');
const geminiService = require('../services/geminiService');

router.get('/health', analysisController.healthCheck);
router.post('/analyze', upload.single('image'), analysisController.analyzeImage);
router.get('/analysis/:id', analysisController.getAnalysisById);
router.post('/voice-script', async (req, res) => {
  try {
    const { tab, farmerData } = req.body;

    if (!tab) {
      return res.status(400).json({
        success: false,
        error: 'Tab parameter is required'
      });
    }

    if (!farmerData) {
      return res.status(400).json({
        success: false,
        error: 'Farmer data is required'
      });
    }

    console.log(`🎙️  Generating voice script for tab: ${tab}`);

    const result = await geminiService.generateVoiceScript(tab, farmerData);

    res.json(result);

  } catch (error) {
    console.error('❌ Voice script error:', error);
    res.status(500).json({
      success: false,
      script: 'Unable to generate voice guidance at this time.',
      error: error.message
    });
  }
});

module.exports = router;
