import { ChangeDetectionStrategy, Component, computed, model, signal } from '@angular/core';
import { IconComponent } from '../../ui/icon/icon.component';

interface CalendarCell {
  date: Date;
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
}

@Component({
  selector: 'dm-mini-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="dm-card rounded-2xl p-4">
      <div class="mb-3 flex items-center justify-between">
        <button
          type="button"
          (click)="shiftMonth(-1)"
          aria-label="Previous month"
          class="flex h-8 w-8 items-center justify-center rounded-lg transition hover:opacity-80"
          style="background: var(--dm-surface-2); color: var(--dm-text)"
        >
          <dm-icon name="chevron-left" [size]="16" />
        </button>

        <span class="font-display text-sm font-bold tracking-tight" style="color: var(--dm-text)">
          {{ monthLabel() }}
        </span>

        <button
          type="button"
          (click)="shiftMonth(1)"
          aria-label="Next month"
          class="flex h-8 w-8 items-center justify-center rounded-lg transition hover:opacity-80"
          style="background: var(--dm-surface-2); color: var(--dm-text)"
        >
          <dm-icon name="chevron-right" [size]="16" />
        </button>
      </div>

      <div class="mb-1.5 grid grid-cols-7 text-center font-mono text-[11px] font-semibold uppercase" style="color: var(--dm-text-muted)">
        @for (wd of weekdays; track wd) {
          <span class="py-1">{{ wd }}</span>
        }
      </div>

      <div class="grid grid-cols-7 gap-1">
        @for (cell of cells(); track cell.iso) {
          <button
            type="button"
            (click)="selectDate(cell.iso)"
            class="flex h-8 w-full items-center justify-center rounded-lg font-mono text-xs font-medium tabular-nums transition"
            [style.background]="
              cell.isSelected
                ? 'var(--dm-primary)'
                : cell.isToday
                  ? 'var(--dm-primary-soft)'
                  : 'transparent'
            "
            [style.color]="
              cell.isSelected
                ? 'var(--dm-primary-ink)'
                : cell.isToday
                  ? 'var(--dm-primary)'
                  : cell.inCurrentMonth
                    ? 'var(--dm-text)'
                    : 'var(--dm-text-muted)'
            "
            [class.font-bold]="cell.isSelected || cell.isToday"
          >
            {{ cell.day }}
          </button>
        }
      </div>

      @if (selectedDate()) {
        <div class="mt-3 flex items-center justify-between border-t pt-2.5 text-xs" style="border-color: var(--dm-border)">
          <span style="color: var(--dm-text-secondary)">
            From <strong class="font-mono" style="color: var(--dm-text)">{{ selectedDate() }}</strong>
          </span>
          <button
            type="button"
            (click)="selectedDate.set('')"
            class="font-semibold transition hover:underline"
            style="color: var(--dm-accent)"
          >
            Clear
          </button>
        </div>
      }
    </div>
  `,
})
export class MiniCalendarComponent {
  readonly selectedDate = model<string>('');
  readonly weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  private readonly viewMonth = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  readonly monthLabel = computed(() =>
    this.viewMonth().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );

  readonly cells = computed<CalendarCell[]>(() => {
    const base = this.viewMonth();
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const start = new Date(year, month, 1 - firstDayOfWeek);
    const todayIso = this.toIso(new Date());
    const chosen = this.selectedDate();

    const list: CalendarCell[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = this.toIso(d);
      list.push({
        date: d,
        iso,
        day: d.getDate(),
        inCurrentMonth: d.getMonth() === month,
        isToday: iso === todayIso,
        isSelected: chosen === iso,
      });
    }
    return list;
  });

  shiftMonth(delta: number): void {
    this.viewMonth.update((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1));
  }

  selectDate(iso: string): void {
    this.selectedDate.set(this.selectedDate() === iso ? '' : iso);
  }

  private toIso(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
