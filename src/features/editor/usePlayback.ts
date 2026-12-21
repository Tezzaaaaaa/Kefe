import * as React from 'react';
import type { CompositionClock } from '@/engine/audio';
import { TimerClock } from '@/engine/audio';

export interface PlaybackState {
  playing: boolean;
  time: number;
  duration: number;
  loop: boolean;
  volume: number;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  restart: () => void;
  setLoop: (loop: boolean) => void;
  setVolume: (volume: number) => void;
}

/**
 * React-facing playback state. The clock remains the source of truth; this hook
 * samples it for UI display and mirrors transport intent.
 */
export function usePlayback(clock: CompositionClock): PlaybackState {
  const [playing, setPlaying] = React.useState(false);
  const [time, setTime] = React.useState(0);
  const [duration, setDuration] = React.useState(clock.duration);
  const [loop, setLoop] = React.useState(false);
  const [volume, setVolumeState] = React.useState(0.9);
  const loopRef = React.useRef(loop);
  loopRef.current = loop;

  // A new clock means new media: reset the transport.
  React.useEffect(() => {
    setPlaying(false);
    setTime(0);
    setDuration(clock.duration);
    return () => {
      clock.pause();
    };
  }, [clock]);

  React.useEffect(() => {
    return clock.onEnded(() => {
      if (loopRef.current) {
        clock.seek(0);
        void clock.play();
        setTime(0);
        setPlaying(true);
        return;
      }
      setPlaying(false);
      setTime(clock.time());
    });
  }, [clock]);

  React.useEffect(() => {
    clock.setVolume(volume);
  }, [clock, volume]);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setTime(clock.time());
      if (clock.duration !== duration) setDuration(clock.duration);
      if (clock instanceof TimerClock && clock.isPlaying() && clock.time() >= clock.duration - 0.001) {
        clock.notifyEnded();
      }
      if (playing !== clock.isPlaying()) setPlaying(clock.isPlaying());
    }, 80);
    return () => clearInterval(timer);
  }, [clock, duration, playing]);

  const play = React.useCallback(() => {
    void clock.play().then(() => setPlaying(true));
  }, [clock]);

  const pause = React.useCallback(() => {
    clock.pause();
    setPlaying(false);
    setTime(clock.time());
  }, [clock]);

  const toggle = React.useCallback(() => {
    if (clock.isPlaying()) pause();
    else play();
  }, [clock, pause, play]);

  const seek = React.useCallback(
    (seconds: number) => {
      clock.seek(seconds);
      setTime(clock.time());
    },
    [clock],
  );

  const restart = React.useCallback(() => {
    clock.seek(0);
    setTime(0);
  }, [clock]);

  const setVolume = React.useCallback((next: number) => {
    setVolumeState(next);
  }, []);

  return {
    playing,
    time,
    duration,
    loop,
    volume,
    toggle,
    play,
    pause,
    seek,
    restart,
    setLoop,
    setVolume,
  };
}
