import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface RoomMember {
  id: string;
  name: string;
  username?: string;
  avatar_url?: string;
  isHost?: boolean;
}

export interface RoomState {
  id: string;
  name: string;
  hostName: string;
  hostId: string;
  hostAvatar?: string;
  members: RoomMember[];
  currentTrack: any | null;
  isPlaying: boolean;
  seekTime: number;
  updatedAt: number;
}

// In-memory global rooms store
const rooms = new Map<string, RoomState>();
const MAX_MEMBERS = 50;
const ROOM_CODE_RE = /^[A-Za-z0-9_-]{4,32}$/;

function asText(value: unknown, max: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return (trimmed || fallback).slice(0, max);
}

function createRoomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `room_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `room_${Math.random().toString(36).slice(2, 14)}`;
}

function sanitizeTrack(track: unknown): Record<string, unknown> | null {
  if (!track || typeof track !== 'object') return null;
  const t = track as Record<string, unknown>;
  const id = asText(t.id, 120);
  if (!id) return null;
  return {
    id,
    title: asText(t.title, 200),
    artist: asText(t.artist, 200),
    album: asText(t.album, 200),
    duration: typeof t.duration === 'number' && Number.isFinite(t.duration) ? Math.max(0, Math.floor(t.duration)) : 0,
    coverArt: asText(t.coverArt, 1000),
  };
}

async function resolveCaller(req: NextRequest, fallbackUser: unknown) {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData?.user) {
      return { error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) as NextResponse };
    }
    const meta = (authData.user.user_metadata || {}) as Record<string, unknown>;
    return {
      caller: {
        id: authData.user.id,
        name: asText(meta.display_name || meta.name || meta.full_name, 60, 'Orbit Listener'),
        username: asText(meta.username, 40, 'listener'),
        avatar: asText(meta.avatar_url || meta.picture, 500, ''),
      },
    };
  }

  const user = (fallbackUser && typeof fallbackUser === 'object' ? (fallbackUser as Record<string, unknown>) : {}) as Record<string, unknown>;
  return {
    caller: {
      id: asText(user.id, 80, `guest_${Date.now()}`),
      name: asText(user.display_name || user.username, 60, 'Orbit Listener'),
      username: asText(user.username, 40, 'listener'),
      avatar: asText(user.avatar_url, 500, ''),
    },
  };
}

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(`room:${getClientIp(req)}`, 120, 60_000);
  if (!rate.ok) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code')?.trim();

  if (!code || !ROOM_CODE_RE.test(code)) {
    return NextResponse.json({ error: 'Valid room code is required' }, { status: 400 });
  }

  const room = rooms.get(code);
  if (!room) {
    return NextResponse.json({ error: 'Room not found' }, { status: 404 });
  }

  return NextResponse.json(room);
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(`room:${getClientIp(req)}`, 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } });
  }
  try {
    const body = await req.json();
    const { action, roomName, user, track, isPlaying, seekTime } = body ?? {};
    const code = asText(body?.code, 32);

    const identity = await resolveCaller(req, user);
    if ('error' in identity) return identity.error;
    const { id: callerId, name: callerName, username: callerUsername, avatar: callerAvatar } = identity.caller;
    const safeTrack = track === undefined ? undefined : sanitizeTrack(track);

    // Action 1: Create room
    if (action === 'create') {
      const roomId = createRoomId();
      const newRoom: RoomState = {
        id: roomId,
        name: asText(roomName, 80, `${callerName}’s Lounge`),
        hostName: callerName,
        hostId: callerId,
        hostAvatar: callerAvatar,
        members: [
          {
            id: callerId,
            name: callerName,
            username: callerUsername,
            avatar_url: callerAvatar,
            isHost: true,
          },
        ],
        currentTrack: safeTrack ?? null,
        isPlaying: Boolean(isPlaying),
        seekTime: typeof seekTime === 'number' && Number.isFinite(seekTime) ? Math.max(0, seekTime) : 0,
        updatedAt: Date.now(),
      };
      rooms.set(roomId, newRoom);
      return NextResponse.json(newRoom);
    }

    // Action 2: Join room
    if (action === 'join') {
      if (!code || !ROOM_CODE_RE.test(code)) {
        return NextResponse.json({ error: 'Valid room code is required' }, { status: 400 });
      }

      const existingRoom = rooms.get(code);
      if (!existingRoom) {
        // If room with this code does not exist yet, initialize it with this user as Host!
        const autoRoom: RoomState = {
          id: code,
          name: `Room #${code}`,
          hostName: callerName,
          hostId: callerId,
          hostAvatar: callerAvatar,
          members: [
            {
              id: callerId,
              name: callerName,
              username: callerUsername,
              avatar_url: callerAvatar,
              isHost: true,
            },
          ],
          currentTrack: safeTrack ?? null,
          isPlaying: true,
          seekTime: 0,
          updatedAt: Date.now(),
        };
        rooms.set(code, autoRoom);
        return NextResponse.json(autoRoom);
      }

      // Add or update joining user in room members
      const existingIdx = existingRoom.members.findIndex((m) => m.id === callerId);
      if (existingIdx >= 0) {
        existingRoom.members[existingIdx].name = callerName;
        existingRoom.members[existingIdx].avatar_url = callerAvatar;
        existingRoom.members[existingIdx].username = callerUsername;
      } else if (existingRoom.members.length < MAX_MEMBERS) {
        existingRoom.members.push({
          id: callerId,
          name: callerName,
          username: callerUsername,
          avatar_url: callerAvatar,
          isHost: callerId === existingRoom.hostId,
        });
      }

      existingRoom.updatedAt = Date.now();
      return NextResponse.json(existingRoom);
    }

    // Action 3: Sync playback from Host
    if (action === 'sync') {
      if (!code || !ROOM_CODE_RE.test(code)) {
        return NextResponse.json({ error: 'Valid room code is required' }, { status: 400 });
      }
      const room = rooms.get(code);
      if (!room) {
        return NextResponse.json({ error: 'Room not found' }, { status: 404 });
      }
      if (callerId !== room.hostId) {
        return NextResponse.json({ error: 'Only the host can sync playback' }, { status: 403 });
      }

      if (track !== undefined) room.currentTrack = safeTrack ?? null;
      if (typeof isPlaying === 'boolean') room.isPlaying = isPlaying;
      if (typeof seekTime === 'number' && Number.isFinite(seekTime)) room.seekTime = Math.max(0, seekTime);
      room.updatedAt = Date.now();

      return NextResponse.json(room);
    }

    // Action 4: Leave room
    if (action === 'leave') {
      if (!code || !ROOM_CODE_RE.test(code)) {
        return NextResponse.json({ error: 'Valid room code is required' }, { status: 400 });
      }
      const room = rooms.get(code);
      if (room) {
        room.members = room.members.filter((m) => m.id !== callerId);
        room.updatedAt = Date.now();
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Invalid room request' }, { status: 400 });
  }
}
