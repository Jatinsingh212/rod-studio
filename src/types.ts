export type Step = 1 | 2 | 3;

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
  /** Optional one-tap follow-up, e.g. Undo. */
  action?: { label: string; run: () => void };
}

export type ShowToast = (kind: ToastMessage['kind'], text: string, action?: ToastMessage['action']) => void;

export type SaveState = { status: 'saving' | 'saved' | 'failed'; at: number };
