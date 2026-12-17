import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveWorksPhase } from '../src/lib/works-download-state';

const TOTAL = 114;

test('nothing tried yet reads as idle, so nothing is said on a finished device', () => {
  assert.equal(
    resolveWorksPhase({ running: false, cached: 0, total: TOTAL, failed: 0 }),
    'idle',
  );
});

test('a run in flight reads as downloading even after a failure', () => {
  assert.equal(
    resolveWorksPhase({ running: true, cached: 0, total: TOTAL, failed: 0 }),
    'downloading',
  );
  assert.equal(
    resolveWorksPhase({ running: true, cached: 12, total: TOTAL, failed: 3 }),
    'downloading',
  );
});

test('every surah cached reads as done and the bar disappears', () => {
  assert.equal(
    resolveWorksPhase({
      running: false,
      cached: TOTAL,
      total: TOTAL,
      failed: 0,
    }),
    'done',
  );
  assert.equal(
    resolveWorksPhase({
      running: false,
      cached: TOTAL,
      total: TOTAL,
      failed: 4,
    }),
    'done',
  );
});

test('nothing cached and a failure reads as needing a connection', () => {
  assert.equal(
    resolveWorksPhase({ running: false, cached: 0, total: TOTAL, failed: 1 }),
    'needs-connection',
  );
  assert.equal(
    resolveWorksPhase({ running: false, cached: 0, total: TOTAL, failed: 114 }),
    'needs-connection',
  );
});

test('some cached and a failure reads as interrupted, so the retry resumes', () => {
  assert.equal(
    resolveWorksPhase({ running: false, cached: 12, total: TOTAL, failed: 1 }),
    'interrupted',
  );
});

test('a stopped run with no failure still reads as interrupted, not done', () => {
  assert.equal(
    resolveWorksPhase({ running: false, cached: 12, total: TOTAL, failed: 0 }),
    'interrupted',
  );
});
