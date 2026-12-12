/**
 * Content providers (Stage 3 §9). Content is bundled JSON, but every screen reads
 * it through one of these so a source can be swapped, versioned, or reported as
 * unavailable without touching the UI.
 */

export type ContentSource = {
  id: string;
  nameAr: string;
  nameEn: string;
  /** Source and version, shown in the UI and stored with saved records. */
  attribution: string;
  version: string;
};

export type ContentAvailability = { available: true } | { available: false; reasonAr: string; reasonEn: string };

export type Provider<T> = {
  source: ContentSource;
  availability: ContentAvailability;
  all(): T[];
};

export const AVAILABLE: ContentAvailability = { available: true };

export function unavailable(reasonAr: string, reasonEn: string): ContentAvailability {
  return { available: false, reasonAr, reasonEn };
}
