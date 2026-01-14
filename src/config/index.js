module.exports = {
  PORT: process.env.PORT || 5000,
  UPLOAD_DIR: 'uploads',
  MAX_FILE_SIZE: 10 * 1024 * 1024, // 10MB
  ALLOWED_FILE_TYPES: /jpeg|jpg|png/,
  DEFAULT_GRID_SIZE: 3,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: 'gemini-2.5-flash', 
};
