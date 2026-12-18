import { existsSync } from 'node:fs';

// Test-only env. Integration tests need a real, disposable Postgres (tables are truncated).
if (existsSync('.env.test')) process.loadEnvFile('.env.test');
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ??= 'test-only-secret-at-least-32-characters!!';
process.env.CORS_ORIGINS ??= 'http://localhost:5173';
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://unset@localhost:1/none';
  process.env.SKIP_DB_TESTS = '1';
}
