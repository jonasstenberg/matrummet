/**
 * Timer state is stored as an absolute end time, so it stays correct when the
 * app is throttled, reloaded or sent to the background.
 */
export interface CookTimer {
  id: string;
  label: string;
  durationMs: number;
  /** Epoch ms when a running timer ends; null while paused. */
  endsAt: number | null;
  /** Time left when paused. */
  remainingMs: number;
  /** True once the alarm has been triggered. */
  alerted: boolean;
}

export type CookTimerAction =
  | { type: "start"; id: string; label: string; seconds: number; now: number }
  | { type: "toggle"; id: string; now: number }
  | { type: "remove"; id: string }
  | { type: "markAlerted"; ids: string[] }
  | { type: "restore"; timers: CookTimer[] }
  | { type: "clear" };

export function remainingMs(timer: CookTimer, now: number): number {
  return timer.endsAt === null
    ? timer.remainingMs
    : Math.max(0, timer.endsAt - now);
}

export function isDone(timer: CookTimer, now: number): boolean {
  return remainingMs(timer, now) === 0;
}

/** Running or paused, i.e. not yet finished. */
export function isPending(timer: CookTimer, now: number): boolean {
  return !isDone(timer, now);
}

export function dueTimers(timers: CookTimer[], now: number): CookTimer[] {
  return timers.filter((timer) => !timer.alerted && isDone(timer, now));
}

export function timersReducer(
  timers: CookTimer[],
  action: CookTimerAction
): CookTimer[] {
  switch (action.type) {
    case "start": {
      const durationMs = action.seconds * 1000;
      const timer: CookTimer = {
        id: action.id,
        label: action.label,
        durationMs,
        endsAt: action.now + durationMs,
        remainingMs: durationMs,
        alerted: false,
      };
      return [...timers.filter((t) => t.id !== action.id), timer];
    }
    case "toggle":
      return timers.map((timer) => {
        if (timer.id !== action.id || isDone(timer, action.now)) return timer;
        return timer.endsAt === null
          ? { ...timer, endsAt: action.now + timer.remainingMs }
          : {
              ...timer,
              endsAt: null,
              remainingMs: remainingMs(timer, action.now),
            };
      });
    case "remove":
      return timers.filter((timer) => timer.id !== action.id);
    case "markAlerted":
      return timers.map((timer) =>
        action.ids.includes(timer.id) ? { ...timer, alerted: true } : timer
      );
    case "restore":
      return action.timers;
    case "clear":
      return [];
  }
}
