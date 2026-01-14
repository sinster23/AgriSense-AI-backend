const sharp = require('sharp');
const path = require('path');
const { uploadsDir } = require('../utils/fileHandler');

class ImageProcessor {
  async splitIntoZones(imagePath, rows = 3, cols = 3) {
    try {
      const image = sharp(imagePath);
      const metadata = await image.metadata();
      const { width, height } = metadata;
      
      const zoneWidth = Math.floor(width / cols);
      const zoneHeight = Math.floor(height / rows);
      
      const zones = [];
      
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const left = col * zoneWidth;
          const top = row * zoneHeight;
          
          const zoneId = `zone_${row}_${col}`;
          const zonePath = path.join(uploadsDir, `${path.parse(imagePath).name}_${zoneId}.jpg`);
          
          await image
            .clone()
            .extract({ left, top, width: zoneWidth, height: zoneHeight })
            .toFile(zonePath);
          
          zones.push({
            id: zoneId,
            position: { row, col },
            coordinates: { left, top, width: zoneWidth, height: zoneHeight },
            path: zonePath,
            url: `/uploads/${path.basename(zonePath)}`
          });
        }
      }
      
      return zones;
    } catch (error) {
      throw new Error(`Error splitting image: ${error.message}`);
    }
  }

  async getImageStats(imagePath) {
    try {
      const image = sharp(imagePath);
      const stats = await image.stats();
      
      const avgIntensity = stats.channels.reduce((sum, ch) => sum + ch.mean, 0) / stats.channels.length;
      const variance = stats.channels.reduce((sum, ch) => sum + ch.stdev, 0) / stats.channels.length;
      
      return { avgIntensity, variance };
    } catch (error) {
      throw new Error(`Error getting image stats: ${error.message}`);
    }
  }
}

module.exports = new ImageProcessor();