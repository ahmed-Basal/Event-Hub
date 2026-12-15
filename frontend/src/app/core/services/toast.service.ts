import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title?: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _toasts = signal<ToastMessage[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(tone: ToastTone, message: string, title?: string, durationMs = 4200): void {
    const id = crypto.randomUUID();
    this._toasts.update((list) => [...list.slice(-3), { id, tone, title, message }]);
    setTimeout(() => this.dismiss(id), durationMs);
  }

  success(message: string, title = 'Success'): void {
    this.show('success', message, title);
  }

  error(message: string, title = 'Error'): void {
    this.show('error', message, title, 5200);
  }

  info(message: string, title = 'Update'): void {
    this.show('info', message, title);
  }

  warning(message: string, title = 'Notice'): void {
    this.show('warning', message, title, 4800);
  }

  dismiss(id: string): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
