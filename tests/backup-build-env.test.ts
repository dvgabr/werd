import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { transformSync } from '@babel/core';
import { resolveCloudConfig as resolve } from '../src/cloud/config';

const url = 'https://fixture.supabase.co';
const anonKey = 'fixture-key-not-a-credential';
const loadBabelHelper = createRequire(process.cwd() + '/package.json');

test('both backup paths use cloud config resolved from Expo build-time values', () => {
  const former = { ...process.env };
  try {
    process.env.EXPO_PUBLIC_SUPABASE_URL = url;
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = anonKey;
    const compile = (source: string) => transformSync(source, {
      filename: 'src/cloud/index.ts', configFile: false, babelrc: false,
      presets: ['babel-preset-expo'],
      caller: { name: 'metro', bundler: 'metro', platform: 'web', isDev: false },
    })?.code;
    const common = { exports: {}, require: (name: string) => name === './config' ? { resolveCloudConfig: resolve } : name.startsWith('@babel/runtime/') ? loadBabelHelper(name) : {}, process: { env: {} } };
    runInNewContext(compile(readFileSync('src/cloud/index.ts', 'utf8'))!, common);
    const reader = common.exports as { resolveCloudConfig: () => object | null };
    assert.equal(JSON.stringify(reader.resolveCloudConfig()), JSON.stringify({ url, anonKey }));
    for (const source of ['src/lib/auto-backup.ts', 'app/settings/backup.tsx']) {
      const code = readFileSync(source, 'utf8');
      assert.match(code, /import \{[^}]*\bresolveCloudConfig\b[^}]*\} from ['"][^'"]+\/cloud['"]/);
      assert.match(code, /const config = resolveCloudConfig\(\)/);
    }
    // Node's live environment would hide the former bug. A client only sees
    // inlined literals, so passing the entire env object finds no credentials.
    assert.equal(runInNewContext(compile('result = resolve(process.env);')!, { ...common, resolve, result: null }), null);
  } finally {
    for (const key of ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY']) {
      if (former[key] === undefined) delete process.env[key];
      else process.env[key] = former[key];
    }
  }
});
