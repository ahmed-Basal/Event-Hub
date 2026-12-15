import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ActivitiesApiService } from '../../core/api/activities.api';
import { Activity, PaginationMeta } from '../../core/models/domain.models';
import { BookmarksService } from '../../core/services/bookmarks.service';

export type ActivityScope = 'all' | 'isGoing' | 'isHost' | 'following' | 'saved';
export type PricingFilter = 'all' | 'free' | 'paid';
export type SortMode = 'hot' | 'date' | 'popular';
export type ViewMode = 'cards' | 'map';

interface ActivitiesState {
  items: Activity[];
  meta: PaginationMeta | null;
  loading: boolean;
  error: string | null;
  search: string;
  category: string;
  city: string;
  scope: ActivityScope;
  pricing: PricingFilter;
  startDate: string;
  sortBy: SortMode;
  pageNumber: number;
  pageSize: number;
  viewMode: ViewMode;
}

const initialState: ActivitiesState = {
  items: [],
  meta: null,
  loading: false,
  error: null,
  search: '',
  category: '',
  city: '',
  scope: 'all',
  pricing: 'all',
  startDate: '',
  sortBy: 'hot',
  pageNumber: 1,
  pageSize: 6,
  viewMode: 'cards',
};

export const ActivitiesStore = signalStore(
  withState(initialState),
  withComputed((store) => {
    const bookmarks = inject(BookmarksService);
    return {
      visibleItems: computed(() => {
        const list = store.items();
        if (store.scope() === 'saved') {
          const savedIds = bookmarks.ids();
          return list.filter((a) => savedIds.includes(a.id));
        }
        return list;
      }),
      availableCities: computed(() => {
        const set = new Set<string>();
        for (const item of store.items()) {
          if (item.city) set.add(item.city);
        }
        return Array.from(set).sort();
      }),
      hasActiveFilters: computed(
        () =>
          !!store.search() ||
          !!store.category() ||
          !!store.city() ||
          store.scope() !== 'all' ||
          store.pricing() !== 'all' ||
          !!store.startDate(),
      ),
    };
  }),
  withMethods((store) => {
    const api = inject(ActivitiesApiService);

    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const scope = store.scope();
        const res = await firstValueFrom(
          api.list({
            pageNumber: scope === 'saved' ? 1 : store.pageNumber(),
            pageSize: scope === 'saved' ? 50 : store.pageSize(),
            search: store.search() || undefined,
            category: store.category() || undefined,
            city: store.city() || undefined,
            filter: scope === 'all' || scope === 'saved' ? undefined : scope,
            pricing: store.pricing() === 'all' ? undefined : store.pricing(),
            startDate: store.startDate() || undefined,
            sortBy: store.sortBy(),
          }),
        );
        patchState(store, {
          items: res.data ?? [],
          meta: res.meta ?? null,
          loading: false,
        });
      } catch {
        patchState(store, {
          loading: false,
          error: 'Could not reach the DevMeet API. Ensure the .NET backend is running.',
        });
      }
    };

    return {
      load,
      setFilter(
        partial: Partial<
          Pick<
            ActivitiesState,
            | 'search'
            | 'category'
            | 'city'
            | 'scope'
            | 'pricing'
            | 'startDate'
            | 'sortBy'
            | 'pageSize'
            | 'viewMode'
          >
        >,
      ): void {
        patchState(store, { ...partial, pageNumber: 1 });
        if (!('viewMode' in partial) || Object.keys(partial).length > 1) {
          void load();
        }
      },
      setPage(pageNumber: number): void {
        patchState(store, { pageNumber });
        void load();
      },
      resetFilters(): void {
        patchState(store, {
          search: '',
          category: '',
          city: '',
          scope: 'all',
          pricing: 'all',
          startDate: '',
          sortBy: 'hot',
          pageNumber: 1,
        });
        void load();
      },
    };
  }),
);
