import {
  HISN_PRAYER_COUNTS,
  HISN_PRAYER_SCOPE,
  HISN_SPLITS,
  type HisnSplit,
} from '../data/adhkar-cards';
import type { HisnChapter, HisnEntry } from '../data/hisn';
import type { PrayerKey } from '../types';

/** One card in the reader: a whole invocation, or one part of a split one. */
export type AdhkarCard = {
  /** Session key; stable per chapter, invocation, part and (when chosen) prayer. */
  key: string;
  text: string;
  count: number;
  reference: string;
  /** 0-based index of the source invocation this card comes from. */
  entry: number;
  /** 0 for the whole invocation, 1.. for the later parts of a split one. */
  part: number;
  /** Plain name of the dhikr, for a card that is one part of a split invocation. */
  title?: string;
  /**
   * How the card reads on screen when the split leaves the book's connective
   * waw or its parenthetical repeat note on the part. `text` still holds the
   * book's exact wording; only the display is trimmed.
   */
  displayText?: string;
};

/**
 * The line a split tasbih card shows: the part's own words without the waw the
 * book uses to join it to the part before, and without the parenthetical repeat
 * note the card's counter already carries. Nothing is reworded, and the stored
 * text keeps the book's exact wording.
 */
export function tasbihCardText(text: string): string {
  return text
    .replace(/^و[\u064B-\u0652]?(?=[اأإآٱ])/, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
}

type SessionCounts = Record<string, { count: number } | undefined>;

/**
 * Slice one invocation at the book's own separators. The text of every part is
 * an exact slice of the source string, so rejoining the parts with the same
 * separators gives back the original invocation.
 */
export function splitHisnEntry(
  entry: HisnEntry,
  split: HisnSplit,
): { text: string; count: number }[] {
  const parts: string[] = [];
  let rest = entry.text;
  for (const boundary of split.boundaries) {
    const at = rest.indexOf(boundary);
    // A missing separator means the bundled text changed: keep it whole rather
    // than invent a split.
    if (at < 0) return [{ text: entry.text, count: entry.count }];
    parts.push(rest.slice(0, at));
    rest = rest.slice(at + boundary.length);
  }
  parts.push(rest);
  if (parts.some((part) => part.trim().length === 0)) return [{ text: entry.text, count: entry.count }];
  return parts.map((text, index) => ({ text, count: split.counts[index] ?? entry.count }));
}

/** The session key for one card. A chosen prayer keeps its own counters. */
export function adhkarCardKey(
  chapter: HisnChapter,
  entry: number,
  part: number,
  prayer?: PrayerKey,
): string {
  const base = part === 0 ? `hisn_${chapter.number}_${entry}` : `hisn_${chapter.number}_${entry}_${part}`;
  return prayer ? `${base}@${prayer}` : base;
}

/**
 * The cards a chapter shows. With a prayer selected, invocations the book ties
 * to other prayers are left out and counts that depend on the prayer are
 * applied; without one (the "all adhkar" browse list) the chapter is shown
 * whole, in the book's own order and counts.
 */
export function adhkarCards(chapter: HisnChapter, prayer?: PrayerKey | null): AdhkarCard[] {
  const splits = HISN_SPLITS[chapter.id] ?? [];
  const scope = HISN_PRAYER_SCOPE[chapter.id] ?? [];
  const prayerCounts = HISN_PRAYER_COUNTS[chapter.id] ?? [];
  const cards: AdhkarCard[] = [];
  chapter.entries.forEach((entry, index) => {
    const allowed = scope.find((row) => row.entry === index);
    if (prayer && allowed && !allowed.prayers.includes(prayer)) return;
    const split = splits.find((row) => row.entry === index);
    const parts = split ? splitHisnEntry(entry, split) : [{ text: entry.text, count: entry.count }];
    const override = prayerCounts.find((row) => row.entry === index);
    parts.forEach((part, partIndex) => {
      const count = (prayer && override?.counts[prayer]) ?? part.count;
      const title = split?.titles?.[partIndex];
      cards.push({
        key: adhkarCardKey(chapter, index, partIndex, prayer ?? undefined),
        text: part.text,
        count,
        reference: entry.reference,
        entry: index,
        part: partIndex,
        ...(title ? { title, displayText: tasbihCardText(part.text) } : {}),
      });
    });
  });
  return cards;
}

export type AdhkarProgress = { done: number; total: number; percent: number };

/** How many cards of this list are complete, by the same rule the reader uses. */
export function adhkarCardsProgress(cards: AdhkarCard[], sessions: SessionCounts): AdhkarProgress {
  const done = cards.filter((card) => (sessions[card.key]?.count ?? 0) >= card.count).length;
  const total = cards.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * Session counts keyed by card, with the prayer suffix dropped.
 *
 * The reader writes one key per prayer for the post-prayer adhkar
 * (`hisn_25_0_1@fajr`), while a group row asks "did he say this dhikr at all
 * today". Without this, that row could only ever read zero, because it looks up
 * the key without a prayer. Keeping the highest count per card answers the
 * question the row is actually asking.
 */
export function adhkarSessionsByCard(sessions: SessionCounts): SessionCounts {
  const out: Record<string, { count: number }> = {};
  for (const [key, value] of Object.entries(sessions)) {
    if (!value) continue;
    const base = key.split('@')[0];
    if ((out[base]?.count ?? 0) < value.count) out[base] = { count: value.count };
  }
  return out;
}

/** Progress across the cards of several chapters, for the group rows. */
export function adhkarChaptersProgress(
  chapters: HisnChapter[],
  sessions: SessionCounts,
  prayer?: PrayerKey,
): AdhkarProgress {
  let done = 0;
  let total = 0;
  for (const chapter of chapters) {
    const progress = adhkarCardsProgress(adhkarCards(chapter, prayer), sessions);
    done += progress.done;
    total += progress.total;
  }
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
