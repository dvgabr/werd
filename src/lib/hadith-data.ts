import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIBRARY_ITEMS } from '../data/library';
import { parseHadithEdition, type HadithEdition } from './hadith-parse';

export { parseHadithEdition };
export type { HadithEdition };

/**
 * Downloads of the hadith collections the library offers.
 *
 * One collection is one JSON file, kept in the document directory so it reads
 * offline afterwards. Web has no document directory, so there the payload lives
 * in memory for the session only; the screen says so rather than pretending it
 * survives a reload. A file that does not parse, or whose shape is wrong, is
 * thrown away instead of being served to the reader.
 */
export type HadithDownloadState = {
  edition: string;
  received: number;
  total: number;
  running: boolean;
  error: string | null;
};

const memory = new Map<string, HadithEdition>();
/** Bytes held in memory on web, where there is no file to measure. */
const memoryBytes = new Map<string, number>();
let state: HadithDownloadState | null = null;
let active: { edition: string; cancelled: boolean; controller: AbortController | null } | null = null;
const listeners = new Set<() => void>();

function publish(next: HadithDownloadState | null): void {
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeHadithDownload(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHadithDownloadState(): HadithDownloadState | null {
  return state;
}

/** Web keeps downloads in memory for the session; native keeps them on disk. */
export function hadithStorageIsPersistent(): boolean {
  return Platform.OS !== 'web' && Boolean(FileSystem.documentDirectory);
}

function editionDirectory(): string | null {
  if (!hadithStorageIsPersistent()) return null;
  return `${FileSystem.documentDirectory}hadith`;
}

/**
 * A stored book carries the shape it was written with. Books saved before the
 * chapters work hold hadiths with no chapter information, so they would open as
 * one lump forever. The version in the file name makes an old copy invisible:
 * the book reads as not installed and the next download writes the current
 * shape. Nothing is guessed from an old file.
 */
const EDITION_SCHEMA = 'v2';

function editionFile(edition: string): string | null {
  const dir = editionDirectory();
  return dir ? `${dir}/${edition}.${EDITION_SCHEMA}.json` : null;
}

/** The name a pre-chapters build used, kept so removal can clean it up. */
function legacyEditionFile(edition: string): string | null {
  const dir = editionDirectory();
  return dir ? `${dir}/${edition}.json` : null;
}

function itemFor(edition: string) {
  return LIBRARY_ITEMS.find((item) => item.install.type === 'hadith' && item.install.edition === edition);
}

async function readInstalled(edition: string): Promise<HadithEdition | null> {
  const cached = memory.get(edition);
  if (cached) return cached;
  const file = editionFile(edition);
  if (!file) {
    // No document directory: another screen may have installed it, so the shared
    // copy is read instead of reporting the book as missing.
    try {
      const shared = await AsyncStorage.getItem(payloadKey(edition));
      if (!shared) return null;
      const parsed = parseHadithEdition(edition, JSON.parse(shared));
      memory.set(edition, parsed);
      return parsed;
    } catch {
      return null;
    }
  }
  try {
    const info = await FileSystem.getInfoAsync(file);
    if (!info.exists) return null;
    const parsed = parseHadithEdition(edition, JSON.parse(await FileSystem.readAsStringAsync(file)));
    memory.set(edition, parsed);
    return parsed;
  } catch {
    // A corrupt file is removed so the next open can download a clean copy.
    await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => undefined);
    return null;
  }
}

/** How many bytes the installed copy takes, from the file itself. */
export async function installedHadithBytes(edition: string): Promise<number> {
  const file = editionFile(edition);
  if (!file) return memoryBytes.get(edition) ?? 0;
  try {
    const info = await FileSystem.getInfoAsync(file);
    return info.exists && typeof info.size === 'number' ? info.size : 0;
  } catch {
    return 0;
  }
}

/**
 * Where the installed books are recorded when there is no document directory.
 *
 * On web each route carries its own copy of this module, so the in-memory map
 * only knows what that screen installed. AsyncStorage is the one store every
 * copy shares, so the list and the book itself are also written there and read
 * back by any screen. On a phone the files are the record and this is skipped.
 */
const INSTALLED_KEY = 'hadith.installed.v2';
const payloadKey = (edition: string) => `hadith.payload.v2.${edition}`;

async function rememberInstalled(edition: string, payload: string): Promise<void> {
  if (hadithStorageIsPersistent()) return;
  try {
    const stored = await AsyncStorage.getItem(INSTALLED_KEY);
    const list: string[] = stored ? JSON.parse(stored) : [];
    if (!list.includes(edition)) list.push(edition);
    await AsyncStorage.setItem(INSTALLED_KEY, JSON.stringify(list));
    await AsyncStorage.setItem(payloadKey(edition), payload);
  } catch {
    // Storage can refuse (quota, private mode). The session copy still works.
  }
}

async function sharedInstalled(): Promise<string[]> {
  if (hadithStorageIsPersistent()) return [];
  try {
    const stored = await AsyncStorage.getItem(INSTALLED_KEY);
    const list = stored ? (JSON.parse(stored) as unknown) : [];
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export async function installedHadithEditions(): Promise<string[]> {
  const found = new Set<string>(memory.keys());
  for (const id of await sharedInstalled()) found.add(id);
  const dir = editionDirectory();
  if (dir) {
    try {
      for (const file of await FileSystem.readDirectoryAsync(dir)) {
        const match = /^(.+)\.v2\.json$/.exec(file);
        if (match) found.add(match[1]);
      }
    } catch {
      // No directory yet means nothing is installed.
    }
  }
  return [...found];
}

export async function loadHadithEdition(edition: string): Promise<HadithEdition | null> {
  return readInstalled(edition);
}

/**
 * Read the body while reporting how much has arrived. A stream gives real
 * progress; where the platform has none the row stays at zero until the file
 * lands rather than showing an invented percentage.
 */
async function readWithProgress(
  response: Response,
  token: { edition: string; cancelled: boolean },
  total: number,
): Promise<{ text: string; bytes: number }> {
  const stream = (response.body as ReadableStream<Uint8Array> | null) ?? null;
  if (!stream || typeof stream.getReader !== 'function') {
    const whole = await response.text();
    return { text: whole, bytes: new TextEncoder().encode(whole).length };
  }
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  let lastPublish = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (token.cancelled) {
      await reader.cancel().catch(() => undefined);
      return { text: '', bytes: received };
    }
    received += value.byteLength;
    text += decoder.decode(value, { stream: true });
    const now = Date.now();
    if (now - lastPublish > 150) {
      lastPublish = now;
      publish({ edition: token.edition, received, total: total || received, running: true, error: null });
    }
  }
  text += decoder.decode();
  return { text, bytes: received };
}

export async function installHadithEdition(edition: string): Promise<void> {
  const item = itemFor(edition);
  if (!item || item.install.type !== 'hadith') throw new Error('unknown edition');
  if (active) active.cancelled = true;
  const token = { edition, cancelled: false, controller: new AbortController() };
  active = token;
  const total = item.bytes ?? 0;
  publish({ edition, received: 0, total, running: true, error: null });
  try {
    const response = await fetch(item.install.url, { signal: token.controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await readWithProgress(response, token, total);
    if (token.cancelled) return;
    const payload = body.text;
    const parsed = parseHadithEdition(edition, JSON.parse(payload));
    memory.set(edition, parsed);
    memoryBytes.set(edition, body.bytes);
    const file = editionFile(edition);
    if (file) {
      await FileSystem.makeDirectoryAsync(editionDirectory() as string, { intermediates: true });
      await FileSystem.writeAsStringAsync(file, payload, { encoding: FileSystem.EncodingType.UTF8 });
    }
    await rememberInstalled(edition, payload);
    if (active === token) {
      active = null;
      publish({ edition, received: body.bytes, total: total || body.bytes, running: false, error: null });
    }
  } catch (error) {
    if (active === token) {
      active = null;
      publish({
        edition,
        received: 0,
        total,
        running: false,
        error: error instanceof Error ? error.message : 'download failed',
      });
    }
    throw error;
  }
}

export function cancelHadithDownload(): void {
  if (!active) return;
  active.cancelled = true;
  active.controller?.abort();
  active = null;
  if (state?.running) publish({ ...state, running: false, error: null });
}

export async function removeHadithEdition(edition: string): Promise<void> {
  memory.delete(edition);
  memoryBytes.delete(edition);
  const file = editionFile(edition);
  if (file) await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => undefined);
  const legacy = legacyEditionFile(edition);
  if (legacy) await FileSystem.deleteAsync(legacy, { idempotent: true }).catch(() => undefined);
}
