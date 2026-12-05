// Brings the D1 schema up to date on its own, so a plain `npx wrangler deploy` is all a deploy needs.
// One instance (a Durable Object) does it, so two Workers starting at once never race. It uses wrangler's own
// d1_migrations table, so `wrangler d1 migrations apply` and this stay in step.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';
import { Mutex } from './mutex';
import M0001 from '../../migrations/0001_init.sql';
import M0002 from '../../migrations/0002_guests.sql';

/** Add new migration files here, in order (and keep them in migrations/ for wrangler). */
const MIGRATIONS: [string, string][] = [['0001_init.sql', M0001], ['0002_guests.sql', M0002]];

/** Splits a SQL file into statements on `;`, skipping `--` comments; quoted text is left alone. */
export function statements(sql: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!;
    if (q) { cur += ch; if (ch === "'") { if (sql[i + 1] === "'") { cur += "'"; i++; } else q = false; } continue; }
    if (ch === "'") { q = true; cur += ch; continue; }
    if (ch === '-' && sql[i + 1] === '-') { while (i < sql.length && sql[i] !== '\n') i++; cur += '\n'; continue; }
    if (ch === ';') { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(x => x.trim()).filter(x => x && !/^PRAGMA /i.test(x));
}

export class Schema extends DurableObject<Env> {
  private lock = new Mutex();
  private done = false;

  async ensure(): Promise<{ applied: string[] }> {
    return this.lock.run(async () => {
      if (this.done) return { applied: [] };
      const db = this.env.DB;
      await db.prepare(`CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)`).run();
      const have = new Set((await db.prepare('SELECT name FROM d1_migrations').all<{ name: string }>()).results.map(r => r.name));
      const applied: string[] = [];
      for (const [name, sql] of MIGRATIONS) {
        if (have.has(name)) continue;
        // one batch = one transaction: a migration lands whole or not at all
        await db.batch([...statements(sql).map(s => db.prepare(s)), db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(name)]);
        applied.push(name);
      }
      this.done = true;
      return { applied };
    });
  }
}
