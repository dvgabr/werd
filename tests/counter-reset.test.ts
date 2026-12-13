import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from '../src/db/schema';
import { counterResetPlan, resetDisplayedCounters } from '../src/lib/counter-reset';
import type { DhikrSession } from '../src/types';

test('confirmed group reset zeros only selected current-day counters on SQLite', async () => {
  const date = '2026-12-13';
  const prior = '2026-12-12';
  const db = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) for (const sql of migration.statements) db.exec(sql);
  const write = db.prepare(`INSERT INTO dhikr_sessions(id,dhikr_id,date,count,target) VALUES (?,?,?,?,?)
    ON CONFLICT(dhikr_id,date) DO UPDATE SET count=excluded.count,target=excluded.target`);
  const rows = [{ id:'old',dhikrId:'hisn_a',date:prior,count:8,target:10,completedAt:null },
    { id:'a',dhikrId:'hisn_a',date,count:3,target:10,completedAt:null },
    { id:'b',dhikrId:'hisn_b',date,count:4,target:10,completedAt:null },
    { id:'p',dhikrId:'tasbeeh_x',date,count:6,target:33,completedAt:null }];
  for (const r of rows) write.run(r.id,r.dhikrId,r.date,r.count,r.target);
  const read = async (day: string) => db.prepare('SELECT id, dhikr_id AS dhikrId, date, count, target FROM dhikr_sessions WHERE date=?').all(day) as unknown as DhikrSession[];
  const sessions = Object.fromEntries((await read(date)).map((r) => [r.dhikrId,r]));
  const plan = counterResetPlan(date,['hisn_a','hisn_a','hisn_b'],sessions);
  const zero = async (r: DhikrSession) => { write.run(r.id,r.dhikrId,r.date,0,r.target); };
  assert.equal(await resetDisplayedCounters(date,plan,() => prior,zero,read),false,'day changed before confirmation');
  assert.equal(await resetDisplayedCounters(date,plan,() => date,async () => {},read),false,'a no-op must not report success');
  assert.equal(await resetDisplayedCounters(date,plan,() => date,zero,read),true);
  assert.deepEqual((await read(date)).map((r) => r.count).sort(),[0,0,6]);
  assert.equal((await read(prior))[0].count,8);
  db.close();
});
