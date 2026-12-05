'use client';

import { useState } from 'react';
import { BookmarkCheck, BookmarkPlus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { useAuthStore } from '@/store/useAuthStore';

export interface AlbumLibraryItem {
  id: string;
  title: string;
  artist: string;
  thumbnail: string;
  year?: string;
}

interface SaveAlbumButtonProps {
  album: AlbumLibraryItem;
  className?: string;
  variant?: 'icon' | 'button';
}

export default function SaveAlbumButton({
  album,
  className = '',
  variant = 'icon',
}: SaveAlbumButtonProps) {
  const userId = useAuthStore((s) => s.user?.id || 'guest');
  const recordId = `${userId}:${album.id}`;
  const savedAlbum = useLiveQuery(() => db.savedAlbums.get(recordId), [recordId], null);
  const [error, setError] = useState('');
  const isSaved = Boolean(savedAlbum);

  const handleToggle = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setError('');
    try {
      if (isSaved) {
        await db.savedAlbums.delete(recordId);
      } else {
        await db.savedAlbums.put({
          id: recordId,
          albumId: album.id,
          title: album.title,
          artist: album.artist,
          thumbnail: album.thumbnail,
          year: album.year,
          savedAt: Date.now(),
          userId,
        });
      }
    } catch (caughtError) {
      console.error('Failed to update saved albums:', caughtError);
      setError('Could not update My Library.');
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isSaved ? `Remove ${album.title} from My Library` : `Save ${album.title} to My Library`}
        aria-pressed={isSaved}
        className={
          variant === 'button'
            ? 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface hover:bg-surface-hover border border-border-subtle text-text-primary text-xs font-semibold transition-colors'
            : 'w-10 h-10 rounded-full bg-canvas/85 backdrop-blur-md border border-border-subtle text-text-primary hover:text-accent hover:border-accent/50 transition-colors flex items-center justify-center'
        }
      >
        {isSaved ? <BookmarkCheck className="w-4 h-4 text-accent" /> : <BookmarkPlus className="w-4 h-4" />}
        {variant === 'button' && <span>{isSaved ? 'In My Library' : 'Save album'}</span>}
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
