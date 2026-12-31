import { useSyncExternalStore } from "react";

/** How far the contact lookup is. One runs at a time, and it keeps going when you change pages. */
export interface Run { done: number; of: number }
let at: Run | null = null, ask: ((first?: string) => void) | null = null, halt: (() => void) | null = null;
const subs = new Set<() => void>();
const on = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const setRun = (r: Run | null) => { at = r; subs.forEach((f) => f()); };
export const useRun = () => useSyncExternalStore(on, () => at);
export const hostRun = (start: typeof ask, stop: typeof halt) => { ask = start; halt = stop; };
/** Looks for contacts. Pressing it is a yes to the places it asks. `first` is the company to begin with. */
export const startRun = (first?: string) => ask?.(first);
export const stopRun = () => halt?.();
