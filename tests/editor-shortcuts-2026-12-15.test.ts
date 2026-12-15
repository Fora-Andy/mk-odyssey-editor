import { describe, expect, it } from 'vitest';
import { DraftHistory, DRAFT_HISTORY_LIMIT } from '../src/ui/editor-history';
import {
  editorShortcutFromEvent,
  type EditorShortcutEvent,
} from '../src/ui/editor-shortcuts';

interface SampleDraft {
  number: string;
  value: number;
  nested?: { label?: string };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function keyEvent(patch: Partial<EditorShortcutEvent> = {}): EditorShortcutEvent {
  return {
    key: 'z',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    keyCode: 90,
    ...patch,
  };
}

describe('editor draft history', () => {
  it('adds history only when the draft actually changes', () => {
    const history = new DraftHistory<SampleDraft>({ number: 'A1', value: 1 }, clone);
    expect(history.update((draft) => { draft.value = 2; })).toMatchObject({ changed: true });
    expect(history.update(() => { /* no-op */ })).toMatchObject({ changed: false });
    expect(history.canUndo).toBe(true);
    expect(history.undo()?.value).toBe(1);
    expect(history.canUndo).toBe(false);
  });

  it('undoes and redoes across a sequence and clears redo on a new edit', () => {
    const history = new DraftHistory<SampleDraft>({ number: 'A1', value: 1 }, clone);
    history.update((draft) => { draft.value = 2; });
    history.update((draft) => { draft.nested = { label: 'x' }; });
    expect(history.undo()).toMatchObject({ value: 2 });
    expect(history.redo()).toMatchObject({ value: 2, nested: { label: 'x' } });
    history.update((draft) => { draft.number = 'A2'; });
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toMatchObject({ number: 'A1', value: 2, nested: { label: 'x' } });
  });

  it('replace() clears undo and redo stacks', () => {
    const history = new DraftHistory<SampleDraft>({ number: 'A1', value: 1 }, clone);
    history.update((draft) => { draft.value = 2; });
    history.undo();
    history.redo();
    history.replace({ number: 'B1', value: 9 });
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toBeUndefined();
    expect(history.current).toEqual({ number: 'B1', value: 9 });
  });

  it('refresh() triggers a new draft object without adding history', () => {
    const history = new DraftHistory<SampleDraft>({ number: 'A1', value: 1 }, clone);
    const before = history.current;
    const after = history.refresh();
    expect(after).not.toBe(before);
    expect(after).toEqual({ number: 'A1', value: 1 });
    expect(history.canUndo).toBe(false);
  });

  it('caps undo history at the configured limit', () => {
    const history = new DraftHistory<SampleDraft>({ number: 'A1', value: 0 }, clone);
    for (let i = 1; i <= DRAFT_HISTORY_LIMIT + 5; i += 1) {
      history.update((draft) => { draft.value = i; });
    }
    for (let i = 0; i < DRAFT_HISTORY_LIMIT; i += 1) history.undo();
    expect(history.current.value).toBe(5);
    expect(history.undo()).toBeUndefined();
  });
});

describe('editor keyboard shortcuts', () => {
  it.each([
    ['Ctrl+Z', keyEvent({ ctrlKey: true }), 'undo'],
    ['Ctrl+Shift+Z', keyEvent({ ctrlKey: true, key: 'Z', shiftKey: true }), 'redo'],
    ['Ctrl+Y', keyEvent({ ctrlKey: true, key: 'y', keyCode: 89 }), 'redo'],
    ['Ctrl+S', keyEvent({ ctrlKey: true, key: 's', keyCode: 83 }), 'save'],
  ] as const)('maps %s', (_label, event, expected) => {
    expect(editorShortcutFromEvent(event, false)).toBe(expected);
  });

  it('lets Cmd work on macOS, while Ctrl still works there', () => {
    expect(editorShortcutFromEvent(keyEvent({ metaKey: true, key: 's', keyCode: 83 }), true)).toBe('save');
    expect(editorShortcutFromEvent(keyEvent({ ctrlKey: true }), true)).toBe('undo');
    expect(editorShortcutFromEvent(keyEvent({ metaKey: true }), false)).toBeNull();
  });

  it('ignores alt-modified chords, Shift+Ctrl+S, composition and IME keyCode 229', () => {
    expect(editorShortcutFromEvent(keyEvent({ ctrlKey: true, altKey: true }), false)).toBeNull();
    expect(editorShortcutFromEvent(keyEvent({ ctrlKey: true, shiftKey: true, key: 's', keyCode: 83 }), false)).toBeNull();
    expect(editorShortcutFromEvent(keyEvent({ ctrlKey: true, isComposing: true }), false)).toBeNull();
    expect(editorShortcutFromEvent(keyEvent({ ctrlKey: true, keyCode: 229 }), false)).toBeNull();
    expect(editorShortcutFromEvent(keyEvent({ ctrlKey: true, shiftKey: true, key: 'y', keyCode: 89 }), false)).toBeNull();
  });
});
