import { DatePipe, UpperCasePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import {
  ACTIVITY_CATEGORIES,
  formatActivityPrice,
  getAvailabilityInfo,
  getCategoryImage,
} from '../../core/models/activity.helpers';
import { Activity, ApiResponse } from '../../core/models/domain.models';
import { ActivityCardComponent } from '../../shared/components/activity-card/activity-card.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, DatePipe, UpperCasePipe, ActivityCardComponent, IconComponent],
  template: `
    <!-- Hero Section -->
    <section class="dm-hero-grid relative overflow-hidden border-b" style="border-color: var(--dm-border)">
      <!-- Soft Ambient Editorial Tint -->
      <div
        class="pointer-events-none absolute -top-32 left-1/4 h-96 w-96 rounded-full opacity-20 blur-3xl"
        style="background: radial-gradient(circle, var(--dm-primary) 0%, transparent 70%)"
      ></div>
      <div
        class="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full opacity-15 blur-3xl"
        style="background: radial-gradient(circle, var(--dm-accent) 0%, transparent 70%)"
      ></div>

      <div class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
        <!-- Left 7 Columns: Offer, Search Command & Track Chips -->
        <div class="lg:col-span-7">
          <div
            class="mb-6 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold"
            style="background: var(--dm-surface); border-color: var(--dm-primary-border); color: var(--dm-primary)"
          >
            <span class="h-2 w-2 rounded-full" style="background: var(--dm-primary)"></span>
            <span class="font-mono tracking-wide uppercase">Live SignalR Q&amp;A · Real-Time Ticketing</span>
          </div>

          <h1
            class="font-display text-4xl leading-[1.06] font-extrabold tracking-tight sm:text-5xl lg:text-6xl"
            style="color: var(--dm-text); letter-spacing: -0.03em"
          >
            Where Top Engineers
            <span style="color: var(--dm-primary)">Gather &amp; Ship.</span>
          </h1>

          <p class="mt-5 max-w-xl text-base leading-relaxed sm:text-lg" style="color: var(--dm-text-secondary)">
            Discover high-signal technical meetups, hands-on architecture workshops, and concurrency-safe free or paid passes — with live venue maps and instant SSE updates.
          </p>

          <!-- Inline Command Search Form -->
          <form
            (ngSubmit)="submitQuickSearch()"
            class="mt-8 flex flex-col gap-2.5 rounded-2xl border p-2 sm:flex-row sm:items-center"
            style="background: var(--dm-surface); border-color: var(--dm-border-strong); box-shadow: var(--dm-shadow-card)"
          >
            <div class="flex flex-1 items-center gap-2.5 px-3 py-2">
              <span style="color: var(--dm-text-muted)">
                <dm-icon name="search" [size]="18" />
              </span>
              <input
                type="text"
                [(ngModel)]="quickSearch"
                name="quickSearch"
                placeholder="Search .NET, Angular, Kubernetes, city, or venue..."
                class="w-full bg-transparent text-sm focus:outline-none"
                style="color: var(--dm-text)"
              />
            </div>
            <button
              type="submit"
              class="dm-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
            >
              <span>Explore Meetups</span>
              <dm-icon name="arrow-right" [size]="16" />
            </button>
          </form>

          <!-- Quick Track Filter Chips -->
          <div class="mt-5 flex flex-wrap items-center gap-2">
            @for (cat of quickCategories; track cat.value) {
              <a
                [routerLink]="['/activities']"
                [queryParams]="{ category: cat.value }"
                class="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition hover:scale-[1.02]"
                style="background: var(--dm-surface); border-color: var(--dm-border); color: var(--dm-text-secondary)"
              >
                {{ cat.label }}
              </a>
            }
            <a
              routerLink="/create-activity"
              class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
              style="background: var(--dm-primary-soft); border-color: var(--dm-primary-border); color: var(--dm-primary)"
            >
              <dm-icon name="plus" [size]="13" />
              <span>Host a Meetup</span>
            </a>
          </div>

          <!-- Platform Highlights Strip -->
          <div
            class="mt-9 grid max-w-lg grid-cols-3 gap-5 border-t pt-6"
            style="border-color: var(--dm-border)"
          >
            <div>
              <p class="font-display text-2xl font-extrabold tabular-nums" style="color: var(--dm-text)">
                {{ totalActiveCount() }}+
              </p>
              <p class="mt-0.5 text-xs font-medium" style="color: var(--dm-text-muted)">
                Active Sessions
              </p>
            </div>
            <div>
              <p class="font-display text-2xl font-extrabold tabular-nums" style="color: var(--dm-text)">
                {{ totalAttendees() }}+
              </p>
              <p class="mt-0.5 text-xs font-medium" style="color: var(--dm-text-muted)">
                Confirmed Seats
              </p>
            </div>
            <div>
              <p class="font-display text-2xl font-extrabold" style="color: var(--dm-primary)">
                Live
              </p>
              <p class="mt-0.5 text-xs font-medium" style="color: var(--dm-text-muted)">
                SignalR &amp; SSE
              </p>
            </div>
          </div>
        </div>

        <!-- Right 5 Columns: Flagship Meetup Pass Card -->
        <div class="lg:col-span-5">
          @if (featured(); as flagship) {
            @let avail = availabilityOf(flagship);
            <div
              class="dm-card overflow-hidden rounded-3xl"
              style="border-color: var(--dm-primary-border)"
            >
              <!-- Pass Top Header Bar -->
              <div
                class="flex items-center justify-between border-b px-5 py-3.5"
                style="background: var(--dm-surface-2); border-color: var(--dm-border)"
              >
                <div class="flex items-center gap-2 font-mono text-[11px] font-bold tracking-wider uppercase" style="color: var(--dm-primary)">
                  <dm-icon name="ticket" [size]="14" />
                  <span>Flagship Meetup Pass</span>
                </div>
                <span
                  class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase"
                  style="background: var(--dm-accent-soft); color: var(--dm-accent)"
                >
                  <dm-icon name="flame" [size]="12" />
                  <span>Hot #1 · {{ formatPrice(flagship) }}</span>
                </span>
              </div>

              <!-- Flagship Photo -->
              <div class="relative aspect-[16/9] w-full overflow-hidden">
                <img
                  [src]="coverOf(flagship)"
                  [alt]="flagship.title"
                  class="h-full w-full object-cover"
                />
                <div
                  class="absolute inset-0"
                  style="background: linear-gradient(180deg, rgba(11,13,18,0.15) 0%, rgba(11,13,18,0.72) 100%)"
                ></div>
                <div
                  class="absolute top-3 left-3 rounded-xl border border-white/15 bg-black/65 px-3 py-1.5 text-center backdrop-blur-md"
                >
                  <p class="font-mono text-[10px] font-bold tracking-wider uppercase text-emerald-400">
                    {{ flagship.date | date: 'MMM' }}
                  </p>
                  <p class="font-display text-lg leading-none font-extrabold text-white tabular-nums">
                    {{ flagship.date | date: 'dd' }}
                  </p>
                </div>
                <span
                  class="absolute right-3 bottom-3 rounded-md bg-black/65 px-2.5 py-1 font-mono text-[11px] font-bold text-white backdrop-blur-md"
                >
                  {{ flagship.category | uppercase }}
                </span>
              </div>

              <!-- Flagship Details -->
              <div class="p-5">
                <h2 class="font-display text-xl leading-snug font-bold" style="color: var(--dm-text)">
                  {{ flagship.title }}
                </h2>

                <div class="mt-3 space-y-1.5 text-xs" style="color: var(--dm-text-secondary)">
                  <div class="flex items-center gap-2">
                    <dm-icon name="calendar" [size]="14" />
                    <span class="font-mono tabular-nums">{{ flagship.date | date: 'EEEE, dd MMM y · HH:mm' }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <dm-icon name="map-pin" [size]="14" />
                    <span class="truncate">{{ flagship.venue }}, {{ flagship.city }}</span>
                  </div>
                </div>

                <!-- Tags -->
                @if (flagship.tags.length > 0) {
                  <div class="mt-3.5 flex flex-wrap gap-1.5">
                    @for (tag of flagship.tags.slice(0, 4); track tag) {
                      <span
                        class="rounded-md px-2 py-0.5 font-mono text-[11px]"
                        style="background: var(--dm-surface-2); color: var(--dm-text-secondary)"
                      >
                        #{{ tag }}
                      </span>
                    }
                  </div>
                }

                <!-- Live 4-Cell Countdown -->
                <div
                  class="mt-4 grid grid-cols-4 gap-2 rounded-2xl border p-3 text-center"
                  style="background: var(--dm-surface-2); border-color: var(--dm-border)"
                >
                  <div>
                    <p class="font-mono text-lg font-bold tabular-nums" style="color: var(--dm-text)">
                      {{ countdown().days }}
                    </p>
                    <p class="text-[10px] font-semibold uppercase" style="color: var(--dm-text-muted)">Days</p>
                  </div>
                  <div>
                    <p class="font-mono text-lg font-bold tabular-nums" style="color: var(--dm-text)">
                      {{ countdown().hours }}
                    </p>
                    <p class="text-[10px] font-semibold uppercase" style="color: var(--dm-text-muted)">Hours</p>
                  </div>
                  <div>
                    <p class="font-mono text-lg font-bold tabular-nums" style="color: var(--dm-text)">
                      {{ countdown().minutes }}
                    </p>
                    <p class="text-[10px] font-semibold uppercase" style="color: var(--dm-text-muted)">Mins</p>
                  </div>
                  <div>
                    <p class="font-mono text-lg font-bold tabular-nums" style="color: var(--dm-primary)">
                      {{ countdown().seconds }}
                    </p>
                    <p class="text-[10px] font-semibold uppercase" style="color: var(--dm-text-muted)">Secs</p>
                  </div>
                </div>

                <!-- Seat Fill Meter -->
                <div class="mt-4 flex items-center justify-between text-xs">
                  <span class="font-semibold" style="color: var(--dm-text-secondary)">
                    {{ flagship.attendees.length }} engineers going
                  </span>
                  <span class="font-mono font-semibold tabular-nums" style="color: var(--dm-primary)">
                    {{ avail.label }}
                  </span>
                </div>
                <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" style="background: var(--dm-surface-3)">
                  <div
                    class="h-full rounded-full"
                    [style.width.%]="avail.fillPercent"
                    style="background: var(--dm-primary)"
                  ></div>
                </div>

                <a
                  [routerLink]="['/activities', flagship.id]"
                  class="dm-btn-primary mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
                >
                  <span>Reserve Your Spot</span>
                  <dm-icon name="arrow-right" [size]="16" />
                </a>
              </div>
            </div>
          } @else if (activitiesResource.isLoading()) {
            <div class="dm-card h-[490px] animate-pulse rounded-3xl p-6">
              <div class="h-44 rounded-2xl" style="background: var(--dm-surface-2)"></div>
              <div class="mt-5 h-6 w-3/4 rounded-lg" style="background: var(--dm-surface-2)"></div>
              <div class="mt-3 h-4 w-1/2 rounded-lg" style="background: var(--dm-surface-2)"></div>
              <div class="mt-6 grid grid-cols-4 gap-2">
                @for (n of [1, 2, 3, 4]; track n) {
                  <div class="h-14 rounded-xl" style="background: var(--dm-surface-2)"></div>
                }
              </div>
              <div class="mt-6 h-11 rounded-xl" style="background: var(--dm-surface-2)"></div>
            </div>
          } @else {
            <div class="dm-card rounded-3xl p-8 text-center">
              <div
                class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style="background: var(--dm-primary-soft); color: var(--dm-primary)"
              >
                <dm-icon name="calendar" [size]="24" />
              </div>
              <h2 class="font-display mt-4 text-xl font-bold" style="color: var(--dm-text)">
                Connect Your .NET 11 API
              </h2>
              <p class="mt-2 text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
                Start the backend API on port 8085 (or Docker Compose) to load live meetups, countdowns, and real-time seat telemetry.
              </p>
              <a
                routerLink="/activities"
                class="dm-btn-primary mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
              >
                <span>Open Discovery Feed</span>
                <dm-icon name="arrow-right" [size]="15" />
              </a>
            </div>
          }
        </div>
      </div>
    </section>

    <!-- Trending Meetups Grid -->
    <section class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div class="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 class="font-display text-2xl font-extrabold tracking-tight sm:text-3xl" style="color: var(--dm-text)">
            Trending Meetups
          </h2>
          <p class="mt-1.5 text-sm" style="color: var(--dm-text-secondary)">
            Ranked by active RSVPs, track demand, and upcoming schedule.
          </p>
        </div>

        <a
          routerLink="/activities"
          class="dm-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
        >
          <span>View All Events</span>
          <dm-icon name="arrow-right" [size]="14" />
        </a>
      </div>

      @if (activitiesResource.isLoading()) {
        <div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          @for (item of [1, 2, 3, 4, 5, 6]; track item) {
            <div class="dm-card h-[400px] animate-pulse rounded-2xl p-4">
              <div class="aspect-[16/9] rounded-xl" style="background: var(--dm-surface-2)"></div>
              <div class="mt-4 h-5 w-3/4 rounded" style="background: var(--dm-surface-2)"></div>
              <div class="mt-2.5 h-4 w-1/2 rounded" style="background: var(--dm-surface-2)"></div>
            </div>
          }
        </div>
      } @else if (trending().length > 0) {
        <div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          @for (activity of trending(); track activity.id) {
            <dm-activity-card [activity]="activity" />
          }
        </div>
      } @else {
        <div class="dm-card rounded-2xl p-10 text-center">
          <p class="font-display text-lg font-bold" style="color: var(--dm-text)">
            No upcoming meetups loaded yet
          </p>
          <p class="mt-1.5 text-sm" style="color: var(--dm-text-secondary)">
            Make sure the DevMeet .NET API is running, then reload to browse live events.
          </p>
          <button
            type="button"
            (click)="activitiesResource.reload()"
            class="dm-btn-secondary mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <dm-icon name="refresh" [size]="14" />
            <span>Retry Connection</span>
          </button>
        </div>
      }
    </section>
  `,
})
export class HomePageComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly quickCategories = ACTIVITY_CATEGORIES.slice(0, 5);
  quickSearch = '';

  // Angular 21 native httpResource!
  readonly activitiesResource = httpResource<ApiResponse<Activity[]>>(
    () => `${environment.apiUrl}/activities?pageNumber=1&pageSize=6&sortBy=hot`,
  );

  private readonly now = signal(Date.now());

  readonly activities = computed(() => this.activitiesResource.value()?.data ?? []);
  readonly featured = computed(() => {
    const list = this.activities();
    return list.find((a) => !a.isCancelled) ?? list[0] ?? null;
  });
  readonly trending = computed(() => this.activities().slice(0, 6));
  readonly totalActiveCount = computed(
    () => this.activitiesResource.value()?.meta?.totalCount ?? this.activities().length,
  );
  readonly totalAttendees = computed(() =>
    this.activities().reduce((sum, a) => sum + (a.attendees?.length ?? 0), 0),
  );

  readonly countdown = computed(() => {
    const target = this.featured()?.date ? new Date(this.featured()!.date).getTime() : 0;
    const diff = Math.max(0, target - this.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      days: pad(days),
      hours: pad(hours),
      minutes: pad(minutes),
      seconds: pad(seconds),
    };
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  submitQuickSearch(): void {
    const query = this.quickSearch.trim();
    void this.router.navigate(['/activities'], {
      queryParams: query ? { search: query } : undefined,
    });
  }

  coverOf(activity: Activity): string {
    return getCategoryImage(activity.category, activity.image);
  }

  formatPrice(activity: Activity): string {
    return formatActivityPrice(activity.price, activity.currency);
  }

  availabilityOf(activity: Activity) {
    return getAvailabilityInfo(activity);
  }
}
