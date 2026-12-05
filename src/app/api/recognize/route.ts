import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const rate = checkRateLimit(`recognize:${getClientIp(request)}`, 10, 60_000);
  if (!rate.ok) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  try {
    const formData = await request.formData();
    const mode = String(formData.get('mode') || ''); // 'humming' | 'lyrics'
    const query = String(formData.get('query') || '');
    const audioFile = formData.get('file');

    // Mode A: Search by lyrics fragment
    if (mode === 'lyrics') {
      const normalizedQuery = query.trim().slice(0, 200);
      if (!normalizedQuery) {
        return NextResponse.json({ error: 'Lyric query is required' }, { status: 400 });
      }

      // 1. Try LRCLIB full text search
      try {
        const lrcRes = await fetch(
          `https://lrclib.net/api/search?q=${encodeURIComponent(normalizedQuery)}`,
          { headers: { 'User-Agent': 'CyTune/2.0 (web@cytune.stream)' }, signal: AbortSignal.timeout(8000) }
        );

        if (lrcRes.ok) {
          const lrcData = await lrcRes.json();
          if (Array.isArray(lrcData) && lrcData.length > 0) {
            // Map top matches
            const matches = lrcData.slice(0, 8).map((item: any) => ({
              id: `search_${encodeURIComponent(item.trackName + ' ' + item.artistName)}`,
              title: item.trackName,
              artist: item.artistName,
              album: item.albumName || '',
              duration: Math.round(item.duration || 0),
              snippet: item.plainLyrics
                ? item.plainLyrics.slice(0, 160) + '...'
                : 'Matched from LRCLIB lyrics database',
            }));

            return NextResponse.json({ matches, source: 'lrclib' });
          }
        }
      } catch {
        // continue to YouTube search fallback below
      }

      // 2. Fallback to YouTube Music search via existing internal search
      const ytRes = await fetch(
        `${new URL(request.url).origin}/api/search?q=${encodeURIComponent(normalizedQuery + ' lyrics')}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (ytRes.ok) {
        const ytData = await ytRes.json();
        const matches = (ytData.tracks || []).slice(0, 8).map((t: any) => ({
          ...t,
          snippet: `YouTube Music search match for "${normalizedQuery}"`,
        }));
        return NextResponse.json({ matches, source: 'youtube' });
      }

      return NextResponse.json({ matches: [], source: 'none' });
    }

    // Mode B: Audio humming / singing recognition
    if (mode === 'humming' || mode === 'audio') {
      if (!(audioFile instanceof File)) {
        return NextResponse.json({ error: 'Audio recording file is required' }, { status: 400 });
      }
      if (audioFile.size <= 0 || audioFile.size > MAX_AUDIO_BYTES) {
        return NextResponse.json({ error: 'Audio file is invalid or too large' }, { status: 400 });
      }
      const audioType = (audioFile.type || '').toLowerCase();
      if (audioType && !audioType.startsWith('audio/') && audioType !== 'application/octet-stream') {
        return NextResponse.json({ error: 'Unsupported audio file type' }, { status: 415 });
      }

      const auddToken = process.env.AUDD_API_TOKEN;

      // If AudD token is configured, forward to AudD Enterprise / Hum API
      if (auddToken && !auddToken.includes('your-audd-api-token')) {
        const auddForm = new FormData();
        auddForm.append('file', audioFile);
        auddForm.append('api_token', auddToken);
        auddForm.append('return', 'timecode,lyrics,apple_music,spotify');

        const auddRes = await fetch('https://api.audd.io/recognizeWithOffset/', {
          method: 'POST',
          body: auddForm,
          signal: AbortSignal.timeout(15000),
        });

        if (auddRes.ok) {
          const data = await auddRes.json();
          if (data.status === 'success' && data.result) {
            const res = data.result;
            return NextResponse.json({
              status: 'recognized',
              result: {
                title: res.title,
                artist: res.artist,
                album: res.album,
                release_date: res.release_date,
              },
            });
          }
        }
      }

      // If no token or no match, report clearly
      return NextResponse.json({
        status: 'awaiting_credentials',
        message:
          'AudD API token not configured or song could not be recognized. Please configure AUDD_API_TOKEN in .env.local for remote acoustic fingerprinting, or use Mode A (Search by Lyrics) below.',
      });
    }

    return NextResponse.json({ error: 'Invalid mode' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Recognition failed' }, { status: 500 });
  }
}
