'use client';

import { useState } from 'react';
import { UserCheck, UserPlus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { useAuthStore } from '@/store/useAuthStore';

interface FollowArtistButtonProps {
  artistId: string;
  name: string;
  thumbnail: string;
  className?: string;
  variant?: 'icon' | 'button';
}

export default function FollowArtistButton({
  artistId,
  name,
  thumbnail,
  className = '',
  variant = 'button',
}: FollowArtistButtonProps) {
  const userId = useAuthStore((s) => s.user?.id || 'guest');
  const recordId = `${userId}:${artistId}`;
  const followedArtist = useLiveQuery(() => db.followedArtists.get(recordId), [recordId], null);
  const [error, setError] = useState('');
  const isFollowing = Boolean(followedArtist);

  const handleToggle = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setError('');
    try {
      if (isFollowing) {
        await db.followedArtists.delete(recordId);
      } else {
        await db.followedArtists.put({
          id: recordId,
          artistId,
          name,
          thumbnail,
          followedAt: Date.now(),
          userId,
        });
      }
    } catch (caughtError) {
      console.error('Failed to update followed artists:', caughtError);
      setError('Could not update My Library.');
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isFollowing ? `Unfollow ${name}` : `Follow ${name}`}
        aria-pressed={isFollowing}
        className={
          variant === 'button'
            ? 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface hover:bg-surface-hover border border-border-subtle text-text-primary text-xs font-semibold transition-colors'
            : 'w-10 h-10 rounded-full bg-canvas/85 backdrop-blur-md border border-border-subtle text-text-primary hover:text-accent hover:border-accent/50 transition-colors flex items-center justify-center'
        }
      >
        {isFollowing ? <UserCheck className="w-4 h-4 text-accent" /> : <UserPlus className="w-4 h-4" />}
        {variant === 'button' && <span>{isFollowing ? 'Following' : 'Follow artist'}</span>}
      </button>
      {error && (
        <span
          role="alert"
          className="absolute right-0 top-full z-30 mt-1 whitespace-nowrap rounded-lg border border-border-subtle bg-sidebar px-2.5 py-1.5 text-[10px] text-text-primary shadow-xl"
        >
          {error}
        </span>
      )}
    </div>
  );
}
