/**
 * What the listening screen can play.
 *
 * Every entry here was fetched before it was listed: the radio streams answered
 * 200 with audio/mpeg, and each reciter's surah files come from the server the
 * mp3quran API itself gives for that reciter. Nothing is guessed, and a stream
 * that stops answering is a bug to remove, not something to paper over.
 */
export type RadioStation = {
  id: string;
  name: string;
  url: string;
  provider: string;
};

/** Live streams. They need a connection: there is nothing to download. */
export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'quran-radio',
    name: 'إذاعة القرآن الكريم',
    url: 'https://stream.radiojar.com/0tpy1h0kxtzuv',
    provider: 'RadioJar',
  },
  {
    id: 'tarateel',
    name: 'إذاعة الترتيل',
    url: 'https://qurango.net/radio/tarateel',
    provider: 'QuranGo',
  },
  {
    id: 'mix',
    name: 'إذاعة القرآن المتنوعة',
    url: 'https://backup.qurango.net/radio/mix',
    provider: 'QuranGo',
  },
];

export type Reciter = {
  id: string;
  name: string;
  riwayah: string;
  /** The CDN folder the API gives for this reciter; surah files sit inside it. */
  server: string;
  provider: string;
};

export const RECITERS: Reciter[] = [
  {
    id: 'maher',
    name: 'ماهر المعيقلي',
    riwayah: 'حفص عن عاصم',
    server: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r3/',
    provider: 'mp3quran.net',
  },
  {
    id: 'luhaidan',
    name: 'محمد اللحيدان',
    riwayah: 'حفص عن عاصم',
    server: 'https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/',
    provider: 'mp3quran.net',
  },
  {
    id: 'akhdar',
    name: 'إبراهيم الأخضر',
    riwayah: 'حفص عن عاصم',
    server: 'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1/',
    provider: 'mp3quran.net',
  },
];

export const SURAH_COUNT = 114;

/** One surah of one reciter, named by the provider's own numbering. */
export function surahAudioUrl(reciter: Reciter, surah: number): string {
  const file = String(Math.min(SURAH_COUNT, Math.max(1, Math.round(surah)))).padStart(3, '0');
  return `${reciter.server}${file}.mp3`;
}
