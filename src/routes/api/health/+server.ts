import { json } from '@sveltejs/kit';
import { db } from '#lib/server/db.ts';

export const prerender = false;

export function GET() {
  const { n } = db().prepare('SELECT count(*) AS n FROM migration').get() as { n: number };
  return json({ ok: true, migrationen: n }, { headers: { 'cache-control': 'no-store' } });
}
