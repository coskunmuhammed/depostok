const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const migDir = path.join(__dirname, '..', 'prisma', 'migrations', '20260726120000_init_phase41_and_phase5');
if (!fs.existsSync(migDir)) {
  fs.mkdirSync(migDir, { recursive: true });
}

const migFile = path.join(migDir, 'migration.sql');

console.log('Generating schema diff SQL...');
const diffSql = execSync('npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script', {
  encoding: 'utf-8',
  maxBuffer: 10 * 1024 * 1024
});

fs.writeFileSync(migFile, diffSql, 'utf-8');
console.log('Clean diff SQL written to migration.sql!');

// Now run append_rls script logic
const { appendRlsAndTriggers } = require('./append_rls.js');
appendRlsAndTriggers();
