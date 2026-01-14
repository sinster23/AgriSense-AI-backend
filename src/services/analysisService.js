const imageProcessor = require('./imageProcessor');
const geminiService = require('./geminiService');

class AnalysisService {
  async analyzeZone(zonePath) {
    try {
      const { avgIntensity, variance } = await imageProcessor.getImageStats(zonePath);
      
      let stressLevel = 'healthy';
      let confidence = 0;
      
      if (avgIntensity < 80) {
        stressLevel = 'severe';
        confidence = 0.85;
      } else if (avgIntensity < 120) {
        stressLevel = 'moderate';
        confidence = 0.72;
      } else if (variance > 40) {
        stressLevel = 'mild';
        confidence = 0.68;
      } else {
        stressLevel = 'healthy';
        confidence = 0.90;
      }
      
      return {
        stressLevel,
        confidence,
        indicators: {
          avgColorIntensity: Math.round(avgIntensity),
          colorVariance: Math.round(variance),
          estimatedHealth: stressLevel === 'healthy' ? 'Good' : 'Needs Attention'
        },
        reasoning: this.generateReasoning(stressLevel, avgIntensity, variance)
      };
    } catch (error) {
      throw new Error(`Error analyzing zone: ${error.message}`);
    }
  }

  generateReasoning(stressLevel, intensity, variance) {
    const reasons = {
      healthy: `Zone shows uniform green coloration with high color intensity (${Math.round(intensity)}). No visible signs of stress. Variance is low indicating consistent crop health.`,
      mild: `Slight color variations detected (variance: ${Math.round(variance)}). May indicate early nutrient deficiency or minor water stress. Recommend monitoring.`,
      moderate: `Reduced color intensity (${Math.round(intensity)}) suggests potential stress. Could be due to water shortage, pest activity, or nutrient imbalance. Immediate attention recommended.`,
      severe: `Low color intensity (${Math.round(intensity)}) indicates significant crop stress. Possible causes: severe drought, disease outbreak, or nutrient deficiency. Urgent intervention required.`
    };
    
    return reasons[stressLevel] || 'Analysis inconclusive.';
  }

  generateStressMap(zones, analyses) {
    return zones.map((zone, idx) => ({
      ...zone,
      analysis: analyses[idx],
      color: this.getStressColor(analyses[idx].stressLevel)
    }));
  }

  getStressColor(stressLevel) {
    const colors = {
      healthy: '#10b981',
      mild: '#fbbf24',
      moderate: '#f97316',
      severe: '#ef4444'
    };
    return colors[stressLevel] || '#6b7280';
  }

  calculateOverallHealth(analyses) {
    const weights = { healthy: 100, mild: 70, moderate: 40, severe: 10 };
    return analyses.reduce((sum, a) => sum + weights[a.stressLevel], 0) / analyses.length;
  }

  generateSummary(analyses) {
    return {
      overallHealth: Math.round(this.calculateOverallHealth(analyses)),
      healthyZones: analyses.filter(a => a.stressLevel === 'healthy').length,
      stressedZones: analyses.filter(a => a.stressLevel !== 'healthy').length,
      criticalZones: analyses.filter(a => a.stressLevel === 'severe').length
    };
  }

  // NEW METHOD: Get AI recommendations
  async getAIRecommendations(analysisData) {
    return await geminiService.analyzeStressPatterns(analysisData);
  }
}

module.exports = new AnalysisService();