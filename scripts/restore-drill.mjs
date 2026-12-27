#!/usr/bin/env node
/**
 * Backup and restore drill.
 *
 * 1. Reads every row from the source database into a JSON dump with a checksum.
 * 2. Applies the migrations to the target database and truncates it.
 * 3. Loads the dump into the target.
 * 4. Compares row counts and the checksum of the restored rows with the source.
 *
 * Usage:
 *   SOURCE_DATABASE_URL=... TARGET_DATABASE_URL=... node scripts/restore-drill.mjs
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const TABLES = ['audits', 'audit_findings', 'audit_events', 'errors', 'rate_limit_hits'];
const JSON_COLUMNS = new Set(['findings', 'measured', 'meta', 'context']);

const source = process.env.SOURCE_DATABASE_URL;
const target = process.env.TARGET_DATABASE_URL;
if (!source || !target) {
  console.error('SOURCE_DATABASE_URL and TARGET_DATABASE_URL are required');
  process.exit(1);
}

function sslFor(url) {
  return /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false };
}

function checksum(rows) {
  const hash = createHash('sha256');
  hash.update(JSON.stringify(rows));
  return hash.digest('hex');
}

async function takeDump(client) {
  const dump = { tables: {}, checksums: {}, counts: {} };
  for (const table of TABLES) {
    const order = table === 'audits' ? 'created_at, id' : 'id';
    const { rows } = await client.query(`SELECT * FROM ${table} ORDER BY ${order}`);
    dump.tables[table] = rows;
    dump.counts[table] = rows.length;
    dump.checksums[table] = checksum(rows);
  }
  return dump;
}

async function prepare(client) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const migrationsDir = path.resolve('db/migrations');
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING', [file]);
  }
  await client.query(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
}

async function load(client, sourceDump) {
  for (const table of TABLES) {
    const rows = sourceDump.tables[table];
    if (rows.length === 0) continue;
    const columns = Object.keys(rows[0]);
    for (const row of rows) {
      const placeholders = columns.map((column, index) => {
        const value = row[column];
        if (value !== null && JSON_COLUMNS.has(column) && typeof value === 'object') {
          return `$${index + 1}::jsonb`;
        }
        return `$${index + 1}`;
      });
      const values = columns.map((column) => {
        const value = row[column];
        if (value !== null && JSON_COLUMNS.has(column) && typeof value === 'object') {
          return JSON.stringify(value);
        }
        return value;
      });
      await client.query(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
        values
      );
    }
    if (table !== 'audits') {
      await client.query(
        `SELECT setval(pg_get_serial_sequence('${table}', 'id'),
           COALESCE((SELECT max(id) FROM ${table}), 1))`
      );
    }
  }
}

async function main() {
  const sourceClient = new pg.Client({ connectionString: source, ssl: sslFor(source) });
  const targetClient = new pg.Client({ connectionString: target, ssl: sslFor(target) });
  await sourceClient.connect();
  await targetClient.connect();

  console.log('1. dumping the source');
  const sourceDump = await takeDump(sourceClient);
  console.log(`   ${TABLES.map((table) => `${table}=${sourceDump.counts[table]}`).join(' ')}`);

  console.log('2. preparing the target (migrations + truncate)');
  await prepare(targetClient);

  console.log('3. loading the dump');
  const started = Date.now();
  await load(targetClient, sourceDump);
  const restoreMs = Date.now() - started;

  console.log('4. verifying');
  const restored = await takeDump(targetClient);
  let ok = true;
  for (const table of TABLES) {
    const countOk = restored.counts[table] === sourceDump.counts[table];
    const checksumOk = restored.checksums[table] === sourceDump.checksums[table];
    if (!countOk || !checksumOk) ok = false;
    console.log(
      `   ${table}: source=${sourceDump.counts[table]} restored=${restored.counts[table]} ` +
        `checksum=${checksumOk ? 'match' : 'MISMATCH'}`
    );
  }

  await sourceClient.end();
  await targetClient.end();

  console.log(`restore took ${restoreMs} ms; ${ok ? 'PASS' : 'FAIL'}`);
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
