import { connectDB, disconnectDB } from './server/src/config/db.js';
import { getEnv } from './server/src/config/env.js';
import { Item } from './server/src/models/Item.js';
import { ItemEvent } from './server/src/models/ItemEvent.js';
import { User } from './server/src/models/User.js';
import { hashPassword } from './server/src/services/authService.js';
import { getStatus } from './server/src/services/statusEngine.js';

function daysFromNow(days) {
  return new Date(Date.now() + days * 86_400_000);
}

async function seed() {
  const { mongoUri } = getEnv();
  if (!mongoUri) {
    throw new Error('MONGO_URI must be set in .env before running seed.js');
  }

  await connectDB(mongoUri);
  console.log('Connected to MongoDB for seeding...');

  const demoEmail = 'demo@expirywatch.dev';
  const adminEmail = 'admin@expirywatch.dev';

  await Promise.all([User.deleteMany({ email: { $in: [demoEmail, adminEmail] } })]);

  const [demoUser, adminUser] = await User.create([
    {
      email: demoEmail,
      passwordHash: await hashPassword('DemoPass123!'),
      role: 'member',
      notifications: { email: true, webhook: false },
    },
    {
      email: adminEmail,
      passwordHash: await hashPassword('AdminPass123!'),
      role: 'admin',
      notifications: { email: true, webhook: false },
    },
  ]);

  await Item.deleteMany({ owner: { $in: [demoUser._id, adminUser._id] } });

  const seedItemsSpec = [
    {
      name: 'Public Example TLS Certificate',
      type: 'ssl',
      source: 'auto',
      hostname: 'example.com',
      port: 443,
      expiresAt: null, // Unknown until "Check now" or daily job runs
      criticality: 'high',
      owner: demoUser._id,
      notes: 'Click "Check now" on the item detail page to inspect the live TLS certificate.',
      renewalUrl: 'https://letsencrypt.org/',
    },
    {
      name: 'Production Payment API Key',
      type: 'api_key',
      source: 'manual',
      expiresAt: daysFromNow(3), // Critical
      criticality: 'high',
      owner: demoUser._id,
      notes: 'Rotate key in provider dashboard and update Secrets Manager.',
      renewalUrl: 'https://dashboard.stripe.com/apikeys',
    },
    {
      name: 'Primary Marketing Domain',
      type: 'domain',
      source: 'manual',
      expiresAt: daysFromNow(18), // Expiring soon
      criticality: 'medium',
      owner: demoUser._id,
      notes: 'Verify auto-renew billing card before renewal window.',
      renewalUrl: 'https://dash.cloudflare.com/',
    },
    {
      name: 'Legacy Staging License',
      type: 'other',
      source: 'manual',
      expiresAt: daysFromNow(-4), // Expired
      criticality: 'low',
      owner: demoUser._id,
      notes: 'Confirm whether staging environment still requires this license.',
    },
    {
      name: 'Annual Monitoring SaaS Plan',
      type: 'subscription',
      source: 'manual',
      expiresAt: daysFromNow(120), // OK
      criticality: 'medium',
      owner: demoUser._id,
      notes: 'Annual invoice handled by finance team.',
    },
    {
      name: 'Admin Internal Portal Domain',
      type: 'domain',
      source: 'manual',
      expiresAt: daysFromNow(10), // Critical (high criticality <= 14d)
      criticality: 'high',
      owner: adminUser._id,
      notes: 'Admin-owned asset visible to admin accounts.',
    },
  ];

  const createdItems = [];
  for (const spec of seedItemsSpec) {
    const status = getStatus(spec.expiresAt, spec.criticality);
    const item = await Item.create({ ...spec, status });
    await ItemEvent.create({
      item: item._id,
      user: spec.owner,
      eventType: 'created',
      previousStatus: null,
      newStatus: status,
      metadata: { seeded: true },
    });
    createdItems.push(item);
  }

  const summary = createdItems.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});

  console.log('\nSeed completed successfully!');
  console.log('Demo Member Credentials: demo@expirywatch.dev / DemoPass123!');
  console.log('Demo Admin Credentials : admin@expirywatch.dev / AdminPass123!');
  console.log('Items seeded by status :', summary);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
