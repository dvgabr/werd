/**
 * The shape a downloaded hadith collection must have before the reader may use
 * it. Kept free of React Native so it can be tested directly, and so a broken
 * payload is rejected rather than half-read.
 */
export type HadithEdition = {
  id: string;
  name: string;
  sections: Record<string, string>;
  hadiths: { number: number; text: string; section: string; chapterId?: string }[];
};

/**
 * Turn the provider's payload into the shape the reader uses, or reject it.
 * Nothing is invented: a payload without usable hadiths is an error.
 */
export function parseHadithEdition(edition: string, raw: unknown): HadithEdition {
  // AhmedBaset/hadith-json: {metadata, chapters, hadiths:[{arabic, chapterId}]}.
  const repo = raw as {
    metadata?: { arabic?: { title?: string }; english?: { title?: string } };
    chapters?: { id?: number; arabic?: string }[];
    hadiths?: { arabic?: string; idInBook?: number; chapterId?: number }[];
  };
  if (Array.isArray(repo?.hadiths) && repo.hadiths.some((row) => typeof row?.arabic === 'string')) {
    const chapterNames: Record<string, string> = {};
    for (const chapter of repo.chapters ?? []) {
      if (chapter?.id != null && typeof chapter.arabic === 'string') chapterNames[String(chapter.id)] = chapter.arabic;
    }
    const rows: HadithEdition['hadiths'] = [];
    for (const row of repo.hadiths) {
      const text = typeof row?.arabic === 'string' ? row.arabic.trim() : '';
      if (!text) continue;
      const chapterId = row.chapterId == null ? '' : String(row.chapterId);
      rows.push({
        number: Number(row.idInBook) || rows.length + 1,
        text,
        section: chapterNames[chapterId] ?? '',
        chapterId,
      });
    }
    if (rows.length === 0) throw new Error('no hadiths in the downloaded file');
    const name = repo.metadata?.arabic?.title ?? repo.metadata?.english?.title ?? edition;
    return { id: edition, name, sections: chapterNames, hadiths: rows };
  }
  const data = raw as {
    metadata?: { name?: string; sections?: Record<string, string> };
    hadiths?: { hadithnumber?: number | string; text?: string; reference?: { book?: number } }[];
  };
  const sections = data?.metadata?.sections ?? {};
  const list = Array.isArray(data?.hadiths) ? data.hadiths : [];
  const hadiths: HadithEdition['hadiths'] = [];
  for (const entry of list) {
    const text = typeof entry?.text === 'string' ? entry.text.trim() : '';
    if (!text) continue;
    const number = Number(entry?.hadithnumber);
    const book = Number(entry?.reference?.book);
    hadiths.push({
      number: Number.isFinite(number) ? number : hadiths.length + 1,
      text,
      section: Number.isFinite(book) ? String(sections[String(book)] ?? '') : '',
      chapterId: Number.isFinite(book) ? String(book) : '',
    });
  }
  if (hadiths.length === 0) throw new Error('no hadiths in the downloaded file');
  return {
    id: edition,
    name: typeof data?.metadata?.name === 'string' ? data.metadata.name : edition,
    sections,
    hadiths,
  };
}

