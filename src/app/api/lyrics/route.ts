import { NextRequest, NextResponse } from 'next/server';
import { fetchLyrics } from '@/lib/lyrics';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(`lyrics:${getClientIp(req)}`, 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  const { searchParams } = new URL(req.url);
  const title = searchParams.get('title')?.trim();
  const artist = (searchParams.get('artist') || '').trim().slice(0, 120);
  const durationRaw = searchParams.get('duration');
  const duration = durationRaw ? Number.parseFloat(durationRaw) : undefined;

  if (!title) {
    return NextResponse.json({ error: 'Title is required' }, { status: 400 });
  }
  if (title.length > 200) {
    return NextResponse.json({ error: 'Title is too long' }, { status: 400 });
  }

  try {
    const lyrics = await fetchLyrics(title, artist, Number.isFinite(duration) ? duration : undefined);
    if (!lyrics) {
      return NextResponse.json({ error: 'Lyrics not found' }, { status: 404 });
    }
    return NextResponse.json(lyrics);
  } catch (error) {
    console.error('API Lyrics Error:', error);
    return NextResponse.json({ error: 'Failed to fetch lyrics' }, { status: 500 });
  }
}
