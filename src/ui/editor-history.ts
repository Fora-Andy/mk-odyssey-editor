import { useCallback, useRef, useState } from 'react';

export const DRAFT_HISTORY_LIMIT = 50;

export interface DraftUpdate<T> {
  value: T;
  changed: boolean;
}

/**
 * Draft snapshots for Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y).
 * Only `update()` adds history; selecting/creating/importing a record uses `replace()` and
 * deliberately clears the stack so undo can never jump between records.
 */
export class DraftHistory<T> {
  private present: T;
  private readonly past: T[] = [];
  private readonly future: T[] = [];

  constructor(
    initial: T,
    private readonly clone: (value: T) => T,
  ) {
    this.present = clone(initial);
  }

  get current(): T {
    return this.present;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  update(mutate: (draft: T) => void): DraftUpdate<T> {
    const previous = this.present;
    const next = this.clone(previous);
    mutate(next);
    if (JSON.stringify(previous) === JSON.stringify(next)) {
      return { value: previous, changed: false };
    }
    this.past.push(previous);
    if (this.past.length > DRAFT_HISTORY_LIMIT) this.past.shift();
    this.future.length = 0;
    this.present = next;
    return { value: next, changed: true };
  }

  replace(next: T): T {
    this.present = this.clone(next);
    this.past.length = 0;
    this.future.length = 0;
    return this.present;
  }

  refresh(): T {
    this.present = this.clone(this.present);
    return this.present;
  }

  undo(): T | undefined {
    const previous = this.past.pop();
    if (previous === undefined) return undefined;
    this.future.push(this.present);
    this.present = previous;
    return previous;
  }

  redo(): T | undefined {
    const next = this.future.pop();
    if (next === undefined) return undefined;
    this.past.push(this.present);
    this.present = next;
    return next;
  }
}

export interface DraftHistoryApi<T> {
  draft: T;
  update: (mutate: (draft: T) => void) => void;
  replaceDraft: (next: T) => void;
  refreshDraft: () => void;
  undo: () => boolean;
  redo: () => boolean;
}

/** React binding used by every content workspace (cards, enemies, summons, future editors). */
export function useDraftHistory<T>(
  initial: T | (() => T),
  clone: (value: T) => T,
): DraftHistoryApi<T> {
  const historyRef = useRef<DraftHistory<T> | null>(null);
  if (!historyRef.current) {
    const initialValue = typeof initial === 'function' ? (initial as () => T)() : initial;
    historyRef.current = new DraftHistory(initialValue, clone);
  }
  const history = historyRef.current;
  const [draft, setDraft] = useState<T>(() => history.current);

  const update = useCallback(
    (mutate: (draft: T) => void) => {
      const result = history.update(mutate);
      if (result.changed) setDraft(result.value);
    },
    [history],
  );

  const replaceDraft = useCallback(
    (next: T) => {
      setDraft(history.replace(next));
    },
    [history],
  );

  const refreshDraft = useCallback(() => {
    setDraft(history.refresh());
  }, [history]);

  const undo = useCallback(() => {
    const previous = history.undo();
    if (previous === undefined) return false;
    setDraft(previous);
    return true;
  }, [history]);

  const redo = useCallback(() => {
    const next = history.redo();
    if (next === undefined) return false;
    setDraft(next);
    return true;
  }, [history]);

  return { draft, update, replaceDraft, refreshDraft, undo, redo };
}
