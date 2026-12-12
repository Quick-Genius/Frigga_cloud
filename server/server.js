import { createApp } from './src/app.js';
import { connectDB } from './src/config/db.js';
import { getEnv, validateEnv } from './src/config/env.js';

async function startServer() {
  validateEnv();
  const env = getEnv();

  await connectDB(env.mongoUri);
  console.log('Connected to MongoDB');

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`ExpiryWatch API listening on port ${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
