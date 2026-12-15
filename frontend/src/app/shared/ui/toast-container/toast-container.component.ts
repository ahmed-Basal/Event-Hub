import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'dm-toast-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div
      class="fixed right-4 bottom-4 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2.5"
      role="region"
      aria-label="Notifications"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="flex items-start gap-3 rounded-xl border px-4 py-3.5 shadow-xl backdrop-blur-md transition-all"
          [style.background]="'var(--dm-surface)'"
          [style.borderColor]="borderColor(toast.tone)"
        >
          <div class="mt-0.5 shrink-0" [style.color]="accentColor(toast.tone)">
            <dm-icon
              [name]="toast.tone === 'error' ? 'alert' : toast.tone === 'success' ? 'check-circle' : 'bell'"
              [size]="18"
            />
          </div>
          <div class="min-w-0 flex-1">
            @if (toast.title) {
              <p class="text-xs font-bold tracking-wide uppercase" [style.color]="accentColor(toast.tone)">
                {{ toast.title }}
              </p>
            }
            <p class="mt-0.5 text-sm leading-snug" style="color: var(--dm-text)">
              {{ toast.message }}
            </p>
          </div>
          <button
            type="button"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Dismiss notification"
            class="rounded-md p-1 opacity-70 transition hover:opacity-100"
            style="color: var(--dm-text-secondary)"
          >
            <dm-icon name="x" [size]="15" />
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);

  accentColor(tone: string): string {
    switch (tone) {
      case 'success':
        return 'var(--dm-primary)';
      case 'error':
        return 'var(--dm-accent)';
      case 'warning':
        return 'var(--dm-amber)';
      default:
        return 'var(--dm-indigo)';
    }
  }

  borderColor(tone: string): string {
    switch (tone) {
      case 'success':
        return 'var(--dm-primary-border)';
      case 'error':
        return 'var(--dm-accent-border)';
      case 'warning':
        return 'var(--dm-amber-border)';
      default:
        return 'var(--dm-indigo-border)';
    }
  }
}
