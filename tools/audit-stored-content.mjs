import { createRequire } from 'node:module';

const databases = [
  ['product', 'AUDIT_PRODUCT_DB_URL', [
    ['product', ['name', 'description', 'imageUrl']],
    ['category', ['name', 'description']],
    ['review', ['displayName', 'content']],
  ]],
  ['tutorial', 'AUDIT_TUTORIAL_DB_URL', [
    ['tutorial', ['title', 'excerpt', 'content', 'imageUrl', 'videoUrl', 'authorName', 'materials']],
  ]],
  ['user', 'AUDIT_USER_DB_URL', [['user', ['fullName', 'avatarUrl']]]],
];

function flags(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  const reasons = [];
  if (/<\/?[a-z][^>]*>/i.test(text)) reasons.push('markup');
  if (/\b(?:javascript|vbscript)\s*:|data\s*:\s*text\/html|\bon[a-z]+\s*=/i.test(text)) reasons.push('active-content-indicator');
  return reasons;
}

let checked = 0;
let flagged = 0;
let configured = 0;
for (const [service, variable, models] of databases) {
  const datasourceUrl = process.env[variable];
  if (!datasourceUrl) continue;
  configured++;
  const require = createRequire(new URL(`../services/${service}-service/package.json`, import.meta.url));
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient({ datasourceUrl });
  try {
    for (const [model, fields] of models) {
      let cursor;
      for (;;) {
        const rows = await prisma[model].findMany({
          select: Object.fromEntries(['id', ...fields].map((field) => [field, true])),
          orderBy: { id: 'asc' }, take: 200,
          ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        });
        if (!rows.length) break;
        for (const row of rows) {
          checked++;
          const matches = fields.map((field) => [field, flags(row[field])]).filter(([, reasons]) => reasons.length);
          if (!matches.length) continue;
          flagged++;
          console.log(JSON.stringify({ service, model, id: row.id, fields: Object.fromEntries(matches) }));
        }
        cursor = rows.at(-1).id;
      }
    }
  } catch (err) {
    console.error(`Unable to audit ${service}: ${err.code || err.name}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
if (!configured) {
  console.error('Set one or more AUDIT_*_DB_URL values for the service databases to scan.');
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ dryRun: true, services: configured, checked, flagged }));
}
