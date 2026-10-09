// Run the nightly eligibility job once, by hand:  npm run job:eligibility -w server
import { runEligibilityJob } from '../src/jobs/eligibility.job.js';
import { prisma } from '../src/db/prisma.js';

runEligibilityJob({ trigger: 'cli' })
  .then((r) => console.log(r))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
