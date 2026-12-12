import type { ContentType, ReadingSession } from '../types';

/**
 * Rules for the unified reading session (Stage 3 §5). Kept pure so they can be
 * tested without a database: the store decides when to call them.
 */

export type SessionDraft = {
  contentType: ContentType;
  contentRef: string;
  startRef: string;
  endRef: string;
  targetValue: number;
  achievedValue: number;
  startedAt: string;
};

/** A session left open for longer than this is not resumed: it is closed instead. */
export const SESSION_MAX_GAP_MINUTES = 6 * 60;

export function minutesBetween(fromIso: string, toIso: string): number {
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.max(0, Math.round((to - from) / 60000));
}

/**
 * True when an unfinished session should be continued rather than a new one
 * created. Same content type, same reference, and recent enough to still be the
 * user's current reading.
 */
export function canResume(open: ReadingSession | null, contentType: ContentType, contentRef: string, nowIso: string): boolean {
  if (!open) return false;
  if (open.status === 'completed') return false;
  if (open.contentType !== contentType || open.contentRef !== contentRef) return false;
  return minutesBetween(open.startedAt, nowIso) <= SESSION_MAX_GAP_MINUTES;
}

/** Resume keeps the earlier progress and moves the end position forward. */
export function resumeSession(open: ReadingSession, draft: SessionDraft): ReadingSession {
  return {
    ...open,
    endRef: draft.endRef,
    targetValue: Math.max(open.targetValue, draft.targetValue),
    achievedValue: Math.max(open.achievedValue, draft.achievedValue),
    status: 'open',
  };
}

export function completeSession(session: ReadingSession, nowIso: string): ReadingSession {
  return {
    ...session,
    status: 'completed',
    completedAt: nowIso,
    durationSeconds: session.durationSeconds + minutesBetween(session.startedAt, nowIso) * 60,
  };
}

/** Pages read for a Quran session, from a start/end page reference. */
export function pageSpan(startPage: number, endPage: number): number {
  if (!Number.isFinite(startPage) || !Number.isFinite(endPage)) return 0;
  const from = Math.min(startPage, endPage);
  const to = Math.max(startPage, endPage);
  return to > from ? to - from + 1 : 1;
}
