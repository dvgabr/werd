import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Every path the app navigates to must point at a screen file that exists.
 * This is the guard against a dead link that silently does nothing on press.
 */

const ROOT = join(import.meta.dirname, '..');
const APP = join(ROOT, 'app');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.expo') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/** Route patterns expo-router derives from the file tree, e.g. /analytics/prayer/:key */
function routePatterns(): string[] {
  const files = walk(APP).filter((f) => /\.tsx$/.test(f) && !f.includes('+') && !/\/_layout\.tsx$/.test(f));
  return files.map((file) => {
    let route = '/' + relative(APP, file).replace(/\.tsx$/, '').split('\\').join('/');
    route = route.replace(/\/index$/, '');
    route = route.replace(/\/\([^)]+\)/g, ''); // route groups are not part of the URL
    if (route === '') route = '/';
    return route
      .split('/')
      .map((segment) => (/^\[.+\]$/.test(segment) ? ':param' : segment))
      .join('/');
  });
}

function stripComments(source: string): string {
  return source
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n');
}

function matches(path: string, patterns: string[]): boolean {
  // Route groups like /(tabs) are not part of the URL, so they are dropped on
  // both sides before comparing.
  const clean = (path.split('?')[0].replace(/\([^)]+\)/g, '').replace(/\/+/g, '/').replace(/\/$/, '')) || '/';
  const parts = clean.split('/');
  return patterns.some((pattern) => {
    const pp = pattern.split('/');
    if (pp.length !== parts.length) return false;
    return pp.every((segment, i) => segment === ':param' || segment === parts[i]);
  });
}

/** All navigation targets written in the source, as literal path prefixes. */
function navTargets(): { file: string; path: string }[] {
  const files = [...walk(APP), ...walk(join(ROOT, 'src'))].filter((f) => /\.tsx?$/.test(f));
  const out: { file: string; path: string }[] = [];
  const patterns = [
    /router\.(?:push|replace|navigate)\(\s*[`'"]([^`'"]+)[`'"]/g,
    /href=\{?\s*[`'"]([^`'"]+)[`'"]/g,
    /<Link\s+href=[`'"]([^`'"]+)[`'"]/g,
  ];
  for (const file of files) {
    const source = stripComments(readFileSync(file, 'utf8'));
    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) {
        // A template literal with ${...} becomes a param segment.
        const path = match[1].replace(/\$\{[^}]+\}/g, ':param');
        if (!path.startsWith('/')) continue;
        out.push({ file: relative(ROOT, file), path });
      }
    }
  }
  return out;
}

test('R1: every navigation path in the app points at an existing screen', () => {
  const patterns = routePatterns();
  const targets = navTargets();
  assert.ok(patterns.length > 20, 'the route table was actually read');
  assert.ok(targets.length > 20, 'navigation calls were actually found');
  const dead = targets.filter((t) => !matches(t.path, patterns));
  assert.deepEqual(
    dead.map((d) => `${d.path} (${d.file})`),
    [],
    'these navigation targets have no screen file',
  );
});

test('R2: navigation goes through the router only, never through component state or emitter props', () => {
  const files = [...walk(APP), ...walk(join(ROOT, 'src'))].filter((f) => /\.tsx?$/.test(f));
  const offenders: string[] = [];
  for (const file of files) {
    const source = stripComments(readFileSync(file, 'utf8'));
    if (/navigation\.emit/.test(source)) offenders.push(`navigation.emit in ${relative(ROOT, file)}`);
    if (/emitter\?\.emit|emitter\.emit/.test(source) && !file.includes('(tabs)/_layout')) {
      offenders.push(`tab emitter outside the tab layout in ${relative(ROOT, file)}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('R3: the tab layout uses expo-router navigation and never assumes a navigation prop', () => {
  const source = readFileSync(join(APP, '(tabs)', '_layout.tsx'), 'utf8');
  assert.ok(/navigateToTab|router\.(push|replace)|useRouter/.test(source), 'the tab layout navigates through expo-router');
  assert.ok(!/props\.navigation|navigation\.navigate\(/.test(source), 'no navigation prop is assumed');
});
