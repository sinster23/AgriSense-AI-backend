const path = require('path');
const imageProcessor = require('../services/imageProcessor');
const analysisService = require('../services/analysisService');

class AnalysisController {
  async analyzeImage(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file uploaded' });
      }
      
      const imagePath = req.file.path;
      const gridSize = req.body.gridSize ? parseInt(req.body.gridSize) : 3;
      
      console.log('📸 Splitting image into zones...');
      const zones = await imageProcessor.splitIntoZones(imagePath, gridSize, gridSize);
      
      console.log('🔍 Analyzing zones...');
      const analyses = await Promise.all(
        zones.map(zone => analysisService.analyzeZone(zone.path))
      );
      
      const stressMap = analysisService.generateStressMap(zones, analyses);
      const summary = analysisService.generateSummary(analyses);
      
      const basicAnalysis = {
        originalImage: `/uploads/${path.basename(imagePath)}`,
        gridSize,
        totalZones: zones.length,
        stressMap,
        summary
      };
      
      // Get AI recommendations from Gemini
      console.log('🤖 Getting AI recommendations...');
      const aiRecommendations = await analysisService.getAIRecommendations(basicAnalysis);
      
      res.json({
        success: true,
        data: {
          ...basicAnalysis,
          aiRecommendations // Added AI insights
        }
      });
      
    } catch (error) {
      console.error('❌ Analysis error:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  }

  async getAnalysisById(req, res) {
    res.status(501).json({ error: 'Not implemented yet' });
  }

  async healthCheck(req, res) {
    res.json({ 
      status: 'ok', 
      message: 'AgriGuard API is running',
      geminiEnabled: !!process.env.GEMINI_API_KEY
    });
  }
}

module.exports = new AnalysisController();
