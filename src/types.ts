export type Step = 1 | 2 | 3;

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}
