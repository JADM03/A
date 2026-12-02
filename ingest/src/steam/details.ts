import type { CatalogGame, Trailer } from '../../../shared/catalog.js';
import type { HttpClient } from '../http.js';
import { CONFIG } from '../config.js';

export interface SteamAppData {
  type: string;
  name: string;
  steam_appid: number;
  is_free: boolean;
  header_image: string;
  genres?: { description: string }[];
  categories?: { description: string }[];
  release_date: { coming_soon: boolean; date: string };
  recommendations?: { total: number };
  content_descriptors?: { ids: number[] | null };
  required_age?: number | string;
  movies?: {
    highlight?: boolean;
    thumbnail: string;
    mp4?: Record<string, string>;
    hls_h264?: string;
  }[];
}

export type GameDetails = Omit<CatalogGame, 'groups' | 'quality'>;

interface AppDetailsEntry {
  success: boolean;
  data?: SteamAppData;
}

export function detailsUrl(appid: number): string {
  return `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${CONFIG.baseCc}&l=${CONFIG.lang}`;
}

export async function fetchAppDetails(
  http: HttpClient,
  appid: number,
): Promise<SteamAppData | null> {
  const res = await http.getJson<Record<string, AppDetailsEntry | undefined>>(detailsUrl(appid));
  const entry = res[String(appid)];
  if (!entry || !entry.success || !entry.data) return null;
  return projectAppData(entry.data);
}

// Keeps only the fields the ingest uses, so the details cache stays small.
function projectAppData(raw: SteamAppData): SteamAppData {
  const out: SteamAppData = {
    type: raw.type,
    name: raw.name,
    steam_appid: raw.steam_appid,
    is_free: raw.is_free,
    header_image: raw.header_image,
    genres: raw.genres,
    categories: raw.categories,
    release_date: raw.release_date,
    recommendations: raw.recommendations,
    content_descriptors: raw.content_descriptors,
    required_age: raw.required_age,
  };
  if (raw.movies) {
    out.movies = raw.movies.map((mv) => {
      const m: NonNullable<SteamAppData['movies']>[number] = {
        highlight: mv.highlight,
        thumbnail: mv.thumbnail,
        hls_h264: mv.hls_h264,
      };
      if (mv.mp4) {
        const mp4: Record<string, string> = {};
        if (mv.mp4.max !== undefined) mp4.max = mv.mp4.max;
        if (mv.mp4['480'] !== undefined) mp4['480'] = mv.mp4['480'];
        m.mp4 = mp4;
      }
      return m;
    });
  }
  return out;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function parseSteamDate(raw: string): string | null {
  const text = raw.trim();
  let day: string, mon: string, year: string;
  let m = /^(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(\d{4})$/.exec(text);
  if (m) {
    [, day, mon, year] = m as unknown as [string, string, string, string];
  } else {
    m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
    if (!m) return null;
    [, mon, day, year] = m as unknown as [string, string, string, string];
  }
  const month = MONTHS[mon.slice(0, 3).toLowerCase()];
  if (!month) return null;
  const d = Number(day);
  const y = Number(year);
  const daysInMonth = new Date(Date.UTC(y, month, 0)).getUTCDate();
  if (d < 1 || d > daysInMonth) return null;
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  return `${pad(y, 4)}-${pad(month, 2)}-${pad(d, 2)}`;
}

function pickTrailer(movies: SteamAppData['movies']): Trailer | null {
  if (!movies || movies.length === 0) return null;
  const movie = movies.find((mv) => mv.highlight === true) ?? movies[0]!;
  const mp4 = movie.mp4?.max ?? movie.mp4?.['480'];
  const hls = movie.hls_h264;
  if (!mp4 && !hls) return null;
  const trailer: Trailer = { thumbnail: movie.thumbnail };
  if (mp4) trailer.mp4 = mp4;
  if (hls) trailer.hls = hls;
  return trailer;
}

export function normalizeGame(data: SteamAppData): GameDetails | null {
  if (data.type !== 'game') return null;
  const trailer = pickTrailer(data.movies);
  if (!trailer) return null;
  return {
    appid: data.steam_appid,
    name: data.name,
    headerImage: data.header_image,
    genres: (data.genres ?? []).map((x) => x.description),
    categories: (data.categories ?? []).map((x) => x.description),
    releaseDate: parseSteamDate(data.release_date.date),
    releaseDateRaw: data.release_date.date,
    comingSoon: data.release_date.coming_soon,
    reviewCount: data.recommendations?.total ?? 0,
    isFree: data.is_free,
    trailer,
  };
}
