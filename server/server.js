import { createApp } from './src/app.js';
import { env } from './src/config/env.js';
import { prisma } from './src/db/prisma.js';
import { scheduleEligibilityJob } from './src/jobs/eligibility.job.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`🚀 API listening on http://localhost:${env.PORT}/api (${env.NODE_ENV})`);
  scheduleEligibilityJob();
});

const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down…`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
