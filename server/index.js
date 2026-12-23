const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

if (!config.mongoUri) {
  console.error('MONGO_URI is not set');
  process.exit(1);
}
if (config.isProd && !config.mapsKey) {
  console.warn('GOOGLE_MAPS_API_KEY is not set: quotes and bookings will be refused.');
}

mongoose
  .connect(config.mongoUri)
  .then(() => app.listen(config.port, () => console.log(`Server running on port ${config.port}`)))
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
