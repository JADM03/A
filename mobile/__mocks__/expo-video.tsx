// Jest mock for expo-video (picked up automatically because it sits next to node_modules).
// Every useVideoPlayer instance creates a new fake player registered in `players`.
import { Component, useEffect, useState } from 'react';
import { View, type ViewProps } from 'react-native';

type Listener = (payload?: any) => void;
type Status = 'idle' | 'loading' | 'readyToPlay' | 'error';

export class FakePlayer {
  loop = false;
  muted = false;
  // Models iOS: AVPlayer starts playing whenever a non-zero rate is set.
  private _rate = 1;
  get playbackRate() { return this._rate; }
  set playbackRate(value: number) { this._rate = value; this.playing = true; }
  currentTime = 0;
  duration = 0;
  timeUpdateEventInterval = 0;
  status: Status = 'idle';
  playing = false;
  play = jest.fn(() => { this.playing = true; });
  pause = jest.fn(() => { this.playing = false; });
  release = jest.fn();
  private listeners = new Map<string, Set<Listener>>();
  constructor(public source: unknown) {}
  addListener = jest.fn((event: string, fn: Listener) => {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(fn);
    return { remove: () => { this.listeners.get(event)?.delete(fn); } };
  });
  emit(event: string, payload?: unknown) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }
  setStatus(status: Status) {
    const oldStatus = this.status;
    this.status = status;
    this.emit('statusChange', { status, oldStatus, ...(status === 'error' ? { error: { message: 'fake error' } } : {}) });
  }
}

export const players: FakePlayer[] = [];

export function resetPlayers() {
  players.length = 0;
  videoViews.length = 0;
}

/** Emits a status change on the given player (default: the most recently created one). */
export function emitStatus(status: Status, player: FakePlayer | undefined = players[players.length - 1]) {
  player?.setStatus(status);
}

export function useVideoPlayer(source: unknown, setup?: (player: FakePlayer) => void): FakePlayer {
  const [player] = useState(() => {
    const p = new FakePlayer(source);
    players.push(p);
    setup?.(p);
    return p;
  });
  useEffect(() => () => player.release(), [player]);
  return player;
}

/** Every mounted VideoView, so tests can reach its imperative methods. */
export const videoViews: VideoView[] = [];

export class VideoView extends Component<ViewProps & { player: FakePlayer; [key: string]: unknown }> {
  enterFullscreen = jest.fn(async () => {});
  exitFullscreen = jest.fn(async () => {});
  componentDidMount() { videoViews.push(this); }
  componentWillUnmount() { const i = videoViews.indexOf(this); if (i >= 0) videoViews.splice(i, 1); }
  render() { return <View testID="video-view" {...this.props} />; }
}
