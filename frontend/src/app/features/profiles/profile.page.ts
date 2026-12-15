import { DatePipe, UpperCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ProfilesApiService } from '../../core/api/profiles.api';
import { AuthStore } from '../../core/auth/auth.store';
import { getCategoryImage } from '../../core/models/activity.helpers';
import { UserActivity, UserProfile } from '../../core/models/domain.models';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';

type ProfileTab = 'events' | 'photos' | 'followers' | 'following';
type ActivityPredicate = 'future' | 'past' | 'hosting';

@Component({
  selector: 'dm-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, DatePipe, UpperCasePipe, IconComponent],
  template: `
    <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      @if (loading()) {
        <div class="dm-card h-64 animate-pulse rounded-3xl"></div>
      } @else if (profile(); as user) {
        <!-- Profile Header Card -->
        <section class="dm-card overflow-hidden rounded-3xl">
          <div
            class="h-28 w-full"
            style="background: linear-gradient(120deg, var(--dm-primary-soft) 0%, var(--dm-indigo-soft) 60%, var(--dm-accent-soft) 100%)"
          ></div>

          <div class="px-6 pb-6 sm:px-8">
            <div class="-mt-12 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div class="flex min-w-0 items-end gap-4">
                <img
                  [src]="user.image || '/images/user.png'"
                  [alt]="user.displayName"
                  class="h-20 w-20 shrink-0 rounded-2xl border-4 object-cover shadow-lg sm:h-24 sm:w-24"
                  style="border-color: var(--dm-surface)"
                />
                <div class="min-w-0 flex-1 pb-1">
                  <h1 class="font-display break-words text-xl font-extrabold sm:text-2xl" style="color: var(--dm-text)">
                    {{ user.displayName }}
                  </h1>
                  <p class="break-all font-mono text-xs" style="color: var(--dm-text-muted)">
                    &#64;{{ user.username }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-3">
                <div class="flex items-center gap-5 px-2 text-center">
                  <button type="button" (click)="switchTab('followers')" class="hover:opacity-80">
                    <p class="font-display text-lg font-extrabold tabular-nums" style="color: var(--dm-text)">
                      {{ user.followersCount }}
                    </p>
                    <p class="text-[11px] font-semibold uppercase" style="color: var(--dm-text-muted)">Followers</p>
                  </button>
                  <button type="button" (click)="switchTab('following')" class="hover:opacity-80">
                    <p class="font-display text-lg font-extrabold tabular-nums" style="color: var(--dm-text)">
                      {{ user.followingCount }}
                    </p>
                    <p class="text-[11px] font-semibold uppercase" style="color: var(--dm-text-muted)">Following</p>
                  </button>
                </div>

                @if (isOwnProfile()) {
                  <button
                    type="button"
                    (click)="editingBio.set(!editingBio())"
                    class="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
                  >
                    <dm-icon name="edit" [size]="14" />
                    <span>{{ editingBio() ? 'Cancel Edit' : 'Edit Profile' }}</span>
                  </button>
                } @else if (auth.isAuthenticated()) {
                  <button
                    type="button"
                    [disabled]="followBusy()"
                    (click)="toggleFollow()"
                    [class]="user.following ? 'dm-btn-secondary' : 'dm-btn-primary'"
                    class="rounded-xl px-5 py-2.5 text-xs"
                  >
                    {{ user.following ? 'Following' : 'Follow' }}
                  </button>
                }
              </div>
            </div>

            <!-- Bio / Edit Bio Form -->
            @if (editingBio()) {
              <form (ngSubmit)="saveBio()" class="mt-5 space-y-3 rounded-2xl border p-4" style="background: var(--dm-surface-2); border-color: var(--dm-border)">
                <input
                  type="text"
                  [(ngModel)]="editDisplayName"
                  name="displayName"
                  placeholder="Display name"
                  class="dm-input w-full rounded-xl px-3.5 py-2 text-sm"
                />
                <textarea
                  rows="3"
                  [(ngModel)]="editBio"
                  name="bio"
                  placeholder="Tell other engineers what you build..."
                  class="dm-input w-full rounded-xl px-3.5 py-2 text-sm"
                ></textarea>
                <div class="flex justify-end">
                  <button type="submit" [disabled]="savingBio()" class="dm-btn-primary rounded-xl px-4 py-2 text-xs">
                    {{ savingBio() ? 'Saving...' : 'Save Profile' }}
                  </button>
                </div>
              </form>
            } @else if (user.bio) {
              <p class="mt-4 max-w-2xl text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
                {{ user.bio }}
              </p>
            }
          </div>
        </section>

        <!-- Profile Tabs -->
        <div class="mt-6 flex flex-wrap gap-2 border-b pb-3" style="border-color: var(--dm-border)">
          @for (tab of tabs; track tab.value) {
            <button
              type="button"
              (click)="switchTab(tab.value)"
              class="rounded-xl px-4 py-2 text-xs font-bold transition"
              [style.background]="activeTab() === tab.value ? 'var(--dm-primary)' : 'var(--dm-surface)'"
              [style.color]="activeTab() === tab.value ? 'var(--dm-primary-ink)' : 'var(--dm-text-secondary)'"
            >
              {{ tab.label }}
            </button>
          }
        </div>

        <!-- Tab Panels -->
        <div class="mt-6">
          @switch (activeTab()) {
            @case ('events') {
              <div class="mb-4 flex gap-2">
                @for (pred of predicates; track pred.value) {
                  <button
                    type="button"
                    (click)="loadEvents(pred.value)"
                    class="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
                    [style.background]="activePredicate() === pred.value ? 'var(--dm-primary-soft)' : 'transparent'"
                    [style.borderColor]="activePredicate() === pred.value ? 'var(--dm-primary-border)' : 'var(--dm-border)'"
                    [style.color]="activePredicate() === pred.value ? 'var(--dm-primary)' : 'var(--dm-text-secondary)'"
                  >
                    {{ pred.label }}
                  </button>
                }
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                @for (ev of userActivities(); track ev.id) {
                  <a
                    [routerLink]="['/activities', ev.id]"
                    class="dm-card dm-card-interactive overflow-hidden rounded-2xl"
                  >
                    <img
                      [src]="coverOf(ev)"
                      [alt]="ev.title"
                      class="aspect-[16/9] w-full object-cover"
                    />
                    <div class="p-4">
                      <span
                        class="rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase"
                        style="background: var(--dm-indigo-soft); color: var(--dm-indigo)"
                      >
                        {{ ev.category | uppercase }}
                      </span>
                      <h3 class="font-display mt-2 line-clamp-1 text-sm font-bold" style="color: var(--dm-text)">
                        {{ ev.title }}
                      </h3>
                      <p class="mt-1 font-mono text-xs" style="color: var(--dm-text-muted)">
                        {{ ev.date | date: 'MMM dd, y · HH:mm' }}
                      </p>
                    </div>
                  </a>
                } @empty {
                  <p class="col-span-full py-10 text-center text-sm" style="color: var(--dm-text-muted)">
                    No meetups in this view yet.
                  </p>
                }
              </div>
            }

            @case ('photos') {
              @if (isOwnProfile()) {
                <div class="mb-5">
                  <label class="dm-btn-primary inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs">
                    <dm-icon name="camera" [size]="15" />
                    <span>{{ uploadingPhoto() ? 'Uploading...' : 'Upload New Photo' }}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      class="hidden"
                      (change)="uploadPhoto($event)"
                    />
                  </label>
                </div>
              }

              <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                @for (photo of user.photos; track photo.id) {
                  <div class="dm-card overflow-hidden rounded-2xl">
                    <img [src]="photo.url" alt="Profile photo" class="aspect-square w-full object-cover" />
                    @if (isOwnProfile()) {
                      <div class="flex items-center justify-between gap-2 p-2.5">
                        <button
                          type="button"
                          [disabled]="photo.isMain"
                          (click)="setMainPhoto(photo.id)"
                          class="flex-1 rounded-lg py-1.5 text-[11px] font-bold transition disabled:opacity-45"
                          style="background: var(--dm-primary-soft); color: var(--dm-primary)"
                        >
                          {{ photo.isMain ? 'Main' : 'Set Main' }}
                        </button>
                        @if (!photo.isMain) {
                          <button
                            type="button"
                            (click)="deletePhoto(photo.id)"
                            aria-label="Delete photo"
                            class="rounded-lg p-1.5 transition"
                            style="background: var(--dm-accent-soft); color: var(--dm-accent)"
                          >
                            <dm-icon name="trash" [size]="14" />
                          </button>
                        }
                      </div>
                    }
                  </div>
                } @empty {
                  <p class="col-span-full py-10 text-center text-sm" style="color: var(--dm-text-muted)">
                    No photos uploaded yet.
                  </p>
                }
              </div>
            }

            @case ('followers') {
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                @for (p of followList(); track p.username) {
                  <a
                    [routerLink]="['/profiles', p.username]"
                    class="dm-card dm-card-interactive flex items-center gap-3 rounded-2xl p-4"
                  >
                    <img [src]="p.image || '/images/user.png'" [alt]="p.displayName" class="h-11 w-11 rounded-full object-cover" />
                    <div class="min-w-0">
                      <p class="truncate text-sm font-bold" style="color: var(--dm-text)">{{ p.displayName }}</p>
                      <p class="font-mono text-xs" style="color: var(--dm-text-muted)">&#64;{{ p.username }}</p>
                    </div>
                  </a>
                } @empty {
                  <p class="col-span-full py-10 text-center text-sm" style="color: var(--dm-text-muted)">
                    No followers yet.
                  </p>
                }
              </div>
            }

            @case ('following') {
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                @for (p of followList(); track p.username) {
                  <a
                    [routerLink]="['/profiles', p.username]"
                    class="dm-card dm-card-interactive flex items-center gap-3 rounded-2xl p-4"
                  >
                    <img [src]="p.image || '/images/user.png'" [alt]="p.displayName" class="h-11 w-11 rounded-full object-cover" />
                    <div class="min-w-0">
                      <p class="truncate text-sm font-bold" style="color: var(--dm-text)">{{ p.displayName }}</p>
                      <p class="font-mono text-xs" style="color: var(--dm-text-muted)">&#64;{{ p.username }}</p>
                    </div>
                  </a>
                } @empty {
                  <p class="col-span-full py-10 text-center text-sm" style="color: var(--dm-text-muted)">
                    Not following anyone yet.
                  </p>
                }
              </div>
            }
          }
        </div>
      } @else {
        <div class="dm-card rounded-2xl p-12 text-center">
          <p class="font-display text-xl font-bold" style="color: var(--dm-text)">Profile not found</p>
          <a routerLink="/activities" class="dm-btn-primary mt-4 inline-flex rounded-xl px-5 py-2.5 text-xs">
            Back to Meetups
          </a>
        </div>
      }
    </div>
  `,
})
export class ProfilePageComponent {
  private readonly api = inject(ProfilesApiService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthStore);

  readonly username = input.required<string>();

  readonly profile = signal<UserProfile | null>(null);
  readonly userActivities = signal<UserActivity[]>([]);
  readonly followList = signal<UserProfile[]>([]);
  readonly loading = signal(true);
  readonly activeTab = signal<ProfileTab>('events');
  readonly activePredicate = signal<ActivityPredicate>('future');
  readonly editingBio = signal(false);
  readonly savingBio = signal(false);
  readonly followBusy = signal(false);
  readonly uploadingPhoto = signal(false);

  editDisplayName = '';
  editBio = '';

  readonly tabs: { label: string; value: ProfileTab }[] = [
    { label: 'Events', value: 'events' },
    { label: 'Photos', value: 'photos' },
    { label: 'Followers', value: 'followers' },
    { label: 'Following', value: 'following' },
  ];

  readonly predicates: { label: string; value: ActivityPredicate }[] = [
    { label: 'Upcoming', value: 'future' },
    { label: 'Hosting', value: 'hosting' },
    { label: 'Past', value: 'past' },
  ];

  readonly isOwnProfile = computed(
    () =>
      !!this.auth.user()?.username &&
      this.auth.user()?.username.toLowerCase() === this.username().toLowerCase(),
  );

  constructor() {
    effect(() => {
      const uname = this.username();
      if (uname) {
        void this.loadProfile(uname);
      }
    });
  }

  async loadProfile(uname: string): Promise<void> {
    this.loading.set(true);
    try {
      const p = await firstValueFrom(this.api.get(uname));
      this.profile.set(p);
      this.editDisplayName = p.displayName;
      this.editBio = p.bio ?? '';
      await this.loadEvents('future');
    } catch {
      this.profile.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  async switchTab(tab: ProfileTab): Promise<void> {
    this.activeTab.set(tab);
    const uname = this.username();
    if (tab === 'followers' || tab === 'following') {
      try {
        this.followList.set(await firstValueFrom(this.api.followList(uname, tab)));
      } catch {
        this.followList.set([]);
      }
    }
  }

  async loadEvents(predicate: ActivityPredicate): Promise<void> {
    this.activePredicate.set(predicate);
    try {
      this.userActivities.set(
        await firstValueFrom(this.api.activities(this.username(), predicate)),
      );
    } catch {
      this.userActivities.set([]);
    }
  }

  async saveBio(): Promise<void> {
    this.savingBio.set(true);
    try {
      await firstValueFrom(
        this.api.edit({ displayName: this.editDisplayName.trim(), bio: this.editBio.trim() }),
      );
      this.toast.success('Profile updated.');
      this.editingBio.set(false);
      await this.loadProfile(this.username());
      await this.auth.refreshUser();
    } catch {
      this.toast.error('Could not save profile changes.');
    } finally {
      this.savingBio.set(false);
    }
  }

  async toggleFollow(): Promise<void> {
    this.followBusy.set(true);
    try {
      await firstValueFrom(this.api.followToggle(this.username()));
      await this.loadProfile(this.username());
    } catch {
      this.toast.error('Could not update follow status.');
    } finally {
      this.followBusy.set(false);
    }
  }

  async uploadPhoto(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingPhoto.set(true);
    try {
      await firstValueFrom(this.api.uploadPhoto(file));
      this.toast.success('Photo uploaded.');
      await this.loadProfile(this.username());
    } catch {
      this.toast.error('Photo upload failed.');
    } finally {
      this.uploadingPhoto.set(false);
    }
  }

  async setMainPhoto(photoId: string): Promise<void> {
    try {
      await firstValueFrom(this.api.setMainPhoto(photoId));
      this.toast.success('Primary avatar updated.');
      await this.loadProfile(this.username());
      await this.auth.refreshUser();
    } catch {
      this.toast.error('Could not update main photo.');
    }
  }

  async deletePhoto(photoId: string): Promise<void> {
    try {
      await firstValueFrom(this.api.deletePhoto(photoId));
      this.toast.info('Photo deleted.');
      await this.loadProfile(this.username());
    } catch {
      this.toast.error('Could not delete photo.');
    }
  }

  coverOf(ev: UserActivity): string {
    return getCategoryImage(ev.category, ev.image);
  }
}
