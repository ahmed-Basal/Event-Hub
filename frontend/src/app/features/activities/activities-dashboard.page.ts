import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth.store';
import { ACTIVITY_CATEGORIES } from '../../core/models/activity.helpers';
import { BookmarksService } from '../../core/services/bookmarks.service';
import { ActivityCardComponent } from '../../shared/components/activity-card/activity-card.component';
import { LeafletMapComponent } from '../../shared/components/leaflet-map/leaflet-map.component';
import { MiniCalendarComponent } from '../../shared/components/mini-calendar/mini-calendar.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import {
  ActivitiesStore,
  ActivityScope,
  PricingFilter,
  SortMode,
} from './activities.store';

@Component({
  selector: 'dm-activities-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ActivitiesStore],
  imports: [
    FormsModule,
    ActivityCardComponent,
    LeafletMapComponent,
    MiniCalendarComponent,
    IconComponent,
  ],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <!-- Top Command Bar -->
      <div
        class="dm-card flex flex-col gap-3 rounded-2xl p-3 lg:flex-row lg:items-center"
      >
        <div class="relative flex-1">
          <span
            class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
            style="color: var(--dm-text-muted)"
          >
            <dm-icon name="search" [size]="17" />
          </span>
          <input
            type="text"
            [ngModel]="store.search()"
            (ngModelChange)="onSearchChange($event)"
            placeholder="Search meetups by title, city, venue, or track..."
            class="dm-input w-full rounded-xl py-2.5 pr-4 pl-10 text-sm"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <!-- Sort Select -->
          <select
            [ngModel]="store.sortBy()"
            (ngModelChange)="setSort($event)"
            aria-label="Sort meetups"
            class="dm-input rounded-xl px-3.5 py-2.5 text-xs font-semibold"
          >
            <option value="hot">Hot Trending</option>
            <option value="date">Soonest First</option>
            <option value="popular">Most Popular</option>
          </select>

          <!-- Page Size -->
          <select
            [ngModel]="store.pageSize()"
            (ngModelChange)="store.setFilter({ pageSize: +$event })"
            aria-label="Items per page"
            class="dm-input rounded-xl px-3 py-2.5 font-mono text-xs font-semibold"
          >
            <option [value]="6">6 / page</option>
            <option [value]="12">12 / page</option>
            <option [value]="24">24 / page</option>
          </select>

          <!-- Cards / Map Segmented Toggle -->
          <div
            class="inline-flex rounded-xl border p-1"
            style="background: var(--dm-surface-2); border-color: var(--dm-border)"
          >
            <button
              type="button"
              (click)="store.setFilter({ viewMode: 'cards' })"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition"
              [style.background]="store.viewMode() === 'cards' ? 'var(--dm-primary)' : 'transparent'"
              [style.color]="store.viewMode() === 'cards' ? 'var(--dm-primary-ink)' : 'var(--dm-text-secondary)'"
            >
              <dm-icon name="grid" [size]="14" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              (click)="store.setFilter({ viewMode: 'map' })"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition"
              [style.background]="store.viewMode() === 'map' ? 'var(--dm-primary)' : 'transparent'"
              [style.color]="store.viewMode() === 'map' ? 'var(--dm-primary-ink)' : 'var(--dm-text-secondary)'"
            >
              <dm-icon name="map" [size]="14" />
              <span>Map</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Pricing & Saved Quick Chips Bar -->
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          @for (chip of pricingChips; track chip.value) {
            <button
              type="button"
              (click)="setPricing(chip.value)"
              class="rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
              [style.background]="
                store.scope() !== 'saved' && store.pricing() === chip.value
                  ? 'var(--dm-primary)'
                  : 'var(--dm-surface)'
              "
              [style.color]="
                store.scope() !== 'saved' && store.pricing() === chip.value
                  ? 'var(--dm-primary-ink)'
                  : 'var(--dm-text-secondary)'
              "
              [style.borderColor]="
                store.scope() !== 'saved' && store.pricing() === chip.value
                  ? 'var(--dm-primary)'
                  : 'var(--dm-border)'
              "
            >
              {{ chip.label }}
            </button>
          }

          <button
            type="button"
            (click)="store.setFilter({ scope: store.scope() === 'saved' ? 'all' : 'saved' })"
            class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition"
            [style.background]="store.scope() === 'saved' ? 'var(--dm-amber)' : 'var(--dm-surface)'"
            [style.color]="store.scope() === 'saved' ? '#0B0D12' : 'var(--dm-text-secondary)'"
            [style.borderColor]="store.scope() === 'saved' ? 'var(--dm-amber)' : 'var(--dm-border)'"
          >
            <dm-icon name="bookmark" [size]="13" />
            <span>Saved ({{ bookmarks.count() }})</span>
          </button>

          @if (store.hasActiveFilters()) {
            <button
              type="button"
              (click)="store.resetFilters()"
              class="text-xs font-semibold transition hover:underline"
              style="color: var(--dm-accent)"
            >
              Reset all
            </button>
          }
        </div>

        <p class="font-mono text-xs font-medium tabular-nums" style="color: var(--dm-text-secondary)">
          {{ store.visibleItems().length }} meetups shown
          @if (store.meta(); as m) {
            · {{ m.totalCount }} total
          }
        </p>
      </div>

      <!-- Main Grid + Right Sidebar -->
      <div class="mt-6 grid grid-cols-1 gap-7 lg:grid-cols-12">
        <!-- Feed / Map Content (8 cols) -->
        <div class="lg:col-span-8">
          @if (store.loading()) {
            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              @for (n of [1, 2, 3, 4]; track n) {
                <div class="dm-card h-[380px] animate-pulse rounded-2xl p-4">
                  <div class="aspect-[16/9] rounded-xl" style="background: var(--dm-surface-2)"></div>
                  <div class="mt-4 h-5 w-3/4 rounded" style="background: var(--dm-surface-2)"></div>
                  <div class="mt-3 h-4 w-1/2 rounded" style="background: var(--dm-surface-2)"></div>
                </div>
              }
            </div>
          } @else if (store.error()) {
            <div class="dm-card rounded-2xl p-10 text-center">
              <div
                class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style="background: var(--dm-accent-soft); color: var(--dm-accent)"
              >
                <dm-icon name="alert" [size]="22" />
              </div>
              <h3 class="font-display mt-4 text-lg font-bold" style="color: var(--dm-text)">
                Unable to load meetups
              </h3>
              <p class="mt-1.5 text-sm" style="color: var(--dm-text-secondary)">
                {{ store.error() }}
              </p>
              <button
                type="button"
                (click)="store.load()"
                class="dm-btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
              >
                <dm-icon name="refresh" [size]="14" />
                <span>Retry</span>
              </button>
            </div>
          } @else if (store.viewMode() === 'map') {
            <dm-leaflet-map [activities]="store.visibleItems()" height="580px" />
          } @else if (store.visibleItems().length > 0) {
            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              @for (activity of store.visibleItems(); track activity.id) {
                <dm-activity-card [activity]="activity" />
              }
            </div>

            <!-- Pagination -->
            @if (store.meta(); as meta) {
              @if (meta.totalPages > 1 && store.scope() !== 'saved') {
                <div class="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    [disabled]="meta.currentPage <= 1"
                    (click)="store.setPage(meta.currentPage - 1)"
                    class="dm-btn-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs disabled:opacity-40"
                  >
                    <dm-icon name="chevron-left" [size]="14" />
                    <span>Previous</span>
                  </button>
                  <span
                    class="rounded-xl border px-4 py-2 font-mono text-xs font-bold tabular-nums"
                    style="background: var(--dm-surface); border-color: var(--dm-border); color: var(--dm-text)"
                  >
                    Page {{ meta.currentPage }} / {{ meta.totalPages }}
                  </span>
                  <button
                    type="button"
                    [disabled]="meta.currentPage >= meta.totalPages"
                    (click)="store.setPage(meta.currentPage + 1)"
                    class="dm-btn-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs disabled:opacity-40"
                  >
                    <span>Next</span>
                    <dm-icon name="chevron-right" [size]="14" />
                  </button>
                </div>
              }
            }
          } @else {
            <div class="dm-card rounded-2xl p-12 text-center">
              <div
                class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style="background: var(--dm-surface-2); color: var(--dm-text-muted)"
              >
                <dm-icon name="calendar" [size]="22" />
              </div>
              <h3 class="font-display mt-4 text-lg font-bold" style="color: var(--dm-text)">
                No matching meetups found
              </h3>
              <p class="mt-1.5 text-sm" style="color: var(--dm-text-secondary)">
                Try broadening your search, date, or category filters.
              </p>
              <button
                type="button"
                (click)="store.resetFilters()"
                class="dm-btn-primary mt-5 rounded-xl px-5 py-2.5 text-xs"
              >
                Clear All Filters
              </button>
            </div>
          }
        </div>

        <!-- Right Filter Sidebar (4 cols) -->
        <aside class="space-y-5 lg:col-span-4">
          <div class="dm-card rounded-2xl p-5">
            <div class="mb-4 flex items-center gap-2">
              <span style="color: var(--dm-primary)">
                <dm-icon name="sliders" [size]="16" />
              </span>
              <h2 class="font-display text-sm font-bold tracking-wide uppercase" style="color: var(--dm-text)">
                Filters
              </h2>
            </div>

            <!-- Scope Tabs -->
            <div class="space-y-1">
              @for (scopeOpt of scopeOptions; track scopeOpt.value) {
                @if (!scopeOpt.authOnly || auth.isAuthenticated()) {
                  <button
                    type="button"
                    (click)="setScope(scopeOpt.value)"
                    class="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition"
                    [style.background]="store.scope() === scopeOpt.value ? 'var(--dm-primary-soft)' : 'transparent'"
                    [style.color]="store.scope() === scopeOpt.value ? 'var(--dm-primary)' : 'var(--dm-text-secondary)'"
                  >
                    <span>{{ scopeOpt.label }}</span>
                    @if (store.scope() === scopeOpt.value) {
                      <dm-icon name="check" [size]="14" />
                    }
                  </button>
                }
              }
            </div>

            <div class="my-4 border-t" style="border-color: var(--dm-border)"></div>

            <!-- Category Select -->
            <label class="block">
              <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                Category / Track
              </span>
              <select
                [ngModel]="store.category()"
                (ngModelChange)="store.setFilter({ category: $event })"
                class="dm-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="">All Categories</option>
                @for (cat of categories; track cat.value) {
                  <option [value]="cat.value">{{ cat.label }}</option>
                }
              </select>
            </label>

            <!-- City Input / Select -->
            <label class="mt-4 block">
              <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                City
              </span>
              <select
                [ngModel]="store.city()"
                (ngModelChange)="store.setFilter({ city: $event })"
                class="dm-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              >
                <option value="">All Cities</option>
                @for (city of store.availableCities(); track city) {
                  <option [value]="city">{{ city }}</option>
                }
              </select>
            </label>
          </div>

          <!-- Native Angular Signal Mini Calendar -->
          <dm-mini-calendar
            [selectedDate]="store.startDate()"
            (selectedDateChange)="store.setFilter({ startDate: $event })"
          />
        </aside>
      </div>
    </div>
  `,
})
export class ActivitiesDashboardPageComponent implements OnInit {
  readonly store = inject(ActivitiesStore);
  readonly auth = inject(AuthStore);
  readonly bookmarks = inject(BookmarksService);

  // Router query-param component input binding!
  readonly search = input<string>();
  readonly category = input<string>();

  readonly categories = ACTIVITY_CATEGORIES;

  readonly pricingChips: { label: string; value: PricingFilter }[] = [
    { label: 'All Prices', value: 'all' },
    { label: 'Free Events', value: 'free' },
    { label: 'Paid Tickets', value: 'paid' },
  ];

  readonly scopeOptions: { label: string; value: ActivityScope; authOnly: boolean }[] = [
    { label: 'All Events', value: 'all', authOnly: false },
    { label: "I'm Going", value: 'isGoing', authOnly: true },
    { label: "I'm Hosting", value: 'isHost', authOnly: true },
    { label: 'People I Follow', value: 'following', authOnly: true },
  ];

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    const initialSearch = this.search() ?? '';
    const initialCategory = this.category() ?? '';
    if (initialSearch || initialCategory) {
      this.store.setFilter({ search: initialSearch, category: initialCategory });
    } else {
      void this.store.load();
    }
  }

  onSearchChange(val: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.store.setFilter({ search: val.trim() });
    }, 300);
  }

  setPricing(pricing: PricingFilter): void {
    this.store.setFilter({ pricing, scope: this.store.scope() === 'saved' ? 'all' : this.store.scope() });
  }

  setScope(scope: ActivityScope): void {
    this.store.setFilter({ scope });
  }

  setSort(sortBy: SortMode): void {
    this.store.setFilter({ sortBy });
  }
}
