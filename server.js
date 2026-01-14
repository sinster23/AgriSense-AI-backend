const dotenv = require('dotenv');
dotenv.config();
const app = require('./src/app');
const config = require('./src/config');

app.listen(config.PORT, () => {
  console.log(`🚀 AgriGuard API running on port ${config.PORT}`);
  console.log(`📡 API endpoint: http://localhost:${config.PORT}/api`);
});