"use client";

import { useRef, useState, useTransition } from "react";
import { quickAddEntry, removeEntry } from "@/app/actions";
import { Icon } from "@/components/icons";
import { fmt } from "@/lib/nutrition";

export type QuickPick = { foodId: number; name: string; grams: number; kcal: number };

const UNDO_MS = 5000;

/**
 * A small horizontal row of the foods eaten most often at this meal. One tap logs the food
 * with the amount used last time, without leaving the page; the add can be undone.
 */
export function QuickPicks({ picks, day, meal, mealLabel }: { picks: QuickPick[]; day: string; meal: string; mealLabel: string }) {
  const [added, setAdded] = useState<{ id: number; foodId: number; name: string } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const add = (p: QuickPick) => {
    if (busy !== null) return;
    setBusy(p.foodId);
    setError(null);
    navigator.vibrate?.(15);
    startTransition(async () => {
      const res = await quickAddEntry({ foodId: p.foodId, day, meal, grams: p.grams });
      setBusy(null);
      if ("error" in res) return setError(res.error ?? "Das hat nicht geklappt.");
      if (timer.current) clearTimeout(timer.current);
      setAdded({ id: res.id, foodId: p.foodId, name: p.name });
      timer.current = setTimeout(() => setAdded(null), UNDO_MS);
    });
  };

  const undo = () => {
    if (!added) return;
    if (timer.current) clearTimeout(timer.current);
    const { id } = added;
    setAdded(null);
    startTransition(() => removeEntry(id));
  };

  return (
    <section className="space-y-2" aria-label="Schnell hinzufügen">
      <h2 className="text-label muted">Schnell hinzufügen</h2>
      <ul className="-mx-gutter flex gap-2 overflow-x-auto px-gutter py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {picks.map((p) => (
          <li key={p.foodId} className="shrink-0">
            <button
              type="button"
              onClick={() => add(p)}
              disabled={busy !== null}
              aria-label={`${p.name}, ${fmt(p.grams)} g, zu ${mealLabel} hinzufügen`}
              className="flex h-12 max-w-56 items-center gap-2 rounded-full border border-border bg-surface py-1 pl-1.5 pr-4 text-left shadow-card transition-transform active:scale-[0.96] disabled:opacity-70"
            >
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Icon name={added?.foodId === p.foodId ? "check" : "add"} size={18} className={busy === p.foodId ? "animate-pulse" : undefined} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-label font-semibold">{p.name}</span>
                <span className="block text-caption tabular-nums muted">
                  {fmt(p.grams)} g · {fmt(p.kcal)} kcal
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {added && (
        <p className="card flex animate-enter items-center justify-between gap-3 py-3 text-label" role="status">
          <span className="min-w-0 truncate">
            <Icon name="check" size={16} className="mr-1.5 inline text-primary" />
            „{added.name}“ hinzugefügt
          </span>
          <button type="button" className="shrink-0 font-semibold text-primary" onClick={undo}>
            Rückgängig
          </button>
        </p>
      )}
      {error && (
        <p className="text-caption text-danger" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
