import { DatePipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../../core/auth/auth.store';
import {
  formatActivityPrice,
  getAvailabilityInfo,
  getCategoryImage,
} from '../../../core/models/activity.helpers';
import { Activity } from '../../../core/models/domain.models';
import { BookmarksService } from '../../../core/services/bookmarks.service';
import { ToastService } from '../../../core/services/toast.service';
import { IconComponent } from '../../ui/icon/icon.component';

@Component({
  selector: 'dm-activity-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, UpperCasePipe, IconComponent],
  template: `
    <article
      class="dm-card dm-card-interactive group flex h-full flex-col overflow-hidden rounded-2xl"
    >
      <!-- Cover Image Header -->
      <div class="relative aspect-[16/9] w-full overflow-hidden" style="background: var(--dm-surface-2)">
        <img
          [src]="coverUrl()"
          [alt]="activity().title"
          loading="lazy"
          class="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div
          class="pointer-events-none absolute inset-0"
          style="background: linear-gradient(180deg, rgba(11,13,18,0.42) 0%, rgba(11,13,18,0.06) 45%, rgba(11,13,18,0.78) 100%)"
        ></div>

        <!-- Top Left Status Pills -->
        <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          @if (activity().isCancelled) {
            <span
              class="rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase text-white"
              style="background: var(--dm-accent)"
            >
              Cancelled
            </span>
          } @else if (isHost()) {
            <span
              class="rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase text-white"
              style="background: var(--dm-indigo)"
            >
              Hosting
            </span>
          } @else if (isGoing()) {
            <span
              class="rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase"
              style="background: var(--dm-primary); color: var(--dm-primary-ink)"
            >
              Going
            </span>
          } @else if (activity().isWaitlisted) {
            <span
              class="rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase text-black"
              style="background: var(--dm-amber)"
            >
              Waitlisted
            </span>
          }

          <span
            class="rounded-full px-2.5 py-1 font-mono text-[11px] font-bold"
            [style.background]="isPaid() ? 'var(--dm-amber)' : 'rgba(16, 185, 129, 0.92)'"
            [style.color]="isPaid() ? '#0B0D12' : '#041C14'"
          >
            {{ priceLabel() }}
          </span>
        </div>

        <!-- Top Right Bookmark Button -->
        <button
          type="button"
          (click)="toggleBookmark($event)"
          [attr.aria-label]="saved() ? 'Remove from saved events' : 'Save event'"
          class="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/70"
        >
          <dm-icon [name]="saved() ? 'bookmark-filled' : 'bookmark'" [size]="15" />
        </button>

        <!-- Bottom Left Date Stub on Cover -->
        <div class="absolute bottom-3 left-3 flex items-center gap-2">
          <span
            class="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/55 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md tabular-nums"
          >
            <dm-icon name="calendar" [size]="12" />
            {{ activity().date | date: 'MMM dd · HH:mm' }}
          </span>
          @if (activity().level) {
            <span
              class="rounded-lg border border-white/15 bg-black/55 px-2 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md"
            >
              {{ activity().level }}
            </span>
          }
        </div>
      </div>

      <!-- Body -->
      <div class="flex flex-1 flex-col p-5">
        <div class="mb-2.5 flex items-center justify-between gap-2">
          <span
            class="rounded-md px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase"
            style="background: var(--dm-indigo-soft); color: var(--dm-indigo)"
          >
            {{ activity().category | uppercase }}
          </span>

          <span
            class="font-mono text-[11px] font-semibold tabular-nums"
            [style.color]="
              availability().isFull
                ? 'var(--dm-accent)'
                : availability().isLow
                  ? 'var(--dm-amber)'
                  : 'var(--dm-primary)'
            "
          >
            {{ availability().label }}
          </span>
        </div>

        <a
          [routerLink]="['/activities', activity().id]"
          class="font-display line-clamp-2 text-lg leading-snug font-bold tracking-tight transition-colors hover:opacity-85"
          style="color: var(--dm-text)"
        >
          {{ activity().title }}
        </a>

        <div class="mt-2.5 flex items-center gap-1.5 text-xs" style="color: var(--dm-text-secondary)">
          <dm-icon name="map-pin" [size]="14" />
          <span class="truncate">{{ activity().venue }}, {{ activity().city }}</span>
        </div>

        <!-- Tags -->
        @if (activity().tags.length > 0) {
          <div class="mt-3 flex flex-wrap gap-1.5">
            @for (tag of activity().tags.slice(0, 3); track tag) {
              <span
                class="rounded-md px-2 py-0.5 font-mono text-[11px]"
                style="background: var(--dm-surface-2); color: var(--dm-text-secondary)"
              >
                #{{ tag }}
              </span>
            }
          </div>
        }

        <!-- Seat Fill Progress Bar -->
        @if (activity().maxCapacity) {
          <div class="mt-4">
            <div class="h-1.5 w-full overflow-hidden rounded-full" style="background: var(--dm-surface-3)">
              <div
                class="h-full rounded-full transition-all duration-300"
                [style.width.%]="availability().fillPercent"
                [style.background]="
                  availability().isFull
                    ? 'var(--dm-accent)'
                    : availability().isLow
                      ? 'var(--dm-amber)'
                      : 'var(--dm-primary)'
                "
              ></div>
            </div>
          </div>
        }

        <!-- Footer Row -->
        <div
          class="mt-auto flex items-center justify-between border-t pt-4 mt-4"
          style="border-color: var(--dm-border)"
        >
          <!-- Stacked Attendee Avatars -->
          <div class="flex items-center gap-2.5">
            <div class="flex -space-x-2">
              @for (person of activity().attendees.slice(0, 3); track person.username) {
                <img
                  [src]="person.image || '/images/user.png'"
                  [alt]="person.displayName"
                  [title]="person.displayName"
                  class="h-7 w-7 rounded-full object-cover ring-2"
                  style="--tw-ring-color: var(--dm-surface)"
                />
              }
            </div>
            <span class="text-xs font-semibold tabular-nums" style="color: var(--dm-text-secondary)">
              {{ activity().attendees.length }} going
            </span>
          </div>

          <a
            [routerLink]="['/activities', activity().id]"
            class="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition"
            style="background: var(--dm-surface-2); color: var(--dm-text); border: 1px solid var(--dm-border-strong)"
          >
            <span>View Event</span>
            <dm-icon name="arrow-right" [size]="13" />
          </a>
        </div>
      </div>
    </article>
  `,
})
export class ActivityCardComponent {
  private readonly auth = inject(AuthStore);
  private readonly bookmarks = inject(BookmarksService);
  private readonly toast = inject(ToastService);

  readonly activity = input.required<Activity>();

  readonly coverUrl = computed(() =>
    getCategoryImage(this.activity().category, this.activity().image),
  );
  readonly isPaid = computed(() => (this.activity().price ?? 0) > 0);
  readonly priceLabel = computed(() =>
    formatActivityPrice(this.activity().price, this.activity().currency),
  );
  readonly availability = computed(() => getAvailabilityInfo(this.activity()));
  readonly saved = computed(() => this.bookmarks.isSaved(this.activity().id));

  readonly isHost = computed(() => {
    const username = this.auth.user()?.username;
    return !!username && this.activity().hostUsername === username;
  });

  readonly isGoing = computed(() => {
    const username = this.auth.user()?.username;
    return (
      !!username &&
      this.activity().attendees.some((a) => a.username === username)
    );
  });

  toggleBookmark(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const added = this.bookmarks.toggle(this.activity().id);
    this.toast.info(
      added ? 'Saved to your bookmarks.' : 'Removed from saved events.',
      added ? 'Bookmarked' : 'Removed',
    );
  }
}
