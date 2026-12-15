import { useEffect } from 'react';

export type EditorShortcutAction = 'undo' | 'redo' | 'save';

export interface EditorShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac/i.test(navigator.platform || navigator.userAgent);
}

/**
 * Pure key mapping for tests and future shortcut UI.
 * Ctrl always works; Cmd is accepted on macOS as well. Shift+Z and Y are redo.
 */
export function editorShortcutFromEvent(
  event: EditorShortcutEvent,
  isMac = isMacPlatform(),
): EditorShortcutAction | null {
  if (event.altKey || !(event.ctrlKey || (isMac && event.metaKey))) return null;
  if (event.isComposing || event.keyCode === 229) return null;
  const key = event.key.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && !event.shiftKey) return 'redo';
  if (key === 's' && !event.shiftKey) return 'save';
  return null;
}

export interface EditorShortcutOptions {
  undo: () => void;
  redo: () => void;
  save: () => void;
  /** Hidden-but-mounted pages must pass active=false. */
  active?: boolean;
  canSave?: boolean;
}

function hasNativeUndoTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-editor-native-undo]'));
}

/**
 * Page-level editor shortcuts:
 *   Ctrl+Z undo, Ctrl+Shift+Z / Ctrl+Y redo, Ctrl+S save current draft to the list.
 * Inputs/JSON editors that hold local (non-draft) text can opt out of custom undo/redo with
 * `data-editor-native-undo` so their own native text undo keeps working.
 */
export function useEditorShortcuts({
  undo,
  redo,
  save,
  active = true,
  canSave = true,
}: EditorShortcutOptions): void {
  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const action = editorShortcutFromEvent(event);
      if (!action) return;
      if (action !== 'save' && hasNativeUndoTarget(event.target)) return;
      event.preventDefault();
      if (action === 'undo') undo();
      else if (action === 'redo') redo();
      else if (canSave) save();
    };
    // Capture phase: works even when focus is inside a form control that might stop bubbling.
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [active, canSave, redo, save, undo]);
}
