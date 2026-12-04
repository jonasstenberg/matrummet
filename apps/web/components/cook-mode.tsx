import { MarkAsCookedButton } from "@/components/mark-as-cooked-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCookTimers } from "@/lib/hooks/use-cook-timers";
import { useWakeLock } from "@/lib/hooks/use-wake-lock";
import {
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  Timer,
  X,
} from "@/lib/icons";
import { scaleQuantity } from "@/lib/quantity-utils";
import type { Recipe } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  buildCookSteps,
  formatClock,
  isDone,
  remainingMs,
  type CookTimer,
} from "@matrummet/cook-mode";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useMemo, useRef, useState } from "react";

interface CookModeProps {
  recipe: Recipe;
  scaleFactor?: number;
}

const SWIPE_DISTANCE = 60;

export function CookModeButton({ recipe, scaleFactor = 1 }: CookModeProps) {
  const [open, setOpen] = useState(false);

  if (!recipe.instructions || recipe.instructions.length === 0) return null;

  return (
    <>
      <Button
        size="lg"
        className="h-12 w-full rounded-full text-base sm:w-auto sm:px-10"
        onClick={() => setOpen(true)}
      >
        <ChefHat className="mr-2 h-5 w-5" />
        Laga
      </Button>
      {open && (
        <CookMode
          recipe={recipe}
          scaleFactor={scaleFactor}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function CookMode({
  recipe,
  scaleFactor = 1,
  onClose,
}: CookModeProps & { onClose: () => void }) {
  const steps = useMemo(
    () =>
      buildCookSteps(
        recipe.instructions,
        recipe.instruction_groups,
        scaleFactor
      ),
    [recipe.instructions, recipe.instruction_groups, scaleFactor]
  );
  // index === steps.length is the "all done" screen
  const [index, setIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const {
    timers,
    now,
    pendingCount,
    start,
    toggle,
    remove,
    clear,
    unlockAudio,
  } = useCookTimers(recipe.id);

  useWakeLock(true);

  const finished = index >= steps.length;
  const step = finished ? null : steps[index];

  const go = (delta: number) => {
    unlockAudio();
    setIndex((current) =>
      Math.min(steps.length, Math.max(0, current + delta))
    );
  };

  const requestClose = () => {
    if (pendingCount > 0) {
      setConfirmLeave(true);
    } else {
      clear();
      onClose();
    }
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    const from = touchStart.current;
    touchStart.current = null;
    // Portalled dialogs bubble through the React tree; ignore their events.
    if (!from || !event.currentTarget.contains(event.target as Node)) return;
    const dx = event.changedTouches[0].clientX - from.x;
    const dy = event.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) {
      return;
    }
    go(dx < 0 ? 1 : -1);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (event.key === "ArrowRight") go(1);
    if (event.key === "ArrowLeft") go(-1);
  };

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onKeyDown={handleKeyDown}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">
            Laga {recipe.name}
          </DialogPrimitive.Title>

          <header className="mx-auto flex w-full max-w-2xl items-center gap-4 px-5 pt-5">
            <div
              role="progressbar"
              aria-label="Steg"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={Math.min(index + 1, steps.length)}
              className="flex flex-1 gap-1.5"
            >
              {steps.map((s, i) => (
                <span
                  key={s.id}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors",
                    i <= index ? "bg-primary" : "bg-border"
                  )}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full bg-card"
              aria-label="Lämna matlagningsläget"
              onClick={requestClose}
            >
              <X className="h-5 w-5" />
            </Button>
          </header>

          <main
            className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-5 py-8"
            onTouchStart={(event) => {
              touchStart.current = {
                x: event.touches[0].clientX,
                y: event.touches[0].clientY,
              };
            }}
            onTouchEnd={handleTouchEnd}
          >
            <div aria-live="polite">
              {step ? (
                <>
                  <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Steg {step.number} av {steps.length}
                    {step.groupName && (
                      <span className="text-primary"> · {step.groupName}</span>
                    )}
                  </p>
                  <p className="font-heading text-2xl leading-relaxed sm:text-3xl sm:leading-relaxed">
                    {step.segments.map((segment, i) =>
                      segment.highlighted ? (
                        <span key={i} className="text-primary">
                          {segment.text}
                        </span>
                      ) : (
                        segment.text
                      )
                    )}
                  </p>
                </>
              ) : (
                <div className="space-y-3 pt-10 text-center">
                  <ChefHat className="mx-auto h-12 w-12 text-primary" />
                  <p className="font-heading text-3xl">Smaklig måltid!</p>
                  <p className="text-muted-foreground">Alla steg är klara.</p>
                </div>
              )}
            </div>

            {step && step.timers.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {step.timers
                  .filter((t) => !timers.some((active) => active.id === t.id))
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => start(t.id, t.label, t.seconds)}
                      aria-label={`Starta timer: ${t.label}, ${formatClock(t.seconds)}`}
                      className="flex min-h-11 items-center gap-2 rounded-full bg-primary/10 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
                    >
                      <Timer className="h-4 w-4" />
                      {t.label} · {formatClock(t.seconds)}
                    </button>
                  ))}
              </div>
            )}

            {finished && (
              <div className="mt-8 flex justify-center">
                <MarkAsCookedButton recipe={recipe} />
              </div>
            )}
          </main>

          <footer className="mx-auto w-full max-w-2xl space-y-3 px-5 pb-5">
            {step && (
              <IngredientsPanel
                recipe={recipe}
                scaleFactor={scaleFactor}
                stepIngredients={step.ingredients}
                expanded={showIngredients}
                onToggle={() => setShowIngredients((v) => !v)}
              />
            )}

            {timers.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Timrar">
                {timers.map((timer) => (
                  <TimerPill
                    key={timer.id}
                    timer={timer}
                    now={now}
                    onToggle={() => toggle(timer.id)}
                    onRemove={() => remove(timer.id)}
                  />
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between gap-3">
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-full"
                disabled={index === 0}
                onClick={() => go(-1)}
              >
                <ChevronLeft className="mr-1 h-5 w-5" />
                Tillbaka
              </Button>
              <Button
                size="lg"
                className="h-12 rounded-full px-8"
                onClick={() => (finished ? requestClose() : go(1))}
              >
                {finished
                  ? "Stäng"
                  : index === steps.length - 1
                    ? "Klar"
                    : "Nästa steg"}
                {!finished && <ChevronRight className="ml-1 h-5 w-5" />}
              </Button>
            </div>
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>

      <Dialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lämna matlagningsläget?</DialogTitle>
            <DialogDescription>
              {pendingCount === 1
                ? "1 timer är fortfarande igång."
                : `${pendingCount} timrar är fortfarande igång.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmLeave(false)}>
              Stanna kvar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                clear();
                onClose();
              }}
            >
              Stoppa timrarna och lämna
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DialogPrimitive.Root>
  );
}

interface IngredientsPanelProps {
  recipe: Recipe;
  scaleFactor: number;
  stepIngredients: { id: string; label: string }[];
  expanded: boolean;
  onToggle: () => void;
}

function IngredientsPanel({
  recipe,
  scaleFactor,
  stepIngredients,
  expanded,
  onToggle,
}: IngredientsPanelProps) {
  if (!recipe.ingredients || recipe.ingredients.length === 0) return null;
  const Chevron = expanded ? ChevronDown : ChevronUp;

  return (
    <section className="rounded-2xl border bg-card shadow-card">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block font-semibold">Ingredienser</span>
          {!expanded && stepIngredients.length > 0 && (
            <span className="line-clamp-2 text-sm text-primary">
              {stepIngredients.map((i) => i.label).join(" · ")}
            </span>
          )}
        </span>
        <Chevron className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>
      {expanded && (
        <ul className="max-h-[35vh] divide-y overflow-y-auto border-t px-4">
          {recipe.ingredients.map((ingredient, i) => {
            const used = stepIngredients.some((s) => s.id === ingredient.id);
            return (
              <li
                key={ingredient.id ?? i}
                className={cn(
                  "flex gap-4 py-2 text-sm",
                  used && "font-medium text-primary"
                )}
              >
                <span className="w-20 shrink-0">
                  {[
                    ingredient.quantity
                      ? scaleQuantity(ingredient.quantity, scaleFactor)
                      : null,
                    ingredient.measurement,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </span>
                <span>
                  {ingredient.name}
                  {ingredient.form && (
                    <span className="text-muted-foreground">
                      , {ingredient.form}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

interface TimerPillProps {
  timer: CookTimer;
  now: number;
  onToggle: () => void;
  onRemove: () => void;
}

function TimerPill({ timer, now, onToggle, onRemove }: TimerPillProps) {
  const done = isDone(timer, now);
  const paused = timer.endsAt === null;
  const Icon = done ? Timer : paused ? Play : Pause;

  return (
    <li
      className={cn(
        "flex items-center rounded-full border bg-card",
        done && "animate-pulse border-primary bg-primary text-primary-foreground"
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        disabled={done}
        aria-label={
          done
            ? `${timer.label} är klar`
            : `${paused ? "Fortsätt" : "Pausa"} timer: ${timer.label}`
        }
        className="flex min-h-11 items-center gap-2 pl-4 pr-1 text-sm"
      >
        <Icon className="h-4 w-4" />
        <span className="font-semibold tabular-nums">
          {done ? "Klar!" : formatClock(Math.ceil(remainingMs(timer, now) / 1000))}
        </span>
        <span>{timer.label}</span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Ta bort timer: ${timer.label}`}
        className="flex h-11 w-11 items-center justify-center rounded-full"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}
