import { createApp } from './src/app.js';
import { connectDB } from './src/config/db.js';
import { getEnv, validateEnv } from './src/config/env.js';
import { ApiKey } from './src/models/ApiKey.js';
import { ApiKeyUsage } from './src/models/ApiKeyUsage.js';
import { Item } from './src/models/Item.js';

// Mongoose builds indexes in the background and swallows failures. A silently missing unique index
// already caused duplicate items once, so build them up front and shout if one cannot be created.
async function ensureIndexes() {
  const models = [Item, ApiKey, ApiKeyUsage];
  const outcomes = await Promise.allSettled(models.map((model) => model.init()));
  outcomes.forEach((outcome, i) => {
    if (outcome.status === 'rejected') {
      console.error(
        `\n!! Index build FAILED for ${models[i].modelName}: ${outcome.reason?.message}\n` +
          '!! If this is a duplicate key error, existing duplicates must be merged first:\n' +
          '!!   node scripts/dedupe-external-ids.js            (dry run)\n' +
          '!!   node scripts/dedupe-external-ids.js --apply    (merge duplicates)\n'
      );
    }
  });
}

async function startServer() {
  validateEnv();
  const env = getEnv();

  await connectDB(env.mongoUri);
  console.log('Connected to MongoDB');
  await ensureIndexes();

  if (env.nodeEnv === 'production' && env.trustProxy === undefined) {
    console.warn(
      'TRUST_PROXY is not set. If this service runs behind a reverse proxy or platform router, ' +
        'every client shares one rate-limit bucket. Set TRUST_PROXY=1 (number of proxy hops).'
    );
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`ExpiryWatch API listening on port ${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
