import { Innertube, UniversalCache } from 'youtubei.js';
import { Ytdl, Client } from '@distube/ytdl-core';
import { Track, getHighResCover } from '@/types/music';

let innertubeInstance: Innertube | null = null;
let ytdlInstance: Ytdl | null = null;

export async function getInnertube(): Promise<Innertube> {
  if (!innertubeInstance) {
    innertubeInstance = await Innertube.create({
      cache: new UniversalCache(false),
      generate_session_locally: true,
    });
  }
  return innertubeInstance;
}

export function getYtdl(): Ytdl {
  if (!ytdlInstance) {
    const cookie = process.env.YOUTUBE_COOKIE?.trim();
    ytdlInstance = new Ytdl({
      cookie: cookie || undefined,
      clients: [
        Client.Tv,
        Client.WebEmbedded,
        Client.VisionOS,
        Client.Mweb,
        Client.WebCreator,
        Client.WebMusic,
      ],
    });
  }
  return ytdlInstance;
}

export interface SearchArtistResult {
  id: string;
  name: string;
  subtitle?: string;
  subscribers?: string;
  thumbnail?: string;
}

export async function searchArtist(query: string): Promise<SearchArtistResult | null> {
  try {
    const yt = await getInnertube();
    const res = await yt.music.search(query, { type: 'artist' });
    const shelf = res.contents?.[0];
    const contents = (shelf as any)?.contents || [];
    if (!contents.length) return null;

    const first = contents[0];
    if (!first || !first.id) return null;

    const thumbs = first.thumbnail?.contents || first.thumbnails || [];
    let rawThumb = '';
    if (Array.isArray(thumbs) && thumbs.length > 0) {
      rawThumb = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url;
    } else if (typeof thumbs === 'string') {
      rawThumb = thumbs;
    }

    const thumbnail = rawThumb
      ? rawThumb.replace(/=w\d+-h\d+.*$/, '=w540-h540-p-l90-rj').replace(/=s\d+.*$/, '=s540')
      : '';

    const name = typeof first.name === 'string' ? first.name : (first.title?.text || first.title || query);
    const subtitle = first.subtitle?.text || first.subtitle || 'Artist';

    return {
      id: first.id,
      name,
      subtitle,
      subscribers: first.subscribers?.text || first.subscribers,
      thumbnail,
    };
  } catch (err) {
    console.warn('Artist search error:', err);
    return null;
  }
}

export async function searchCatalog(query: string): Promise<{ tracks: Track[]; artist: SearchArtistResult | null }> {
  const [tracks, artist] = await Promise.all([
    searchMusic(query),
    searchArtist(query),
  ]);
  return { tracks, artist };
}

export async function searchMusic(query: string): Promise<Track[]> {
  try {
    const yt = await getInnertube();
    const tracks: Track[] = [];

    // 1. Try search with type: 'song' first to get real playable songs
    try {
      const songResults = await yt.music.search(query, { type: 'song' });
      const shelf = songResults.contents?.[0];
      const shelfItems = (shelf as any)?.contents || [];
      for (const item of shelfItems) {
        if (!item.id) continue;
        const title = typeof item.title === 'string' ? item.title : item.title?.text;
        if (!title) continue;

        const durationSec = item.duration?.seconds || 0;
        const durationFormatted =
          item.duration?.text ||
          (durationSec > 0
            ? `${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, '0')}`
            : '3:30');

        const rawThumb =
          item.thumbnails?.[0]?.url ||
          item.thumbnail?.contents?.[0]?.url ||
          `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
        const thumb = getHighResCover(rawThumb);
        const artistName =
          item.artists?.[0]?.name || item.author?.name || 'Unknown Artist';

        tracks.push({
          id: item.id,
          title,
          artist: artistName,
          artistId: (item.artists?.[0] as any)?.channel_id || (item.artists?.[0] as any)?.id,
          album: item.album?.name,
          thumbnail: thumb,
          duration: durationSec,
          durationFormatted,
        });
      }
    } catch (err) {
      console.warn('yt.music.search with type song warning:', err);
    }

    if (tracks.length > 0) {
      return tracks;
    }

    // 2. Fallback to general music search if song-specific returned empty
    const result = await yt.music.search(query);
    const songsList = result.songs?.contents || [];
    for (const item of songsList) {
      if (!item.id || !item.title) continue;
      const durationSec = item.duration?.seconds || 0;
      const durationFormatted =
        item.duration?.text ||
        (durationSec > 0
          ? `${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, '0')}`
          : '3:30');

      const rawThumb =
        item.thumbnails?.[0]?.url ||
        (item as any).thumbnail?.contents?.[0]?.url ||
        `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
      const thumb = getHighResCover(rawThumb);
      const artistName = item.artists?.[0]?.name || item.author?.name || 'Unknown Artist';

      tracks.push({
        id: item.id,
        title: typeof item.title === 'string' ? item.title : (item.title as any)?.text || 'Track',
        artist: artistName,
        artistId: (item.artists?.[0] as any)?.channel_id || (item.artists?.[0] as any)?.id,
        album: item.album?.name,
        thumbnail: thumb,
        duration: durationSec,
        durationFormatted,
      });
    }

    if (tracks.length === 0 && result.contents) {
      for (const section of result.contents) {
        if (!section.contents) continue;
        for (const item of section.contents as any[]) {
          if (item.id && !item.id.startsWith('VL') && !item.id.startsWith('UC')) {
            const rawThumb =
              item.thumbnails?.[0]?.url ||
              item.thumbnail?.contents?.[0]?.url ||
              `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
            tracks.push({
              id: item.id,
              title: typeof item.title === 'string' ? item.title : item.title?.text || 'Track',
              artist: item.artists?.[0]?.name || item.author?.name || 'Artist',
              thumbnail: getHighResCover(rawThumb),
              duration: item.duration?.seconds || 180,
              durationFormatted: item.duration?.text || '3:00',
            });
          }
        }
      }
    }

    return tracks;
  } catch (error) {
    console.error('Search error in Innertube:', error);
    return [];
  }
}

export async function getAudioDownloadStream(
  videoId: string,
  range?: { start?: number; end?: number }
) {
  const ytdl = getYtdl();
  return ytdl.download(videoId, {
    filter: { hasAudio: true, hasVideo: false },
    range: range && (range.start !== undefined || range.end !== undefined)
      ? { start: range.start ?? 0, end: range.end }
      : undefined,
  });
}

export async function getFallbackAudioUrl(query: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=1`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.results?.[0]?.previewUrl || null;
  } catch {
    return null;
  }
}

export async function getStreamUrl(videoId: string): Promise<{ url: string; mimeType: string; bitrate?: number }> {
  try {
    const ytdl = getYtdl();
    const info = await ytdl.getInfo(videoId);
    const audioFormats = info.formats
      .filter((f) => f.hasAudio && !f.hasVideo && f.url)
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

    if (audioFormats.length === 0) {
      throw new Error(`No audio formats found for ${videoId}`);
    }

    const topFormat = audioFormats[0];
    return {
      url: topFormat.url!,
      mimeType: topFormat.mimeType || 'audio/mp4',
      bitrate: topFormat.bitrate,
    };
  } catch (error) {
    console.error(`Stream extraction error for ${videoId}:`, error);
    throw error;
  }
}

export async function getExploreTracks(): Promise<{ title: string; tracks: Track[] }[]> {
  try {
    const yt = await getInnertube();
    // Default queries for trending and quick picks
    const categories = [
      { key: 'Trending Hits Indonesia', query: 'Top Hits Indonesia 2026' },
      { key: 'Global Top Chart', query: 'Global Top 50 Hits' },
      { key: 'Chill & Lo-Fi Lounge', query: 'Lofi Chillhop beats' },
      { key: 'Indie & Alternative Vibes', query: 'Indie Folk Pop' },
    ];

    const junkRegex = /1 hour|10 hours|compilation|full album|best of|mix 202|nonstop|dj remix|ringtone|sound effect|audio library|mashup/i;

    const sections = await Promise.all(
      categories.map(async (cat) => {
        const rawTracks = await searchMusic(cat.query);
        // Filter out shorts soundbites, 20-min compilations, and junk uploads
        const filtered = rawTracks.filter((t) => {
          if (t.duration > 0 && (t.duration < 75 || t.duration > 540)) return false;
          if (junkRegex.test(t.title)) return false;
          if (t.artist === 'Unknown Artist' && !t.title.includes(' - ')) return false;
          return true;
        });
        const trackList = (filtered.length >= 4 ? filtered : rawTracks).slice(0, 10);
        return {
          title: cat.key,
          tracks: trackList,
          items: trackList,
        };
      })
    );

    return sections;
  } catch (error) {
    console.error('Explore tracks error:', error);
    return [];
  }
}

// Candidate lists depend only on the seed track, not on user signals, so a
// short TTL cache is safe and removes one upstream round-trip per track change.
const candidateCache = new Map<string, { tracks: Track[]; expiresAt: number }>();
const CANDIDATE_TTL_MS = 10 * 60 * 1000;

export async function getAutoplayCandidates(seedTrack: Track): Promise<Track[]> {
  const cached = candidateCache.get(seedTrack.id);
  if (cached && cached.expiresAt > Date.now()) return cached.tracks;

  try {
    const yt = await getInnertube();
    const candidatesMap = new Map<string, Track>();

    // 1. YouTube Music's UpNext Radio Graph
    try {
      const upNext = await yt.music.getUpNext(seedTrack.id);
      if (upNext && upNext.contents) {
        for (const item of upNext.contents as any[]) {
          const trackId = item.id || item.video_id;
          const trackTitle = typeof item.title === 'string' ? item.title : item.title?.text;
          if (!trackId || !trackTitle || trackId === seedTrack.id) continue;

          const artistName =
            item.artists?.[0]?.name ||
            item.author?.name ||
            item.short_byline_text?.text ||
            'Unknown Artist';

          const durationSec = item.duration?.seconds || 200;
          const durationFormatted =
            item.duration?.text ||
            `${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, '0')}`;

          const thumb = getHighResCover(
            item.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${trackId}/hqdefault.jpg`
          );

          candidatesMap.set(trackId, {
            id: trackId,
            title: trackTitle,
            artist: artistName,
            album: item.album?.name,
            thumbnail: thumb,
            duration: durationSec,
            durationFormatted,
          });
        }
      }
    } catch (e) {
      console.warn('getUpNext failed, falling back to search:', e);
    }

    // 2. Add top compatible songs from the same artist
    try {
      const sameArtistResults = await searchMusic(seedTrack.artist);
      for (const track of sameArtistResults) {
        if (track.id !== seedTrack.id && !candidatesMap.has(track.id)) {
          candidatesMap.set(track.id, track);
        }
      }
    } catch (e) {
      // Ignored
    }

    const result = Array.from(candidatesMap.values());
    if (result.length > 0) {
      if (candidateCache.size >= 100) candidateCache.clear();
      candidateCache.set(seedTrack.id, {
        tracks: result,
        expiresAt: Date.now() + CANDIDATE_TTL_MS,
      });
    }
    return result;
  } catch (error) {
    console.error('getAutoplayCandidates error:', error);
    return [];
  }
}

export interface HomeAlbum {
  id: string;
  title: string;
  artist: string;
  thumbnail: string;
  year?: string;
}

export interface HomePlaylist {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
}

export interface HomeVideo {
  id: string;
  title: string;
  artist: string;
  thumbnail: string;
  duration: number;
  durationFormatted: string;
}

function getThumb(item: any, fallbackId = ''): string {
  const raw =
    item?.thumbnails?.[0]?.url ||
    item?.thumbnail?.contents?.[0]?.url ||
    item?.thumbnail?.[0]?.url ||
    (fallbackId ? `https://i.ytimg.com/vi/${fallbackId}/hqdefault.jpg` : '');
  return raw ? getHighResCover(raw) : '';
}

function asText(v: any): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  return v.text || v.name || v.title || '';
}

function mapVideoItem(item: any): HomeVideo | null {
  const id = item?.id || item?.video_id;
  const title = asText(item?.title);
  if (!id || !title) return null;
  const durationSec = item?.duration?.seconds || 0;
  const durationFormatted =
    item?.duration?.text ||
    (durationSec > 0 ? `${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, '0')}` : '');
  return {
    id,
    title,
    artist: item?.artists?.[0]?.name || item?.author?.name || asText(item?.short_byline_text) || 'YouTube Music',
    thumbnail: getThumb(item, id),
    duration: durationSec,
    durationFormatted,
  };
}

export async function searchVideos(query: string, limit = 12): Promise<HomeVideo[]> {
  try {
    const yt = await getInnertube();
    const res = await yt.music.search(query, { type: 'video' } as any);
    const shelf = res.contents?.[0] as any;
    const items = shelf?.contents || [];
    const out: HomeVideo[] = [];
    for (const item of items) {
      const v = mapVideoItem(item);
      if (v) out.push(v);
      if (out.length >= limit) break;
    }
    return out;
  } catch (e) {
    console.warn('searchVideos error', e);
    return [];
  }
}

export async function searchAlbums(query: string, limit = 10): Promise<HomeAlbum[]> {
  try {
    const yt = await getInnertube();
    const res = await yt.music.search(query, { type: 'album' } as any);
    const shelf = res.contents?.[0] as any;
    const items = shelf?.contents || [];
    const out: HomeAlbum[] = [];
    for (const item of items) {
      const id = item?.id;
      const title = asText(item?.title) || asText(item?.name);
      if (!id || !title) continue;
      out.push({
        id,
        title,
        artist: item?.artists?.[0]?.name || item?.author?.name || asText(item?.subtitle) || 'Various Artists',
        thumbnail: getThumb(item),
        year: item?.year || asText(item?.subtitle)?.match(/\b(19|20)\d{2}\b/)?.[0],
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch (e) {
    console.warn('searchAlbums error', e);
    return [];
  }
}

export async function searchPlaylists(query: string, limit = 10): Promise<HomePlaylist[]> {
  try {
    const yt = await getInnertube();
    const res = await yt.music.search(query, { type: 'playlist' } as any);
    const shelf = res.contents?.[0] as any;
    const items = shelf?.contents || [];
    const out: HomePlaylist[] = [];
    for (const item of items) {
      const id = item?.id;
      const title = asText(item?.title) || asText(item?.name);
      if (!id || !title) continue;
      out.push({
        id,
        title,
        author: item?.author?.name || asText(item?.subtitle) || 'YouTube Music',
        thumbnail: getThumb(item),
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch (e) {
    console.warn('searchPlaylists error', e);
    return [];
  }
}
