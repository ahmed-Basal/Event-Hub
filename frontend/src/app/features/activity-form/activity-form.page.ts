import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ActivitiesApiService } from '../../core/api/activities.api';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_CURRENCIES,
  ACTIVITY_LEVELS,
  VENUE_PRESETS,
  getCategoryImage,
} from '../../core/models/activity.helpers';
import { ToastService } from '../../core/services/toast.service';
import { LeafletMapComponent } from '../../shared/components/leaflet-map/leaflet-map.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-activity-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, LeafletMapComponent, IconComponent],
  template: `
    <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="font-display text-2xl font-extrabold sm:text-3xl" style="color: var(--dm-text)">
            {{ isEditMode() ? 'Manage Meetup' : 'Host a New Meetup' }}
          </h1>
          <p class="mt-1 text-sm" style="color: var(--dm-text-secondary)">
            Configure schedule, venue coordinates, pricing, seat limits, and cover media.
          </p>
        </div>
        <a routerLink="/activities" class="dm-btn-secondary rounded-xl px-4 py-2 text-xs">
          Cancel
        </a>
      </div>

      <form [formGroup]="form" (ngSubmit)="submit()" class="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <!-- Main Form Fields (8 cols) -->
        <div class="space-y-6 lg:col-span-8">
          <!-- Core Details -->
          <section class="dm-card space-y-4 rounded-2xl p-6">
            <h2 class="font-display text-base font-bold" style="color: var(--dm-text)">
              Event Details
            </h2>

            <label class="block">
              <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                Meetup Title *
              </span>
              <input
                type="text"
                formControlName="title"
                placeholder="e.g., Angular 21 Zoneless & .NET 11 Architecture Night"
                class="dm-input w-full rounded-xl px-4 py-2.5 text-sm"
              />
            </label>

            <label class="block">
              <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                Description &amp; Agenda *
              </span>
              <textarea
                rows="4"
                formControlName="description"
                placeholder="Describe talk tracks, speaker takeaways, prerequisites, and schedule..."
                class="dm-input w-full rounded-xl px-4 py-2.5 text-sm"
              ></textarea>
            </label>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Track / Category *
                </span>
                <select formControlName="category" class="dm-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                  @for (cat of categories; track cat.value) {
                    <option [value]="cat.value">{{ cat.label }}</option>
                  }
                </select>
              </label>

              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Level
                </span>
                <select formControlName="level" class="dm-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                  @for (lvl of levels; track lvl.value) {
                    <option [value]="lvl.value">{{ lvl.label }}</option>
                  }
                </select>
              </label>

              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Date &amp; Time *
                </span>
                <input
                  type="datetime-local"
                  formControlName="date"
                  class="dm-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
                />
              </label>
            </div>

            <label class="block">
              <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                Tags (comma separated)
              </span>
              <input
                type="text"
                formControlName="tagsRaw"
                placeholder="angular, dotnet, signals, architecture"
                class="dm-input w-full rounded-xl px-4 py-2.5 font-mono text-xs"
              />
            </label>
          </section>

          <!-- Pricing & Capacity -->
          <section class="dm-card space-y-4 rounded-2xl p-6">
            <h2 class="font-display text-base font-bold" style="color: var(--dm-text)">
              Ticketing &amp; Capacity
            </h2>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Ticket Price (0 = Free)
                </span>
                <input
                  type="number"
                  min="0"
                  formControlName="price"
                  class="dm-input w-full rounded-xl px-4 py-2.5 font-mono text-sm"
                />
              </label>

              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Currency
                </span>
                <select formControlName="currency" class="dm-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                  @for (cur of currencies; track cur.value) {
                    <option [value]="cur.value">{{ cur.label }}</option>
                  }
                </select>
              </label>

              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Max Capacity (optional)
                </span>
                <input
                  type="number"
                  min="1"
                  formControlName="maxCapacity"
                  placeholder="e.g., 120"
                  class="dm-input w-full rounded-xl px-4 py-2.5 font-mono text-sm"
                />
              </label>
            </div>
          </section>

          <!-- Venue & Interactive Map Picker -->
          <section class="dm-card space-y-4 rounded-2xl p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-display text-base font-bold" style="color: var(--dm-text)">
                Venue &amp; Map Coordinates
              </h2>
              <span class="text-xs" style="color: var(--dm-text-muted)">
                Click a preset or click directly on the map
              </span>
            </div>

            <div class="flex flex-wrap gap-1.5">
              @for (preset of venuePresets; track preset.name) {
                <button
                  type="button"
                  (click)="applyPreset(preset)"
                  class="rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition hover:opacity-85"
                  style="background: var(--dm-surface-2); border-color: var(--dm-border); color: var(--dm-text-secondary)"
                >
                  {{ preset.name }}
                </button>
              }
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  City *
                </span>
                <input
                  type="text"
                  formControlName="city"
                  placeholder="Cairo"
                  class="dm-input w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </label>

              <label class="block">
                <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
                  Venue Name / Address *
                </span>
                <input
                  type="text"
                  formControlName="venue"
                  placeholder="The Greek Campus, Hall B"
                  class="dm-input w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </label>
            </div>

            <dm-leaflet-map
              [pickMode]="true"
              [centerLat]="form.controls.latitude.value"
              [centerLng]="form.controls.longitude.value"
              [zoom]="12"
              height="240px"
              (locationPicked)="onMapPicked($event)"
            />

            <div class="grid grid-cols-2 gap-4">
              <label class="block">
                <span class="mb-1 block text-[11px] font-semibold" style="color: var(--dm-text-muted)">Latitude</span>
                <input type="number" step="0.0001" formControlName="latitude" class="dm-input w-full rounded-lg px-3 py-2 font-mono text-xs" />
              </label>
              <label class="block">
                <span class="mb-1 block text-[11px] font-semibold" style="color: var(--dm-text-muted)">Longitude</span>
                <input type="number" step="0.0001" formControlName="longitude" class="dm-input w-full rounded-lg px-3 py-2 font-mono text-xs" />
              </label>
            </div>
          </section>
        </div>

        <!-- Right Sidebar: Cover Upload & Submit (4 cols) -->
        <aside class="space-y-6 lg:col-span-4">
          <div class="dm-card sticky top-24 space-y-5 rounded-2xl p-6">
            <h2 class="font-display text-base font-bold" style="color: var(--dm-text)">
              Cover Media
            </h2>

            <div class="overflow-hidden rounded-xl border" style="border-color: var(--dm-border)">
              <img
                [src]="previewImage()"
                alt="Event cover preview"
                class="aspect-[16/9] w-full object-cover"
              />
            </div>

            <label
              class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition hover:opacity-85"
              style="border-color: var(--dm-border-strong); background: var(--dm-surface-2)"
            >
              <dm-icon name="upload" [size]="20" />
              <span class="mt-2 text-xs font-bold" style="color: var(--dm-text)">
                {{ uploading() ? 'Uploading cover...' : 'Upload JPG / PNG / WebP' }}
              </span>
              <span class="mt-0.5 text-[11px]" style="color: var(--dm-text-muted)">Max 5 MB</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="hidden"
                (change)="onFileSelected($event)"
              />
            </label>

            <button
              type="submit"
              [disabled]="saving() || form.invalid"
              class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm disabled:opacity-45"
            >
              <span>{{ saving() ? 'Saving...' : isEditMode() ? 'Save Changes' : 'Publish Meetup' }}</span>
              <dm-icon name="arrow-right" [size]="15" />
            </button>
          </div>
        </aside>
      </form>
    </div>
  `,
})
export class ActivityFormPageComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ActivitiesApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly id = input<string>();
  readonly isEditMode = computed(() => !!this.id());

  readonly categories = ACTIVITY_CATEGORIES;
  readonly levels = ACTIVITY_LEVELS;
  readonly currencies = ACTIVITY_CURRENCIES;
  readonly venuePresets = VENUE_PRESETS;

  readonly saving = signal(false);
  readonly uploading = signal(false);
  readonly customCover = signal('');

  readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(4)]],
    description: ['', [Validators.required, Validators.minLength(10)]],
    category: ['backend', Validators.required],
    level: ['All Levels'],
    date: [this.defaultFutureDate(), Validators.required],
    city: ['Cairo', Validators.required],
    venue: ['The Greek Campus, Downtown', Validators.required],
    latitude: [30.0444],
    longitude: [31.2357],
    price: [0],
    currency: ['usd'],
    maxCapacity: [60 as number | null],
    tagsRaw: ['dotnet, angular, architecture'],
  });

  readonly previewImage = computed(() =>
    getCategoryImage(this.form.controls.category.value, this.customCover() || null),
  );

  async ngOnInit(): Promise<void> {
    const editId = this.id();
    if (!editId) return;
    try {
      const ev = await firstValueFrom(this.api.details(editId));
      this.customCover.set(ev.image || '');
      this.form.patchValue({
        title: ev.title,
        description: ev.description,
        category: ev.category,
        level: ev.level || 'All Levels',
        date: ev.date ? ev.date.slice(0, 16) : this.defaultFutureDate(),
        city: ev.city,
        venue: ev.venue,
        latitude: ev.latitude || 30.0444,
        longitude: ev.longitude || 31.2357,
        price: ev.price ?? 0,
        currency: ev.currency || 'usd',
        maxCapacity: ev.maxCapacity ?? null,
        tagsRaw: (ev.tags ?? []).join(', '),
      });
    } catch {
      this.toast.error('Could not load meetup for editing.');
    }
  }

  applyPreset(preset: (typeof VENUE_PRESETS)[number]): void {
    this.form.patchValue({
      city: preset.city,
      venue: preset.venue,
      latitude: preset.latitude,
      longitude: preset.longitude,
    });
  }

  onMapPicked(coords: { latitude: number; longitude: number }): void {
    this.form.patchValue(coords);
  }

  async onFileSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploading.set(true);
    try {
      const res = await firstValueFrom(this.api.uploadCover(file));
      this.customCover.set(res.url);
      this.toast.success('Cover image uploaded.');
    } catch {
      this.toast.error('Cover upload failed.');
    } finally {
      this.uploading.set(false);
    }
  }

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.saving.set(true);
    const v = this.form.getRawValue();
    const tags = v.tagsRaw
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const payload = {
      title: v.title.trim(),
      description: v.description.trim(),
      category: v.category,
      level: v.level,
      date: new Date(v.date).toISOString(),
      city: v.city.trim(),
      venue: v.venue.trim(),
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      price: Number(v.price) || 0,
      currency: v.currency,
      maxCapacity: v.maxCapacity ? Number(v.maxCapacity) : null,
      image: this.customCover() || undefined,
      tags,
    };

    try {
      const editId = this.id();
      if (editId) {
        await firstValueFrom(this.api.update(editId, payload));
        this.toast.success('Meetup updated successfully.');
        await this.router.navigate(['/activities', editId]);
      } else {
        const createdId = await firstValueFrom(this.api.create(payload));
        this.toast.success('Meetup published!');
        await this.router.navigate(['/activities', createdId]);
      }
    } catch {
      this.toast.error('Could not save meetup. Check inputs and permissions.');
    } finally {
      this.saving.set(false);
    }
  }

  private defaultFutureDate(): string {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  }
}
