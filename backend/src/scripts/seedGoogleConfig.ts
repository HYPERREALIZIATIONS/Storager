import { PrismaClient } from '@prisma/client';
import { encrypt } from '../utils/encryption';

const prisma = new PrismaClient();

async function main() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret) {
    console.log('No Google credentials found in env, skipping seed');
    process.exit(0);
  }

  const key = process.env.TOKEN_ENCRYPTION_KEY;
  if (!key) {
    console.error('TOKEN_ENCRYPTION_KEY is required');
    process.exit(1);
  }

  await prisma.providerConfig.upsert({
    where: { key: 'GOOGLE_CLIENT_ID' },
    update: { encValue: encrypt(clientId, key) },
    create: { key: 'GOOGLE_CLIENT_ID', encValue: encrypt(clientId, key) }
  });

  await prisma.providerConfig.upsert({
    where: { key: 'GOOGLE_CLIENT_SECRET' },
    update: { encValue: encrypt(clientSecret, key) },
    create: { key: 'GOOGLE_CLIENT_SECRET', encValue: encrypt(clientSecret, key) }
  });

  if (redirectUri) {
    await prisma.providerConfig.upsert({
      where: { key: 'GOOGLE_REDIRECT_URI' },
      update: { encValue: encrypt(redirectUri, key) },
      create: { key: 'GOOGLE_REDIRECT_URI', encValue: encrypt(redirectUri, key) }
    });
  }

  console.log('Google OAuth config seeded successfully');
  await prisma.$disconnect();
}

main().catch(console.error);
