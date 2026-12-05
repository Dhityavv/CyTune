import { connection, NextResponse } from 'next/server';
import {
  searchAlbums,
  searchMusic,
  searchPlaylists,
  searchVideos,
} from '@/lib/youtube';
import { getHighResCover } from '@/types/music';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const TTL = 10 * 60 * 1000;
const HEADERS = { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=600' };

type HomePayload = {
  trending: any[];
  trendingGlobal: any[];
  trendingIndonesia: any[];
  hits2026: any[];
  newReleases: any[];
  forgottenFavorites: any[];
  mixes: any[];
  compilations: any[];
  albumsForYou: any[];
  communityPlaylists: any[];
  musicVideos: any[];
};

let cached: { data: HomePayload; at: number } | null = null;
let pending: Promise<HomePayload> | null = null;

function cleanTracks(tracks: any[]) {
  const junk = /1 hour|10 hours|compilation|full album|best of 80s|best of 90s|mix 202|nonstop|dj remix|ringtone|sound effect|audio library|mashup|karaoke|sped up|slowed|8d audio|nightcore|lyrics?\s*video|reaction|tutorial|podcast|asmr|cover by|kids|lullaby/i;
  const filtered = tracks.filter((t) => {
    if (!t?.id || !t?.title) return false;
    if (t.duration > 0 && (t.duration < 75 || t.duration > 540)) return false;
    if (junk.test(`${t.title || ''} ${t.artist || ''}`)) return false;
    if (t.artist === 'Unknown Artist' && !String(t.title).includes(' - ')) return false;
    return true;
  });
  const seen = new Set<string>();
  const out: any[] = [];
  for (const t of (filtered.length >= 4 ? filtered : tracks.filter((x) => x?.id))) {
    const key = `${t.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...t, thumbnail: t.thumbnail ? getHighResCover(t.thumbnail) : t.thumbnail });
    if (out.length >= 12) break;
  }
  return out;
}

async function buildHomeSafe(): Promise<HomePayload> {
  const [globalRaw, indoRaw, hitsRaw, newRaw, forgottenRaw, mixRaw, albums, communityPlaylists, videos, compPlaylists] = await Promise.all([
    searchMusic('The Weeknd Drake Ariana Grande Taylor Swift Bruno Mars official songs'),
    searchMusic('Tulus Mahalini Hindia Nadin Amizah Bernadya Juicy Luicy official songs'),
    searchMusic('top pop hits 2026 official audio The Weeknd Dua Lipa'),
    searchMusic('new music releases 2026 pop official audio'),
    searchMusic('classic pop hits 2010s favorites official audio'),
    searchMusic('Laufey SZA Olivia Rodrigo Billie Eilish pop mix official audio'),
    searchAlbums('popular albums 2024 2025 pop'),
    searchPlaylists('top pop music playlist 2026'),
    searchVideos('official music video 2025 2026 pop'),
    searchPlaylists('pop hits compilation playlist'),
  ]);

  const trendingGlobal = cleanTracks(globalRaw).slice(0, 10);
  const trendingIndonesia = cleanTracks(indoRaw).slice(0, 10);
  // Interleave 10 global + 10 Indonesia for a balanced auto-rotating hero.
  const trending: any[] = [];
  const max = Math.max(trendingGlobal.length, trendingIndonesia.length);
  for (let i = 0; i < max; i++) {
    if (trendingGlobal[i]) trending.push({ ...trendingGlobal[i], _region: 'global' });
    if (trendingIndonesia[i]) trending.push({ ...trendingIndonesia[i], _region: 'id' });
  }

  return {
    trending: trending.slice(0, 20),
    trendingGlobal,
    trendingIndonesia,
    hits2026: cleanTracks(hitsRaw).slice(0, 12),
    newReleases: cleanTracks(newRaw).slice(0, 12),
    forgottenFavorites: cleanTracks(forgottenRaw).slice(0, 12),
    mixes: cleanTracks(mixRaw).slice(0, 12),
    compilations: (compPlaylists || []).slice(0, 10),
    albumsForYou: (albums || []).slice(0, 10),
    communityPlaylists: (communityPlaylists || []).slice(0, 10),
    musicVideos: (videos || []).slice(0, 10),
  };
}

function refresh(): Promise<HomePayload> {
  if (!pending) {
    pending = buildHomeSafe()
      .then((data) => {
        cached = { data, at: Date.now() };
        return data;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export async function GET(request: Request) {
  const rate = checkRateLimit(`explore:${getClientIp(request)}`, 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  await connection();

  if (cached && Date.now() - cached.at < TTL) {
    return NextResponse.json(cached.data, { headers: HEADERS });
  }
  if (cached) {
    refresh().catch(() => {});
    return NextResponse.json({ ...cached.data, stale: true }, { headers: HEADERS });
  }
  try {
    const data = await refresh();
    return NextResponse.json(data, { headers: HEADERS });
  } catch (error: any) {
    console.error('API Explore Error:', error);
    return NextResponse.json({ error: error.message || 'Failed to fetch home feed' }, { status: 500 });
  }
}
