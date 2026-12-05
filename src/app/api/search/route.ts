import { NextRequest, NextResponse } from 'next/server';
import { searchCatalog } from '@/lib/youtube';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(`search:${getClientIp(req)}`, 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim();

  if (!q) {
    return NextResponse.json({ error: 'Query parameter q is required' }, { status: 400 });
  }
  if (q.length > 120) {
    return NextResponse.json({ error: 'Query is too long' }, { status: 400 });
  }

  try {
    const { tracks, artist } = await searchCatalog(q);
    return NextResponse.json({ query: q, tracks, artist });
  } catch (error) {
    console.error('API Search Error:', error);
    return NextResponse.json({ error: 'Failed to search tracks' }, { status: 500 });
  }
}
