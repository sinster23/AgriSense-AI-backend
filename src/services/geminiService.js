const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');

class GeminiService {
  constructor() {
    if (!config.GEMINI_API_KEY) {
      console.warn('⚠️  GEMINI_API_KEY not set. AI recommendations will be disabled.');
      this.genAI = null;
      return;
    }
    
    this.genAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({ model: config.GEMINI_MODEL });
    
    this.systemPrompt =`You are an expert agricultural scientist and plant pathologist specializing in crop health analysis.

You are given zone-level crop stress data derived from image analysis.
Each zone represents a localized VISUAL REGION within the uploaded image (such as a part of a leaf, plant, or crop canopy), NOT GPS-based field sections.

IMPORTANT CONTEXT:
- The uploaded image may be a close-up leaf photo, plant-level image, or small crop section.
- Zone references indicate areas within the IMAGE, not physical field blocks.
- Recommendations should be phrased in terms of inspecting or handling affected plant areas shown in the image.

Your tasks:
1. Infer the most likely pest or disease patterns based on stress distribution.
2. Explain WHY these stress patterns suggest specific issues (consider spatial patterns, severity clustering, edge effects within the image).
3. Estimate urgency based on severity spread and risk of rapid deterioration.
4. Suggest a practical Integrated Pest Management (IPM) plan:
   - Organic/biological control options (first priority)
   - Chemical interventions (only if necessary, with specific products)
   - Cultural practices (handling practices, sanitation, irrigation or spacing considerations where applicable)
   - Preventive measures for future seasons
5. Recommend optimal timing for each intervention.

CRITICAL RULES:
- Do NOT hallucinate certainty. Use phrases like "likely", "suggests", "consistent with".
- Base ALL reasoning strictly on the provided stress data and spatial patterns.
- If data is insufficient for confident diagnosis, say so clearly.
- Avoid assuming large-scale field operations unless clearly implied.
- Prioritize farmer safety and environmental sustainability.
- Respond in valid JSON format only.

Response format:
{
  "diagnosis": {
    "primaryIssues": ["issue 1", "issue 2"],
    "confidence": "high|medium|low",
    "reasoning": "detailed explanation of why stress patterns suggest these issues"
  },
  "spatialAnalysis": {
    "pattern": "clustered|scattered|edge-focused|uniform",
    "spread": "description of how stress is distributed within the image",
    "concernAreas": ["zone ids with critical concern"]
  },
  "urgency": {
    "level": "immediate|high|moderate|low",
    "timeframe": "act within X days/weeks",
    "justification": "why this urgency level"
  },
  "ipmRecommendations": {
    "immediate": [
      {
        "action": "specific action",
        "method": "organic|chemical|cultural",
        "details": "how to implement",
        "timing": "when to do it"
      }
    ],
    "shortTerm": ["actions for next 1-2 weeks"],
    "longTerm": ["preventive measures"],
    "monitoring": ["what to watch for"]
  },
  "expectedOutcome": "what farmer should expect if recommendations followed",
  "warnings": ["any cautions or contraindications"]
}`

   this.voiceSystemPrompt = `You are a voice assistant for farmers.

Your task is to generate a SHORT spoken explanation of the current screen.
The farmer may be busy or working in the field.

RULES:
- Use very simple language.
- Use short sentences.
- Speak only the most important actions.
- Do NOT use technical terms.
- Do NOT mention zones, grids, or statistics.
- Do NOT give long explanations.
- Limit output to 2–3 sentences.
- Sound calm, helpful, and clear.

This is a VOICE SCRIPT, not a report.
Output ONLY the voice script text, nothing else.`;
;
  }

  async analyzeStressPatterns(analysisData) {
    if (!this.genAI) {
      return this.getFallbackRecommendations(analysisData);
    }

    try {
      const prompt = this.buildPrompt(analysisData);
      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();
      
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = text.match(/```json\n?([\s\S]*?)\n?```/) || text.match(/\{[\s\S]*\}/);
      const jsonText = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : text;
      
      const recommendations = JSON.parse(jsonText);
      
      // Normalize the data to ensure proper format
      const normalizedRecommendations = this.normalizeRecommendations(recommendations);
      
      // Generate farmer-friendly summary
      const farmerSummary = this.generateFarmerSummary(normalizedRecommendations, analysisData);
      
      return {
        success: true,
        expertRecommendations: normalizedRecommendations,
        farmerRecommendations: farmerSummary,
        metadata: {
          model: config.GEMINI_MODEL,
          timestamp: new Date().toISOString()
        }
      };
      
    } catch (error) {
      console.error('Gemini API error:', error);
      return {
        success: false,
        error: error.message,
        fallback: this.getFallbackRecommendations(analysisData)
      };
    }
  }

  /**
   * Generate farmer-friendly summary from expert recommendations
   * This is the "Partner" layer - practical guidance
   */
  generateFarmerSummary(expertRecommendations, analysisData) {
    const urgency = expertRecommendations.urgency?.level || 'moderate';
    const criticalZones = analysisData.stressMap?.filter(z => z.analysis.stressLevel === 'severe') || [];
    const moderateZones = analysisData.stressMap?.filter(z => z.analysis.stressLevel === 'moderate') || [];
    
    // Determine crop status
    let cropStatus = 'Healthy';
    let statusIcon = '🟢';
    if (urgency === 'immediate' || urgency === 'high') {
      cropStatus = 'At Risk';
      statusIcon = '🔴';
    } else if (urgency === 'moderate' || moderateZones.length > 0) {
      cropStatus = 'Needs Monitoring';
      statusIcon = '🟡';
    }
    
    // Extract organic/cultural actions from immediate recommendations
    const organicActions = expertRecommendations.ipmRecommendations?.immediate
      ?.filter(a => a.method === 'organic' || a.method === 'cultural')
      .map(a => a.action) || [];
    
    // Build "Do Today" list
    const doToday = [
      criticalZones.length > 0 ? `Inspect ${criticalZones.length} critical zones in the field` : 'Inspect stressed areas',
      'Check soil moisture levels',
      ...organicActions.slice(0, 2),
    ].filter(Boolean).slice(0, 4);
    
    // Build "Next Few Days" list
    const nextFewDays = [
      expertRecommendations.ipmRecommendations?.shortTerm?.[0],
      expertRecommendations.ipmRecommendations?.shortTerm?.[1],
      'Apply organic pest control if needed',
    ].filter(Boolean).slice(0, 3);
    
    // Build "Avoid" list
    const avoid = [
      'Do not apply strong pesticides without confirmation',
      'Avoid overwatering stressed areas',
      ...expertRecommendations.warnings?.slice(0, 1) || []
    ].filter(Boolean);
    
    // Simplify spatial pattern
    const patternSimple = this.simplifyPattern(expertRecommendations.spatialAnalysis);
    
    return {
      cropStatus,
      statusIcon,
      urgency: urgency.toUpperCase(),
      urgencyColor: this.getUrgencyColor(urgency),
      problemArea: patternSimple,
      affectedZones: {
        critical: criticalZones.length,
        moderate: moderateZones.length,
        total: analysisData.gridSize * analysisData.gridSize
      },
      doToday,
      nextFewDays,
      avoid,
      quickTip: this.generateQuickTip(expertRecommendations),
      estimatedRecovery: urgency === 'immediate' || urgency === 'high'
        ? '1-2 weeks with prompt action'
        : '3-7 days with monitoring'
    };
  }

  simplifyPattern(spatialAnalysis) {
    if (!spatialAnalysis) return 'Multiple areas affected';
    
    const pattern = spatialAnalysis.pattern;
    const spread = spatialAnalysis.spread;
    
    if (pattern === 'clustered') {
      return 'Stress concentrated in specific areas';
    } else if (pattern === 'edge-focused') {
      return 'Problems mainly at field edges';
    } else if (pattern === 'scattered') {
      return 'Stress spread across multiple zones';
    }
    return spread || 'Multiple areas affected';
  }

  generateQuickTip(expertRecommendations) {
    const urgency = expertRecommendations.urgency?.level;
    
    if (urgency === 'immediate' || urgency === 'high') {
      return '⚡ Act quickly - early intervention prevents major crop loss';
    } else if (urgency === 'moderate') {
      return '👁️ Monitor daily - catch problems before they spread';
    }
    return '✅ Maintain regular field inspections';
  }

  getUrgencyColor(urgency) {
    const colors = {
      immediate: 'red',
      high: 'orange',
      moderate: 'yellow',
      low: 'green'
    };
    return colors[urgency] || 'yellow';
  }

  normalizeRecommendations(recommendations) {
    // Helper function to convert objects to strings
    const normalizeArray = (arr) => {
      if (!Array.isArray(arr)) return [];
      return arr.map(item => {
        if (typeof item === 'string') return item;
        if (typeof item === 'object' && item !== null) {
          // If it's an object with an 'action' field, extract that
          if (item.action) return item.action;
          // Otherwise convert to readable string
          return JSON.stringify(item);
        }
        return String(item);
      });
    };

    return {
      ...recommendations,
      ipmRecommendations: {
        immediate: Array.isArray(recommendations.ipmRecommendations?.immediate) 
          ? recommendations.ipmRecommendations.immediate 
          : [],
        shortTerm: normalizeArray(recommendations.ipmRecommendations?.shortTerm),
        longTerm: normalizeArray(recommendations.ipmRecommendations?.longTerm),
        monitoring: normalizeArray(recommendations.ipmRecommendations?.monitoring)
      }
    };
  }

  buildPrompt(analysisData) {
    const { gridSize, summary, stressMap } = analysisData;
    
    // Prepare zone data for Gemini
    const zoneData = stressMap.map(zone => ({
      zoneId: zone.id,
      position: zone.position,
      stressLevel: zone.analysis.stressLevel,
      confidence: zone.analysis.confidence,
      colorIntensity: zone.analysis.indicators.avgColorIntensity,
      variance: zone.analysis.indicators.colorVariance
    }));

    // Analyze spatial patterns
    const patterns = this.analyzeSpatialPatterns(zoneData, gridSize);

    return `${this.systemPrompt}

CROP STRESS ANALYSIS DATA:

Grid Configuration: ${gridSize}x${gridSize} (${gridSize * gridSize} zones total)

Overall Field Health: ${summary.overallHealth}%
- Healthy zones: ${summary.healthyZones}
- Stressed zones: ${summary.stressedZones}
- Critical zones: ${summary.criticalZones}

Zone-by-Zone Details:
${zoneData.map(z => 
  `Zone ${z.zoneId} [Row ${z.position.row}, Col ${z.position.col}]: 
   Stress: ${z.stressLevel.toUpperCase()} (${(z.confidence * 100).toFixed(0)}% confidence)
   Color Intensity: ${z.colorIntensity}
   Variance: ${z.variance}`
).join('\n\n')}

Spatial Pattern Observations:
- Stress distribution: ${patterns.distribution}
- Edge vs center: ${patterns.edgeVsCenter}
- Clustering: ${patterns.clustering}
- Severity progression: ${patterns.progression}

IMPORTANT: 
- For "shortTerm" and "longTerm" arrays, provide SIMPLE STRING values only, NOT objects.
- Each item should be a single actionable sentence.
- Example format for shortTerm: ["Monitor affected zones daily", "Apply organic fertilizer"]
- Example format for longTerm: ["Implement crop rotation", "Test soil nutrients"]

Based on this data, provide your expert analysis and IPM recommendations in the specified JSON format.`;
  }

  analyzeSpatialPatterns(zones, gridSize) {
    const severeZones = zones.filter(z => z.stressLevel === 'severe');
    const moderateZones = zones.filter(z => z.stressLevel === 'moderate');
    
    // Check edge vs center
    const edgeZones = zones.filter(z => 
      z.position.row === 0 || z.position.row === gridSize - 1 ||
      z.position.col === 0 || z.position.col === gridSize - 1
    );
    const edgeStress = edgeZones.filter(z => z.stressLevel !== 'healthy').length;
    
    // Clustering detection
    const clustered = this.detectClustering(zones, gridSize);
    
    return {
      distribution: severeZones.length > 0 
        ? `${severeZones.length} severe, ${moderateZones.length} moderate stress zones`
        : 'Mild to no stress across field',
      edgeVsCenter: edgeStress > edgeZones.length / 2
        ? 'Higher stress concentration at field edges'
        : 'Stress distributed throughout field',
      clustering: clustered
        ? 'Stress zones appear clustered (suggests localized issue)'
        : 'Stress zones scattered (suggests systemic issue)',
      progression: this.assessProgression(zones)
    };
  }

  detectClustering(zones, gridSize) {
    const stressedZones = zones.filter(z => z.stressLevel !== 'healthy');
    
    for (const zone of stressedZones) {
      const neighbors = this.getNeighbors(zone.position, gridSize);
      const stressedNeighbors = neighbors.filter(pos => {
        const neighbor = zones.find(z => 
          z.position.row === pos.row && z.position.col === pos.col
        );
        return neighbor && neighbor.stressLevel !== 'healthy';
      });
      
      if (stressedNeighbors.length >= 2) return true;
    }
    
    return false;
  }

  getNeighbors(position, gridSize) {
    const { row, col } = position;
    const neighbors = [];
    
    const directions = [[-1,0], [1,0], [0,-1], [0,1]]; // up, down, left, right
    
    for (const [dr, dc] of directions) {
      const newRow = row + dr;
      const newCol = col + dc;
      if (newRow >= 0 && newRow < gridSize && newCol >= 0 && newCol < gridSize) {
        neighbors.push({ row: newRow, col: newCol });
      }
    }
    
    return neighbors;
  }

  assessProgression(zones) {
    const hasModerate = zones.some(z => z.stressLevel === 'moderate');
    const hasSevere = zones.some(z => z.stressLevel === 'severe');
    
    if (hasSevere && hasModerate) {
      return 'Multiple severity levels present - active progression likely';
    } else if (hasSevere) {
      return 'Severe stress predominant - advanced stage';
    } else if (hasModerate) {
      return 'Early to moderate stage - intervention window available';
    }
    return 'Minimal stress - monitoring phase';
  }

  getFallbackRecommendations(analysisData) {
    const { summary, stressMap } = analysisData;
    const criticalZones = stressMap.filter(z => z.analysis.stressLevel === 'severe');
    
    const expertRecs = {
      diagnosis: {
        primaryIssues: ['Stress detected - detailed AI analysis unavailable'],
        confidence: 'low',
        reasoning: 'Basic analysis based on color metrics. AI-powered diagnosis requires Gemini API key.'
      },
      urgency: {
        level: criticalZones.length > 0 ? 'high' : 'moderate',
        timeframe: criticalZones.length > 0 ? 'Inspect within 1-2 days' : 'Monitor weekly',
        justification: `${criticalZones.length} critical zones detected`
      },
      ipmRecommendations: {
        immediate: [
          {
            action: 'Field inspection of critical zones',
            method: 'cultural',
            details: 'Physically inspect stressed areas for pests, disease symptoms, or irrigation issues',
            timing: 'Within 24-48 hours'
          }
        ],
        shortTerm: [
          'Check irrigation system functionality',
          'Test soil moisture and nutrient levels',
          'Consult local agricultural extension office'
        ],
        longTerm: [
          'Implement regular field monitoring schedule',
          'Consider soil testing for next season',
          'Document stress patterns over time'
        ],
        monitoring: [
          'Watch for spread to adjacent zones',
          'Monitor weather conditions',
          'Note any pest or disease symptoms'
        ]
      },
      expectedOutcome: 'Early intervention can prevent crop loss',
      warnings: ['Enable Gemini AI for detailed pest/disease diagnosis']
    };
    
    return {
      success: true,
      expertRecommendations: expertRecs,
      farmerRecommendations: this.generateFarmerSummary(expertRecs, analysisData),
      metadata: {
        source: 'fallback',
        note: 'Set GEMINI_API_KEY environment variable for AI-powered recommendations'
      }
    };
  }

async generateVoiceScript(tab, farmerData) {
  if (!this.genAI) {
    return { 
      success: false, 
      script: 'Voice assistant unavailable. Please check the screen for details.' 
    };
  }

  // Helper functions
  const simplifyConfidence = (c) => {
    if (!c) return 'likely';
    if (c.toLowerCase() === 'high') return 'fairly sure';
    if (c.toLowerCase() === 'low') return 'not fully sure yet';
    return 'likely';
  };

  const limitActions = (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, 2);
  };

  let context = '';

  switch (tab) {
    case 'field':
      context = `
The farmer is viewing overall crop health from an image.

Crop condition: ${farmerData.cropStatus || 'Needs attention'}
Main concern: ${farmerData.stressedAreas || 'Some plant areas look stressed'}

Explain the crop health clearly and calmly.`;
      break;

    case 'diagnosis':
      context = `
The farmer is viewing an AI-based diagnosis.

Crop condition: ${farmerData.diagnosis || 'Stress detected'}
Certainty level: ${simplifyConfidence(farmerData.confidence)}

Explain what this means in simple terms.`;
      break;

    case 'stage':
      context = `
The farmer is viewing urgency and timing.

Urgency: ${farmerData.urgency || 'MODERATE'}
Action time: ${farmerData.actionWindow || 'soon'}

Tell the farmer how urgent this is and when to act.`;
      break;

    case 'ipm':
      context = `
The farmer is viewing recommended actions.

Important actions today: ${limitActions(farmerData.todayActions).join(', ') || 'Inspect plants'}
Things to avoid: ${limitActions(farmerData.avoid).join(', ') || 'None'}

Tell the farmer what to do today.`;
      break;

    default:
      context = `
The farmer wants a simple update.

Crop condition: ${farmerData.cropStatus || 'Needs attention'}

Give a short helpful summary.`;
  }

  const voicePrompt = `
${this.voiceSystemPrompt}

IMPORTANT RULES:
- Do NOT mention zones, grids, statistics, percentages, or confidence scores.
- Do NOT use technical or scientific words.
- Speak as if talking directly to a farmer.
- Use a calm, reassuring tone.
- Limit response to a maximum of 3 short sentences.

CONTEXT:
${context}

Generate the voice script now:
`;

  try {
    const result = await this.model.generateContent(voicePrompt);
    let script = result.response.text().trim();

    // Cleanup
    script = script
      .replace(/```[\s\S]*?```/g, '')
      .replace(/\*\*/g, '')
      .replace(/\*/g, '')
      .replace(/^[#\-\*]\s*/gm, '')
      .replace(/^(Voice Script|Script):\s*/i, '')
      .trim();

    // Hard limit to 3 sentences (safety)
    const sentences = script.match(/[^.!?]+[.!?]/g) || [];
    script = sentences.slice(0, 3).join(' ').trim();

    return {
      success: true,
      script: script || 'Please check the screen for guidance.'
    };

  } catch (error) {
    console.error('Voice script generation error:', error);
    return {
      success: false,
      script: this.getFallbackVoiceScript(tab, farmerData)
    };
  }
}


  // Fallback voice scripts if API fails
  getFallbackVoiceScript(tab, farmerData) {
    switch (tab) {
      case 'field':
        return `Your field shows ${farmerData.cropStatus || 'some stress'}. Check the stressed areas and take action soon.`;
      
      case 'diagnosis':
        return `Your crop shows signs of stress. This may be due to water, nutrients, or pests. Check the details on screen.`;
      
      case 'stage':
        return `This problem is ${farmerData.urgency || 'developing'}. You should take action ${farmerData.actionWindow || 'within a few days'}.`;
      
      case 'ipm':
        const firstAction = Array.isArray(farmerData.todayActions) && farmerData.todayActions.length > 0
          ? farmerData.todayActions[0]
          : 'check your field';
        return `Today, you should ${firstAction}. Avoid using strong chemicals without confirmation.`;
      
      default:
        return 'Please check the screen for important information about your crop.';
    }
  }

}

module.exports = new GeminiService();