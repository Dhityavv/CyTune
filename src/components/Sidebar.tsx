'use client';

import { useState, useRef } from 'react';
import AppLink from '@/components/AppLink';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Compass,
  Search,
  Library,
  Radio,
  Sparkles,
  BarChart2,
  Plus,
  Music,
  Disc,
  Gamepad2,
  Palette,
  Info,
  ListMusic,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { useAuthStore } from '@/store/useAuthStore';
import { useT } from '@/store/useLangStore';

interface NavItemProps {
  href: string;
  active: boolean;
  icon: any;
  label: string;
  isExpanded: boolean;
  badge?: React.ReactNode;
  onNavigate?: () => void;
}

function NavItem({
  href,
  active,
  icon: Icon,
  label,
  isExpanded,
  badge,
  onNavigate,
}: NavItemProps) {
  const anchorId = `nav-${href.replace(/\//g, '-')}`;
  const tooltipId = `tooltip-${href.replace(/\//g, '-')}`;

  return (
    <AppLink
      href={href}
      id={anchorId}
      aria-label={label}
      popoverTarget={tooltipId}
      style={{ anchorName: `--${anchorId}` as any }}
      onClick={onNavigate}
      className={`group relative flex items-center ${
        isExpanded ? 'gap-3.5 px-3.5 py-2.5' : 'justify-center p-3'
      } rounded-xl text-[13px] font-medium transition-colors duration-150 active:scale-[0.98] ${
        active
          ? 'bg-surface border border-border-subtle text-text-primary font-semibold shadow-sm ring-1 ring-accent/25'
          : 'text-text-secondary hover:text-text-primary hover:bg-surface/70 border border-transparent hover:border-border-subtle'
      }`}
    >
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-accent" />
      )}
      <Icon
        className={`w-5 h-5 flex-shrink-0 transition-colors ${
          active ? 'text-accent' : 'text-text-muted group-hover:text-text-primary'
        }`}
      />
      {isExpanded && <span className="flex-1 truncate tracking-tight">{label}</span>}
      {isExpanded && badge}

      {/* Tooltip: Anchor Positioning + Popover Hint (semantik, native light-dismiss) */}
      {!isExpanded && (
        <div
          id={tooltipId}
          popover="hint"
          style={{
            positionAnchor: `--${anchorId}`,
            position: 'absolute',
            insetArea: 'right',
          }}
          className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-border-subtle text-text-primary text-xs font-semibold whitespace-nowrap z-50 shadow-xl"
        >
          {label}
        </div>
      )}
    </AppLink>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activePlaylistId = pathname === '/playlist' ? searchParams.get('id') : null;
  const activeLibraryTab = searchParams.get('tab') ?? 'playlists';

  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Expanded strictly when pointer is inside the sidebar or keyboard focus is active
  const isExpanded = isHovered || isFocused;

  const handlePointerEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setIsHovered(true);
  };

  const handlePointerLeave = () => {
    // 80ms gentle grace period to avoid micro-flicker at outer boundary
    leaveTimerRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 80);
  };

  // When clicking a navigation link, immediately clear keyboard focus pin
  // so the sidebar collapses naturally when mouse leaves!
  const t = useT();
  const handleNavigate = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setIsFocused(false);
  };

  const playlists = useLiveQuery(() => db.playlists.toArray(), [], []);

  const primaryNav = [
    { label: t('mainPage'), href: '/', icon: Compass },
    { label: t('explore'), href: '/search', icon: Search },
    { label: t('library'), href: '/library', icon: Library },
  ];

  const discoveryNav = [
    { label: t('miniGames'), href: '/games', icon: Gamepad2 },
    { label: t('cosmeticStore'), href: '/store', icon: Palette },
    { label: 'Listening Room', href: '/room', icon: Radio },
    { label: 'Find My Song', href: '/find-my-song', icon: Sparkles },
    { label: 'Listening Insights', href: '/insights', icon: BarChart2 },
  ];

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pl_${Date.now()}`;
    await db.playlists.add({
      id,
      name: newName.trim(),
      description: '',
      tracks: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      userId: useAuthStore.getState().user?.id || 'guest',
    });
    setNewName('');
    setIsCreating(false);
  };

  return (
    /* Outer layout column: preserves permanent 80px space so page content NEVER shifts */
    <div className="relative shrink-0 w-20 h-screen hidden md:block z-40 select-none">
      {/* Interactive sidebar element: Pointer events are bound directly to aside
          so the hit-test area dynamically matches the full width (80px or 256px) */}
      <aside
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onFocus={() => setIsFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setIsFocused(false);
          }
        }}
        className={`absolute top-0 left-0 h-full bg-sidebar/95 backdrop-blur-2xl border-r border-border-subtle flex flex-col justify-between transition-[width,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] z-40 ${
          isExpanded
            ? 'w-64 shadow-[0_20px_50px_rgba(0,0,0,0.85)] ring-1 ring-border-subtle'
            : 'w-20 shadow-lg'
        }`}
      >
        <div className="flex flex-col flex-1 overflow-hidden px-3 py-4 space-y-5">
          {/* Brand Header */}
          <div className="flex items-center px-2 pt-1">
            <AppLink
              href="/"
              onClick={handleNavigate}
              aria-label="CyTune home"
              className="flex items-center gap-3 group"
            >
              <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center text-[#101114] ring-1 ring-white/10 shadow-lg shadow-[#C9A94D]/25 transition-transform duration-200 group-hover:scale-105 shrink-0">
                <Disc className="w-5 h-5 animate-[spin_12s_linear_infinite]" />
              </div>
              {isExpanded && (
                <div className="min-w-0 transition-opacity duration-150">
                  <span className="text-sm font-bold tracking-tight text-text-primary block leading-none">
                    CyTune
                  </span>
                  <span className="text-[9px] text-accent tracking-[0.16em] font-bold uppercase mt-1 block">
                    Hi-Fi Stream
                  </span>
                </div>
              )}
            </AppLink>
          </div>

          {/* Navigation Links Scrollable Area */}
          <div className="flex-1 overflow-y-auto space-y-5 scrollbar-none pr-0.5">
            {/* Primary Nav */}
            <div className="space-y-1">
              {primaryNav.map((item) => {
                const active = pathname === item.href && (item.href !== '/library' || !activePlaylistId);
                return (
                  <NavItem
                    key={item.href}
                    href={item.href}
                    active={active}
                    icon={item.icon}
                    label={item.label}
                    isExpanded={isExpanded}
                    onNavigate={handleNavigate}
                  />
                );
              })}
            </div>

            {/* Discovery / Entertainment Section */}
            <div className="space-y-1 pt-2 border-t border-border-subtle">
              {isExpanded && (
                <span className="px-3 text-[10px] font-bold text-text-muted uppercase tracking-[0.14em] block pb-1">
                  {t('mainPage') === 'Main Page' ? 'Entertainment' : 'Hiburan'}
                </span>
              )}
              {discoveryNav.map((item) => {
                const active = pathname === item.href;
                return (
                  <NavItem
                    key={item.href}
                    href={item.href}
                    active={active}
                    icon={item.icon}
                    label={item.label}
                    isExpanded={isExpanded}
                    onNavigate={handleNavigate}
                  />
                );
              })}
            </div>

            {/* Playlists Section (Exclusively for user playlists) */}
            <div className="space-y-1 pt-2 border-t border-border-subtle">
              {isExpanded ? (
                <>
                  <div className="flex items-center justify-between px-3 pb-1">
                    <span className="text-[10px] font-bold text-text-muted uppercase tracking-[0.14em]">
                      {t('mainPage') === 'Main Page' ? 'Playlists' : 'Playlist'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCreating(!isCreating)}
                      aria-label={t('mainPage') === 'Main Page' ? 'Create playlist' : 'Buat playlist'}
                      className="min-w-11 min-h-11 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface transition-colors flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isCreating && (
                    <form onSubmit={handleCreatePlaylist} className="px-1 py-1">
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder={t('mainPage') === 'Main Page' ? 'Playlist name...' : 'Nama playlist...'}
                        autoFocus
                        autoComplete="off"
                        autoCapitalize="words"
                        spellCheck={false}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-accent/40 text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
                      />
                    </form>
                  )}

                  <div className="space-y-0.5">
                    {playlists.length > 0 ? (
                      playlists.map((pl) => (
                        <AppLink
                          key={pl.id}
                          href={`/playlist?id=${pl.id}`}
                          onClick={handleNavigate}
                          className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs transition-colors truncate ${
                            activePlaylistId === pl.id
                              ? 'bg-surface text-accent font-semibold'
                              : 'text-text-secondary hover:text-text-primary hover:bg-surface/50'
                          }`}
                        >
                          <Music className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          <span className="truncate">{pl.name}</span>
                        </AppLink>
                      ))
                    ) : (
                      <p className="px-3.5 py-2 text-[11px] text-text-muted italic">
                        {t('mainPage') === 'Main Page' ? 'No playlists yet' : 'Belum ada playlist'}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                /* Collapsed Playlists Indicator */
                <NavItem
                  href="/library?tab=playlists"
                  active={pathname === '/library' && activeLibraryTab === 'playlists'}
                  icon={ListMusic}
                  label={t('mainPage') === 'Main Page' ? 'Playlists' : 'Playlist'}
                  isExpanded={false}
                  onNavigate={handleNavigate}
                />
              )}
            </div>
          </div>
        </div>

        {/* Restored Info & Support Button (Accessible in both Collapsed and Expanded states) */}
        <div className="p-2.5 border-t border-border-subtle bg-sidebar/80">
          <AppLink
            href="/info"
            id="nav-info"
            aria-label={t('aboutSupport')}
            popoverTarget="tooltip-info"
            style={{ anchorName: '--nav-info' as any }}
            onClick={handleNavigate}
            className={`group relative flex items-center ${
              isExpanded ? 'gap-3 px-3 py-2' : 'justify-center p-2.5'
            } rounded-xl text-xs font-medium transition-colors ${
              pathname === '/info'
                ? 'bg-surface border border-border-subtle text-accent font-semibold shadow-sm ring-1 ring-accent/25'
                : 'text-text-secondary hover:text-text-primary hover:bg-surface/70 border border-transparent hover:border-border-subtle'
            }`}
          >
            <Info
              className={`w-4 h-4 flex-shrink-0 transition-colors ${
                pathname === '/info' ? 'text-accent' : 'text-text-muted group-hover:text-text-primary'
              }`}
            />
            {isExpanded && (
              <div className="flex-1 min-w-0 flex items-center justify-between">
                <span className="truncate font-semibold">{t('aboutSupport')}</span>
                <span className="text-[10px] text-text-muted font-mono">v3.0</span>
              </div>
            )}
            {!isExpanded && (
              <div
                id="tooltip-info"
                popover="hint"
                style={{
                  positionAnchor: '--nav-info',
                  position: 'absolute',
                  insetArea: 'right',
                }}
                className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-border-subtle text-text-primary text-xs font-semibold whitespace-nowrap z-50 shadow-xl"
              >
                {t('aboutSupport')}
              </div>
            )}
          </AppLink>
        </div>
      </aside>
    </div>
  );
}

