import {
  dueTimers,
  isPending,
  timersReducer,
  type CookTimer,
} from "@matrummet/cook-mode";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";

// Timers that finished long ago are not worth restoring (or ringing for).
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const storageKey = (recipeId: string) => `recipe-${recipeId}-timers`;

function isCookTimer(value: unknown): value is CookTimer {
  if (typeof value !== "object" || value === null) return false;
  const t = value as Record<string, unknown>;
  return (
    typeof t.id === "string" &&
    typeof t.label === "string" &&
    typeof t.durationMs === "number" &&
    (t.endsAt === null || typeof t.endsAt === "number") &&
    typeof t.remainingMs === "number" &&
    typeof t.alerted === "boolean"
  );
}

function loadTimers(recipeId: string, now: number): CookTimer[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey(recipeId)) ?? "[]"
    );
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isCookTimer)
      .filter((t) => t.endsAt === null || now - t.endsAt < MAX_AGE_MS);
  } catch {
    return [];
  }
}

function playAlarm(context: AudioContext | null) {
  if (context) {
    for (let i = 0; i < 6; i++) {
      const at = context.currentTime + i * 0.35;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = i % 2 === 0 ? 880 : 1175;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.32);
    }
  }
  navigator.vibrate?.([300, 150, 300, 150, 300]);
}

/**
 * Cook mode timers for one recipe. Mount only while cook mode is open: state is
 * read from localStorage on mount, so a reload does not lose running timers.
 */
export function useCookTimers(recipeId: string) {
  const [now, setNow] = useState(() => Date.now());
  const [timers, dispatch] = useReducer(timersReducer, recipeId, (id) =>
    loadTimers(id, Date.now())
  );
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      if (timers.length > 0) {
        localStorage.setItem(storageKey(recipeId), JSON.stringify(timers));
      } else {
        localStorage.removeItem(storageKey(recipeId));
      }
    } catch {
      // Storage unavailable: timers still work until the page is closed
    }
  }, [recipeId, timers]);

  useEffect(() => {
    if (timers.length === 0) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      const due = dueTimers(timers, current);
      if (due.length > 0) {
        playAlarm(audioRef.current);
        dispatch({ type: "markAlerted", ids: due.map((t) => t.id) });
      }
    };
    const interval = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [timers]);

  useEffect(
    () => () => {
      void audioRef.current?.close().catch(() => undefined);
      audioRef.current = null;
    },
    []
  );

  // Browsers only allow sound after a user gesture, so unlock on interaction.
  const unlockAudio = useCallback(() => {
    if (typeof AudioContext === "undefined") return;
    audioRef.current ??= new AudioContext();
    void audioRef.current.resume().catch(() => undefined);
  }, []);

  const start = useCallback(
    (id: string, label: string, seconds: number) => {
      unlockAudio();
      const current = Date.now();
      setNow(current);
      dispatch({ type: "start", id, label, seconds, now: current });
    },
    [unlockAudio]
  );

  const toggle = useCallback(
    (id: string) => {
      unlockAudio();
      const current = Date.now();
      setNow(current);
      dispatch({ type: "toggle", id, now: current });
    },
    [unlockAudio]
  );

  const remove = useCallback((id: string) => dispatch({ type: "remove", id }), []);
  const clear = useCallback(() => {
    dispatch({ type: "clear" });
    // Cook mode unmounts right after clearing, before the save effect runs.
    try {
      localStorage.removeItem(storageKey(recipeId));
    } catch {
      // Storage unavailable: nothing was saved
    }
  }, [recipeId]);

  return {
    timers,
    now,
    pendingCount: timers.filter((t) => isPending(t, now)).length,
    start,
    toggle,
    remove,
    clear,
    unlockAudio,
  };
}
