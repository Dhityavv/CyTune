'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Play, ChevronRight, Disc3, Film, ListMusic, Clock3 } from 'lucide-react';
import { Track } from '@/types/music';
import CoverImage from '@/components/CoverImage';
import { usePlayerStore } from '@/store/usePlayerStore';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import TrackCard from '@/components/TrackCard';
import { useRouter } from 'next/navigation';
import AppLink from '@/components/AppLink';
import { useLangStore, useT } from '@/store/useLangStore';
import SaveAlbumButton from '@/components/SaveAlbumButton';

type HomePayload = {
  trending: Track[];
  trendingGlobal: Track[];
  trendingIndonesia: Track[];
  hits2026: Track[];
  newReleases: Track[];
  forgottenFavorites: Track[];
  mixes: Track[];
  compilations: { id: string; title: string; author: string; thumbnail: string }[];
  albumsForYou: { id: string; title: string; artist: string; thumbnail: string; year?: string }[];
  communityPlaylists: { id: string; title: string; author: string; thumbnail: string }[];
  musicVideos: { id: string; title: string; artist: string; thumbnail: string; duration: number; durationFormatted: string }[];
};

const empty: HomePayload = {
  trending: [],
  trendingGlobal: [],
  trendingIndonesia: [],
  hits2026: [],
  newReleases: [],
  forgottenFavorites: [],
  mixes: [],
  compilations: [],
  albumsForYou: [],
  communityPlaylists: [],
  musicVideos: [],
};

const emptyTrackList: Track[] = [];
const emptySubscribe = () => () => {};
function getGreeting(lang: 'en' | 'id') {
  const h = new Date().getHours();
  if (lang === 'id') {
    if (h >= 4 && h < 11) return 'Selamat pagi';
    if (h >= 11 && h < 15) return 'Selamat siang';
    if (h >= 15 && h < 18) return 'Selamat sore';
    return 'Selamat malam';
  }
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 18) return 'Good afternoon';
  if (h >= 18 && h < 22) return 'Good evening';
  return 'Good night';
}
function getServerGreeting() { return 'Welcome'; }

function asTrack(v: HomePayload['musicVideos'][number]): Track {
  return {
    id: v.id,
    title: v.title,
    artist: v.artist || 'YouTube Music',
    thumbnail: v.thumbnail,
    duration: v.duration || 0,
    durationFormatted: v.durationFormatted || '0:00',
  };
}

function SectionHead({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-text-primary truncate">{title}</h2>
        {subtitle && <p className="text-[11px] text-text-muted mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function Rail({ children }: { children: React.ReactNode }) {
  const railRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    const handleWheel = (event: WheelEvent) => {
      const delta = event.shiftKey
        ? event.deltaX || event.deltaY
        : Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (!delta) return;
      const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
      if (maxScrollLeft <= 0) return;
      if ((delta < 0 && rail.scrollLeft <= 0) || (delta > 0 && rail.scrollLeft >= maxScrollLeft)) return;
      event.preventDefault();
      rail.scrollLeft = Math.max(0, Math.min(maxScrollLeft, rail.scrollLeft + delta));
    };

    rail.addEventListener('wheel', handleWheel, { passive: false });
    return () => rail.removeEventListener('wheel', handleWheel);
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: event.currentTarget.scrollLeft,
      moved: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const distance = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) < 6) return;
    drag.moved = true;
    suppressClickRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.scrollLeft = drag.startScrollLeft - distance;
    event.preventDefault();
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  };

  return (
    <div className="relative">
      <div
        ref={railRef}
        className="flex gap-3 overflow-x-auto overscroll-x-contain pb-2 -mx-1 px-1 snap-x snap-mandatory scrollbar-none cursor-grab active:cursor-grabbing select-none"
        data-lenis-prevent-horizontal
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          event.preventDefault();
          event.stopPropagation();
          suppressClickRef.current = false;
        }}
      >
        {children}
      </div>
      <div className="pointer-events-none absolute right-0 top-0 bottom-2 w-10 bg-gradient-to-l from-canvas to-transparent" />
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<HomePayload>(empty);
  const [loading, setLoading] = useState(true);
  const [slide, setSlide] = useState(0);
  const [similar, setSimilar] = useState<Track[]>([]);
  const [similarArtist, setSimilarArtist] = useState('');
  const lang = useLangStore((s) => s.lang);
  const t = useT();
  const greeting = useSyncExternalStore(emptySubscribe, () => getGreeting(lang), getServerGreeting);
  const reduceMotion = useReducedMotion();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const router = useRouter();

  const recentHistory = useLiveQuery(async () => {
    const raw = await db.history.orderBy('playedAt').reverse().toArray();
    const seen = new Set<string>();
    return raw.filter((h) => {
      if (!h.track?.id || seen.has(h.trackId)) return false;
      seen.add(h.trackId);
      return true;
    }).slice(0, 10).map((h) => h.track);
  }, [], emptyTrackList);
  const recentQueue = useMemo(() => (recentHistory ?? emptyTrackList).slice(0, 10), [recentHistory]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/explore', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled) setData({ ...empty, ...json });
      } catch (e) {
        console.error('home feed error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const trending = data.trending.length > 0 ? data.trending : [...data.trendingGlobal, ...data.trendingIndonesia].slice(0, 20);
  useEffect(() => {
    if (trending.length <= 1) return;
    const timer = window.setInterval(() => setSlide((s) => (s + 1) % Math.min(trending.length, 20)), 10000);
    return () => window.clearInterval(timer);
  }, [trending.length]);

  const featured = trending[Math.min(slide, Math.max(trending.length - 1, 0))];
  const featuredIsIndo = (featured as any)?._region === 'id' || slide % 2 === 1;

  useEffect(() => {
    let cancelled = false;
    async function loadSimilar() {
      const raw = await db.history.orderBy('playedAt').reverse().limit(120).toArray();
      const counts = new Map<string, number>();
      for (const h of raw) {
        const name = h.track?.artist?.trim();
        if (!name) continue;
        counts.set(name, (counts.get(name) || 0) + 1);
      }
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!top || cancelled) return;
      setSimilarArtist(top);
      try {
        const res = await fetch('/api/search?q=' + encodeURIComponent(top + ' popular songs'));
        if (!res.ok) return;
        const json = await res.json();
        const tracks: Track[] = Array.isArray(json.tracks) ? json.tracks : [];
        const seen = new Set<string>();
        const filtered = tracks.filter((tr) => {
          if (!tr?.id || seen.has(tr.id)) return false;
          seen.add(tr.id);
          return true;
        }).slice(0, 12);
        if (!cancelled) setSimilar(filtered);
      } catch { /* ignore */ }
    }
    loadSimilar();
    return () => { cancelled = true; };
  }, [recentHistory?.length]);

  const videoTracks = useMemo(() => data.musicVideos.map(asTrack), [data.musicVideos]);

  return (
    <div className="space-y-10 pb-24 max-w-7xl mx-auto">
      <div className="pt-2 flex flex-col gap-1">
        <p className="text-[11px] font-medium tracking-[0.18em] uppercase text-text-muted">{t('mainPage')}</p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary">{greeting}</h1>
        <p className="text-[13px] text-text-secondary">{t('musicForMoment')}</p>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-text-primary">{t('topTrending')}</h2>
          <p className="text-[11px] text-text-muted mt-1">{t('topTrendingSub')}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-border-subtle bg-surface/70 min-h-[280px] sm:min-h-[340px]">
            <AnimatePresence mode="wait">
              {featured ? (
                <motion.div key={`featured-${featured.id}-${slide}`} initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}
                  className="absolute inset-0">
                  <CoverImage src={featured.thumbnail} alt={featured.title} size="lg" priority className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#090b10] via-[#090b10]/45 to-[#090b10]/10" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#090b10]/70 via-transparent to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col gap-3">
                    <span className="inline-flex w-fit items-center gap-2 px-2.5 py-1 rounded-full bg-black/35 border border-white/10 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#f5f6fa]">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent" />{featuredIsIndo ? (lang === 'id' ? 'Trending Indonesia' : 'Trending Indonesia') : (lang === 'id' ? 'Trending Global' : 'Trending Global')}
                    </span>
                    <div className="max-w-xl">
                      <h3 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#f5f6fa] leading-[1.05] line-clamp-2">{featured.title}</h3>
                      <button type="button" onClick={() => featured.artistId ? router.push('/artist?id=' + encodeURIComponent(featured.artistId)) : router.push('/search?q=' + encodeURIComponent(featured.artist))}
                        className="mt-2 text-sm text-[#d7dbea] hover:text-accent transition-colors underline decoration-white/20 underline-offset-4">
                        {featured.artist}
                      </button>
                    </div>
                    <div className="flex items-center gap-3 pt-1">
                      <button type="button" onClick={() => playTrack(featured, trending)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-accent text-[#101114] text-xs font-bold hover:bg-accent-hover transition-colors shadow-lg shadow-[#C9A94D]/20">
                        <Play className="w-4 h-4 fill-current" /> {t('play')}
                      </button>
                      <span className="text-[11px] text-[#c8cede] font-mono">{Math.min(slide + 1, Math.max(trending.length, 1))}/{Math.min(trending.length || 1, 20)}</span>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <div className="absolute inset-0 animate-pulse bg-surface" />
              )}
            </AnimatePresence>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-border-subtle bg-surface/50 p-3 sm:p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">{t('recentlyPlayed')}</span>
              <AppLink href="/library?tab=history" className="text-[11px] font-semibold text-accent hover:text-accent-hover inline-flex items-center gap-1">{t('seeAll')} <ChevronRight className="w-3 h-3" /></AppLink>
            </div>
            <div
              className="space-y-1.5 max-h-[340px] overflow-y-auto overscroll-contain pr-1"
              data-lenis-prevent
              tabIndex={0}
              aria-label={lang === 'id' ? 'Daftar lagu yang baru diputar' : 'Recently played songs'}
            >
              {recentQueue.map((tr, i) => (
                <button key={`rp-${tr.id}-${i}`} type="button" onClick={() => playTrack(tr, recentQueue)}
                  className="w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors border border-transparent hover:bg-surface-hover/70 hover:border-border-subtle">
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-sidebar shrink-0">
                    <CoverImage src={tr.thumbnail} alt={tr.title} size="sm" className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] truncate text-text-primary font-medium">{tr.title}</p>
                    <p className="text-[11px] text-text-secondary truncate">{tr.artist}</p>
                  </div>
                  <span className="text-[10px] font-mono text-text-muted">{tr.durationFormatted || ''}</span>
                </button>
              ))}
              {!loading && (!recentHistory || recentHistory.length === 0) && (
                <p className="text-xs text-text-muted p-3">{lang === 'id' ? 'Belum ada riwayat putar. Lagu yang kamu dengarkan akan muncul di sini.' : 'No listening history yet. Songs you play will show up here.'}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {recentHistory && recentHistory.length > 0 && (
        <section className="home-feed-section space-y-3.5">
          <SectionHead title={t('recentlyPlayed')} subtitle={t('recentlyPlayedSub')} action={<AppLink href="/library?tab=history" className="text-xs font-semibold text-accent hover:text-accent-hover inline-flex items-center gap-1">{t('seeAll')} <ChevronRight className="w-3.5 h-3.5" /></AppLink>} />
          <Rail>
            {recentQueue.map((track, idx) => (
              <div key={`recent-${track.id}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start">
                <TrackCard track={track} queueContext={recentQueue} />
              </div>
            ))}
          </Rail>
        </section>
      )}

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('hits2026')} subtitle={t('hits2026Sub')} />
        <Rail>
          {(loading ? Array.from({ length: 8 }) : data.hits2026).map((track: any, idx: number) => (
            <div key={`hits-${track?.id || idx}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start">
              {track ? <TrackCard track={track} queueContext={data.hits2026} /> : <div className="aspect-square rounded-2xl bg-surface animate-pulse" />}
            </div>
          ))}
        </Rail>
      </section>

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('albumsForYou')} subtitle={t('albumsForYouSub')} />
        <Rail>
          {(loading ? Array.from({ length: 6 }) : data.albumsForYou).map((album: any, idx: number) => (
            album ? (
              <div key={`album-${album.id}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start relative group">
                <button
                  type="button"
                  onClick={() => router.push('/album?id=' + encodeURIComponent(album.id))}
                  className="w-full text-left"
                >
                  <div className="aspect-square rounded-2xl overflow-hidden bg-surface border border-border-subtle group-hover:border-border-strong transition-colors">
                    <CoverImage src={album.thumbnail} alt={album.title} size="md" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" />
                  </div>
                  <p className="mt-2.5 text-[13px] font-medium text-text-primary truncate">{album.title}</p>
                  <p className="text-[11px] text-text-muted truncate">{album.artist}{album.year ? ` · ${album.year}` : ''}</p>
                </button>
                <SaveAlbumButton
                  album={album}
                  className="absolute top-2 right-2 z-10 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity"
                />
              </div>
            ) : <div key={idx} className="w-[168px] sm:w-[184px] shrink-0"><div className="aspect-square rounded-2xl bg-surface animate-pulse" /></div>
          ))}
        </Rail>
      </section>

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('communityPlaylists')} subtitle={t('communityPlaylistsSub')} />
        <Rail>
          {(loading ? Array.from({ length: 6 }) : data.communityPlaylists).map((pl: any, idx: number) => (
            pl ? (
              <button key={`pl-${pl.id}-${idx}`} type="button" onClick={() => router.push('/playlist?id=' + encodeURIComponent(pl.id))}
                className="w-[190px] sm:w-[220px] shrink-0 snap-start text-left group">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-surface border border-border-subtle group-hover:border-border-strong transition-colors relative">
                  <CoverImage src={pl.thumbnail} alt={pl.title} size="md" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/45 text-[10px] text-[#f0f1f4]">
                    <ListMusic className="w-3 h-3" /> {lang === 'id' ? 'Playlist' : 'Playlist'}
                  </div>
                </div>
                <p className="mt-2.5 text-[13px] font-medium text-text-primary line-clamp-2">{pl.title}</p>
                <p className="text-[11px] text-text-muted truncate">{pl.author}</p>
              </button>
            ) : <div key={idx} className="w-[190px] sm:w-[220px] shrink-0"><div className="aspect-[4/3] rounded-2xl bg-surface animate-pulse" /></div>
          ))}
        </Rail>
      </section>

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('forgottenFavorites')} subtitle={t('forgottenFavoritesSub')} />
        <Rail>
          {(loading ? Array.from({ length: 8 }) : data.forgottenFavorites).map((track: any, idx: number) => (
            <div key={`old-${track?.id || idx}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start">
              {track ? <TrackCard track={track} queueContext={data.forgottenFavorites} /> : <div className="aspect-square rounded-2xl bg-surface animate-pulse" />}
            </div>
          ))}
        </Rail>
      </section>

      {similarArtist && similar.length > 0 && (
        <section className="home-feed-section space-y-3.5">
          <SectionHead
            title={`${t('similarTo')} ${similarArtist}`}
            subtitle={t('similarSub')}
            action={<button type="button" onClick={() => router.push('/search?q=' + encodeURIComponent(similarArtist))} className="text-xs font-semibold text-accent hover:text-accent-hover inline-flex items-center gap-1">{t('viewArtist')} <ChevronRight className="w-3.5 h-3.5" /></button>}
          />
          <Rail>
            {similar.map((track, idx) => (
              <div key={`sim-${track.id}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start">
                <TrackCard track={track} queueContext={similar} />
              </div>
            ))}
          </Rail>
        </section>
      )}

      <section className="home-feed-section home-feed-tall-section space-y-3.5">
        <SectionHead title={t('musicVideos')} subtitle={t('musicVideosSub')} />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {(loading ? Array.from({ length: 6 }) : data.musicVideos.slice(0, 6)).map((v: any, idx: number) => {
            if (!v) return <div key={idx} className="aspect-video rounded-2xl bg-surface animate-pulse" />;
            const tr = asTrack(v);
            return (
              <button key={`mv-${v.id}-${idx}`} type="button" onClick={() => playTrack(tr, videoTracks)}
                className="group text-left rounded-2xl overflow-hidden border border-border-subtle bg-surface/40 hover:border-border-strong transition-colors">
                <div className="relative aspect-video bg-sidebar overflow-hidden">
                  <CoverImage src={v.thumbnail} alt={v.title} size="lg" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="w-11 h-11 rounded-full bg-black/45 border border-white/15 flex items-center justify-center text-white backdrop-blur-sm group-hover:bg-accent group-hover:text-[#101114] group-hover:border-accent transition-colors">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-[#f0f1f4] inline-flex items-center gap-1">
                    <Film className="w-3 h-3" /> {v.durationFormatted || 'Video'}
                  </div>
                </div>
                <div className="p-3">
                  <p className="text-[13px] font-medium text-text-primary line-clamp-2 leading-snug">{v.title}</p>
                  <p className="text-[11px] text-text-muted mt-1 truncate">{v.artist}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('mixes')} subtitle={t('mixesSub')} />
        <Rail>
          {(loading ? Array.from({ length: 8 }) : data.mixes).map((track: any, idx: number) => (
            <div key={`mix-${track?.id || idx}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start">
              {track ? <TrackCard track={track} queueContext={data.mixes} /> : <div className="aspect-square rounded-2xl bg-surface animate-pulse" />}
            </div>
          ))}
        </Rail>
      </section>

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('newReleases')} subtitle={t('newReleasesSub')} />
        <Rail>
          {(loading ? Array.from({ length: 8 }) : data.newReleases).map((track: any, idx: number) => (
            <div key={`new-${track?.id || idx}-${idx}`} className="w-[168px] sm:w-[184px] shrink-0 snap-start">
              {track ? <TrackCard track={track} queueContext={data.newReleases} /> : <div className="aspect-square rounded-2xl bg-surface animate-pulse" />}
            </div>
          ))}
        </Rail>
      </section>

      <section className="home-feed-section space-y-3.5">
        <SectionHead title={t('compilations')} subtitle={t('compilationsSub')} />
        <Rail>
          {(loading ? Array.from({ length: 6 }) : data.compilations).map((pl: any, idx: number) => (
            pl ? (
              <button key={`comp-${pl.id}-${idx}`} type="button" onClick={() => router.push('/playlist?id=' + encodeURIComponent(pl.id))}
                className="w-[190px] sm:w-[220px] shrink-0 snap-start text-left group">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-surface border border-border-subtle group-hover:border-border-strong transition-colors relative">
                  <CoverImage src={pl.thumbnail} alt={pl.title} size="md" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/45 text-[10px] text-[#f0f1f4]">
                    <Disc3 className="w-3 h-3" /> {lang === 'id' ? 'Kompilasi' : 'Compilation'}
                  </div>
                </div>
                <p className="mt-2.5 text-[13px] font-medium text-text-primary line-clamp-2">{pl.title}</p>
                <p className="text-[11px] text-text-muted truncate">{pl.author}</p>
              </button>
            ) : <div key={idx} className="w-[190px] sm:w-[220px] shrink-0"><div className="aspect-[4/3] rounded-2xl bg-surface animate-pulse" /></div>
          ))}
        </Rail>
      </section>

      <div className="pt-2 text-[11px] text-text-muted flex items-center gap-2">
        <Clock3 className="w-3.5 h-3.5" />
        <span>{t('personalized')}</span>
      </div>
    </div>
  );
}
