import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const ALLOWED_IMAGE_HOSTS = new Set([
  'i.ytimg.com',
  'img.youtube.com',
  'yt3.ggpht.com',
  'yt3.googleusercontent.com',
  'lh3.googleusercontent.com',
  'is1-ssl.mzstatic.com',
  'is2-ssl.mzstatic.com',
  'is3-ssl.mzstatic.com',
  'is4-ssl.mzstatic.com',
  'is5-ssl.mzstatic.com',
]);

function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_IMAGE_HOSTS.has(host)) return true;
  return host.endsWith('.ytimg.com') || host.endsWith('.googleusercontent.com') || host.endsWith('.mzstatic.com');
}

export async function GET(request: Request) {
  const rate = checkRateLimit(`image-proxy:${getClientIp(request)}`, 120, 60_000);
  if (!rate.ok) {
    return new NextResponse('Too many requests', { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  try {
    const { searchParams } = new URL(request.url);
    const targetUrl = searchParams.get('url');

    if (!targetUrl) {
      return new NextResponse('Missing url parameter', { status: 400 });
    }

    // Security check: only allow known image hosts over HTTPS
    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
      if (parsed.protocol !== 'https:') {
        return new NextResponse('Invalid protocol', { status: 400 });
      }
      if (!isAllowedImageHost(parsed.hostname)) {
        return new NextResponse('Host not allowed', { status: 403 });
      }
    } catch {
      return new NextResponse('Invalid URL', { status: 400 });
    }

    const response = await fetch(targetUrl, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return new NextResponse(`Upstream failed: ${response.status}`, {
        status: response.status,
      });
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return new NextResponse('Unsupported content type', { status: 415 });
    }

    const imageBuffer = await response.arrayBuffer();
    if (imageBuffer.byteLength > 5 * 1024 * 1024) {
      return new NextResponse('Image too large', { status: 413 });
    }

    return new NextResponse(imageBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch (error) {
    return new NextResponse('Failed to proxy image', { status: 500 });
  }
}
