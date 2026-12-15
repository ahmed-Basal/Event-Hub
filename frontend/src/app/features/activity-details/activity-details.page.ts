import { DatePipe, UpperCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ActivitiesApiService } from '../../core/api/activities.api';
import { PaymentsApiService } from '../../core/api/payments.api';
import { AuthStore } from '../../core/auth/auth.store';
import {
  formatActivityPrice,
  getAvailabilityInfo,
  getCategoryImage,
} from '../../core/models/activity.helpers';
import { Activity } from '../../core/models/domain.models';
import { CommentsHubService } from '../../core/realtime/comments-hub.service';
import { BookmarksService } from '../../core/services/bookmarks.service';
import { ToastService } from '../../core/services/toast.service';
import { LeafletMapComponent } from '../../shared/components/leaflet-map/leaflet-map.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-activity-details-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CommentsHubService],
  imports: [
    RouterLink,
    FormsModule,
    DatePipe,
    UpperCasePipe,
    LeafletMapComponent,
    IconComponent,
  ],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      @if (loading()) {
        <div class="dm-card h-[420px] animate-pulse rounded-3xl"></div>
      } @else if (activity(); as ev) {
        @let avail = availability();

        <!-- Hero Banner -->
        <div class="dm-card overflow-hidden rounded-3xl">
          <div class="relative aspect-[21/8] min-h-[260px] w-full overflow-hidden">
            <img
              [src]="coverUrl()"
              [alt]="ev.title"
              class="h-full w-full object-cover"
            />
            <div
              class="absolute inset-0"
              style="background: linear-gradient(180deg, rgba(11,13,18,0.42) 0%, rgba(11,13,18,0.82) 55%, rgba(11,13,18,0.95) 100%)"
            ></div>

            <div class="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <div class="mb-3 flex flex-wrap items-center gap-2">
                <span
                  class="rounded-md px-2.5 py-1 font-mono text-xs font-bold uppercase text-white"
                  style="background: var(--dm-indigo)"
                >
                  {{ ev.category | uppercase }}
                </span>
                <span
                  class="rounded-md px-2.5 py-1 font-mono text-xs font-bold"
                  [style.background]="isPaid() ? 'var(--dm-amber)' : 'var(--dm-primary)'"
                  [style.color]="isPaid() ? '#0B0D12' : 'var(--dm-primary-ink)'"
                >
                  {{ priceLabel() }}
                </span>
                @if (ev.level) {
                  <span class="rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
                    {{ ev.level }}
                  </span>
                }
                @if (ev.isCancelled) {
                  <span
                    class="rounded-md px-2.5 py-1 text-xs font-bold uppercase text-white"
                    style="background: var(--dm-accent)"
                  >
                    Cancelled
                  </span>
                }
              </div>

              <h1 class="font-display text-2xl font-extrabold text-white sm:text-4xl">
                {{ ev.title }}
              </h1>

              <div class="mt-3 flex flex-wrap items-center gap-4 text-xs text-white/85 sm:text-sm">
                <span class="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <dm-icon name="calendar" [size]="15" />
                  {{ ev.date | date: 'EEEE, MMM dd, y · HH:mm' }}
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <dm-icon name="map-pin" [size]="15" />
                  {{ ev.venue }}, {{ ev.city }}
                </span>
                @if (ev.hostDisplayName) {
                  <a
                    [routerLink]="['/profiles', ev.hostUsername]"
                    class="inline-flex items-center gap-1.5 font-semibold text-emerald-300 hover:underline"
                  >
                    <dm-icon name="user" [size]="15" />
                    Hosted by {{ ev.hostDisplayName }}
                  </a>
                }
              </div>
            </div>
          </div>
        </div>

        <!-- Body Grid -->
        <div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <!-- Main Left 8 Cols -->
          <div class="space-y-7 lg:col-span-8">
            <!-- About -->
            <section class="dm-card rounded-2xl p-6">
              <h2 class="font-display text-lg font-bold" style="color: var(--dm-text)">
                About This Meetup
              </h2>
              <p class="mt-3 whitespace-pre-line text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
                {{ ev.description }}
              </p>

              @if (ev.tags.length > 0) {
                <div class="mt-5 flex flex-wrap gap-2">
                  @for (tag of ev.tags; track tag) {
                    <span
                      class="rounded-lg px-2.5 py-1 font-mono text-xs font-medium"
                      style="background: var(--dm-surface-2); color: var(--dm-text-secondary)"
                    >
                      #{{ tag }}
                    </span>
                  }
                </div>
              }
            </section>

            <!-- Venue Location Map (Deferred on Viewport!) -->
            <section class="dm-card rounded-2xl p-6">
              <div class="mb-4 flex items-center justify-between">
                <div>
                  <h2 class="font-display text-lg font-bold" style="color: var(--dm-text)">
                    Venue &amp; Directions
                  </h2>
                  <p class="mt-0.5 text-xs" style="color: var(--dm-text-secondary)">
                    {{ ev.venue }} · {{ ev.city }}
                  </p>
                </div>
                <span class="font-mono text-[11px] tabular-nums" style="color: var(--dm-text-muted)">
                  {{ ev.latitude.toFixed(4) }}, {{ ev.longitude.toFixed(4) }}
                </span>
              </div>

              @defer (on viewport) {
                <dm-leaflet-map
                  [activities]="[ev]"
                  [centerLat]="ev.latitude || 30.0444"
                  [centerLng]="ev.longitude || 31.2357"
                  [zoom]="14"
                  height="280px"
                />
              } @placeholder {
                <div class="h-[280px] animate-pulse rounded-2xl" style="background: var(--dm-surface-2)"></div>
              }
            </section>

            <!-- Live SignalR Q&A Thread -->
            <section class="dm-card rounded-2xl p-6">
              <div class="mb-5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                  <span style="color: var(--dm-primary)">
                    <dm-icon name="message" [size]="19" />
                  </span>
                  <h2 class="font-display text-lg font-bold" style="color: var(--dm-text)">
                    Live Session Q&amp;A
                  </h2>
                </div>

                <span
                  class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-bold"
                  [style.background]="commentsHub.isConnected() ? 'var(--dm-primary-soft)' : 'var(--dm-surface-2)'"
                  [style.color]="commentsHub.isConnected() ? 'var(--dm-primary)' : 'var(--dm-text-muted)'"
                >
                  <span
                    class="h-2 w-2 rounded-full"
                    [style.background]="commentsHub.isConnected() ? 'var(--dm-primary)' : 'var(--dm-text-muted)'"
                  ></span>
                  {{ commentsHub.isConnected() ? 'SIGNALR LIVE' : 'REST SYNC' }}
                </span>
              </div>

              @if (auth.isAuthenticated()) {
                <form (ngSubmit)="postComment()" class="mb-6 flex gap-2.5">
                  <input
                    type="text"
                    [(ngModel)]="commentDraft"
                    name="commentDraft"
                    placeholder="Ask the speaker a question or share a link..."
                    class="dm-input flex-1 rounded-xl px-4 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    [disabled]="commentsHub.isSending() || !commentDraft.trim()"
                    class="dm-btn-primary rounded-xl px-5 py-2.5 text-xs disabled:opacity-45"
                  >
                    {{ commentsHub.isSending() ? 'Sending...' : 'Post' }}
                  </button>
                </form>
              } @else {
                <div
                  class="mb-6 flex items-center justify-between rounded-xl border px-4 py-3 text-xs"
                  style="background: var(--dm-surface-2); border-color: var(--dm-border)"
                >
                  <span style="color: var(--dm-text-secondary)">Sign in to join the live SignalR Q&amp;A thread.</span>
                  <a routerLink="/login" class="font-bold hover:underline" style="color: var(--dm-primary)">
                    Sign In →
                  </a>
                </div>
              }

              <div class="space-y-3.5">
                @for (c of commentsHub.comments(); track c.id) {
                  <div
                    class="flex items-start gap-3 rounded-xl border p-3.5"
                    style="background: var(--dm-surface-2); border-color: var(--dm-border)"
                  >
                    <img
                      [src]="c.image || '/images/user.png'"
                      [alt]="c.displayName"
                      class="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <a
                          [routerLink]="['/profiles', c.username]"
                          class="text-xs font-bold hover:underline"
                          style="color: var(--dm-text)"
                        >
                          {{ c.displayName }}
                        </a>
                        <span class="font-mono text-[10px]" style="color: var(--dm-text-muted)">
                          {{ c.createdAt | date: 'MMM d, HH:mm' }}
                        </span>
                      </div>
                      <p class="mt-1 text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
                        {{ c.body }}
                      </p>
                    </div>
                  </div>
                } @empty {
                  <p class="py-6 text-center text-sm" style="color: var(--dm-text-muted)">
                    No questions yet. Start the discussion above!
                  </p>
                }
              </div>
            </section>
          </div>

          <!-- Right Sticky Action & Roster Sidebar (4 Cols) -->
          <aside class="space-y-6 lg:col-span-4">
            <!-- Ticket / RSVP Card -->
            <div class="dm-card sticky top-24 rounded-2xl p-6">
              <div class="flex items-center justify-between">
                <div>
                  <p class="text-xs font-semibold uppercase" style="color: var(--dm-text-muted)">
                    Admission
                  </p>
                  <p class="font-display mt-0.5 text-2xl font-extrabold tabular-nums" style="color: var(--dm-text)">
                    {{ priceLabel() }}
                  </p>
                </div>

                <button
                  type="button"
                  (click)="toggleBookmark()"
                  class="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs"
                >
                  <dm-icon [name]="saved() ? 'bookmark-filled' : 'bookmark'" [size]="14" />
                  <span>{{ saved() ? 'Saved' : 'Save' }}</span>
                </button>
              </div>

              <!-- Capacity Meter -->
              <div class="mt-5">
                <div class="flex items-center justify-between text-xs">
                  <span style="color: var(--dm-text-secondary)">
                    {{ ev.attendees.length }} confirmed
                    @if (ev.maxCapacity) {
                      / {{ ev.maxCapacity }} capacity
                    }
                  </span>
                  <span
                    class="font-mono font-bold tabular-nums"
                    [style.color]="avail.isFull ? 'var(--dm-accent)' : 'var(--dm-primary)'"
                  >
                    {{ avail.label }}
                  </span>
                </div>
                <div class="mt-2 h-2 w-full overflow-hidden rounded-full" style="background: var(--dm-surface-3)">
                  <div
                    class="h-full rounded-full transition-all"
                    [style.width.%]="avail.fillPercent"
                    [style.background]="avail.isFull ? 'var(--dm-accent)' : 'var(--dm-primary)'"
                  ></div>
                </div>
              </div>

              <!-- Primary Action Buttons -->
              <div class="mt-6 space-y-2.5">
                @if (!auth.isAuthenticated()) {
                  <a
                    routerLink="/login"
                    [queryParams]="{ returnTo: '/activities/' + ev.id }"
                    class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
                  >
                    <span>Sign In to Reserve</span>
                    <dm-icon name="arrow-right" [size]="15" />
                  </a>
                } @else if (isHost()) {
                  <a
                    [routerLink]="['/manage', ev.id]"
                    class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
                  >
                    <dm-icon name="edit" [size]="15" />
                    <span>Manage Event Details</span>
                  </a>
                  <button
                    type="button"
                    [disabled]="mutating()"
                    (click)="toggleAttendance()"
                    class="dm-btn-secondary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs"
                  >
                    <span>{{ ev.isCancelled ? 'Re-activate Meetup' : 'Cancel Meetup' }}</span>
                  </button>
                } @else if (ev.isCancelled) {
                  <div
                    class="rounded-xl border px-4 py-3 text-center text-xs font-semibold"
                    style="background: var(--dm-accent-soft); border-color: var(--dm-accent-border); color: var(--dm-accent)"
                  >
                    This meetup has been cancelled by the organizer.
                  </div>
                } @else if (isGoing()) {
                  <div
                    class="flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold"
                    style="background: var(--dm-primary-soft); border-color: var(--dm-primary-border); color: var(--dm-primary)"
                  >
                    <dm-icon name="check-circle" [size]="15" />
                    <span>You're Registered</span>
                  </div>
                  @if (isPaid()) {
                    <a
                      routerLink="/tickets"
                      class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs"
                    >
                      <dm-icon name="qr" [size]="15" />
                      <span>Open QR Ticket Wallet</span>
                    </a>
                  } @else {
                    <button
                      type="button"
                      [disabled]="mutating()"
                      (click)="toggleAttendance()"
                      class="dm-btn-secondary w-full rounded-xl px-4 py-2.5 text-xs"
                    >
                      {{ mutating() ? 'Updating...' : 'Cancel My RSVP' }}
                    </button>
                  }
                } @else if (isPaid() && !avail.isFull) {
                  <button
                    type="button"
                    [disabled]="mutating()"
                    (click)="startCheckout()"
                    class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm disabled:opacity-50"
                  >
                    <dm-icon name="ticket" [size]="16" />
                    <span>{{ mutating() ? 'Creating Session...' : 'Buy Ticket · ' + priceLabel() }}</span>
                  </button>
                } @else {
                  <button
                    type="button"
                    [disabled]="mutating()"
                    (click)="toggleAttendance()"
                    class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm disabled:opacity-50"
                  >
                    <span>
                      {{
                        mutating()
                          ? 'Processing...'
                          : ev.isWaitlisted
                            ? 'Leave Waitlist'
                            : avail.isFull
                              ? 'Join FIFO Waitlist'
                              : 'Claim Free Spot'
                      }}
                    </span>
                    <dm-icon name="arrow-right" [size]="15" />
                  </button>
                }
              </div>

              <!-- Organizer Door QR Check-In Tool -->
              @if (isHost() || auth.isAdmin()) {
                <div class="mt-6 border-t pt-5" style="border-color: var(--dm-border)">
                  <p class="flex items-center gap-1.5 text-xs font-bold uppercase" style="color: var(--dm-text)">
                    <dm-icon name="qr" [size]="14" />
                    <span>Venue Check-In Verification</span>
                  </p>
                  <form (ngSubmit)="verifyCheckIn()" class="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      [(ngModel)]="checkInCodeInput"
                      name="checkInCode"
                      placeholder="DEVMEET-XXXXXX"
                      class="dm-input flex-1 rounded-lg px-3 py-2 font-mono text-xs uppercase"
                    />
                    <button
                      type="submit"
                      [disabled]="checkingIn() || !checkInCodeInput.trim()"
                      class="dm-btn-secondary rounded-lg px-3 py-2 text-xs font-bold"
                    >
                      Verify
                    </button>
                  </form>
                </div>
              }

              <!-- Attendee Roster -->
              <div class="mt-6 border-t pt-5" style="border-color: var(--dm-border)">
                <div class="mb-3 flex items-center justify-between">
                  <h3 class="text-xs font-bold uppercase" style="color: var(--dm-text)">
                    Attendees ({{ ev.attendees.length }})
                  </h3>
                </div>
                <div class="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  @for (person of ev.attendees; track person.username) {
                    <a
                      [routerLink]="['/profiles', person.username]"
                      class="flex items-center justify-between rounded-xl px-2.5 py-2 transition hover:opacity-85"
                      style="background: var(--dm-surface-2)"
                    >
                      <div class="flex items-center gap-2.5">
                        <img
                          [src]="person.image || '/images/user.png'"
                          [alt]="person.displayName"
                          class="h-8 w-8 rounded-full object-cover"
                        />
                        <div>
                          <p class="text-xs font-bold" style="color: var(--dm-text)">
                            {{ person.displayName }}
                          </p>
                          <p class="font-mono text-[10px]" style="color: var(--dm-text-muted)">
                            &#64;{{ person.username }}
                          </p>
                        </div>
                      </div>
                      @if (person.isHost) {
                        <span
                          class="rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase"
                          style="background: var(--dm-indigo-soft); color: var(--dm-indigo)"
                        >
                          Host
                        </span>
                      }
                    </a>
                  }
                </div>
              </div>
            </div>
          </aside>
        </div>
      } @else {
        <div class="dm-card rounded-2xl p-12 text-center">
          <p class="font-display text-xl font-bold" style="color: var(--dm-text)">
            Meetup not found
          </p>
          <a routerLink="/activities" class="dm-btn-primary mt-5 inline-flex rounded-xl px-5 py-2.5 text-xs">
            Back to Meetups
          </a>
        </div>
      }
    </div>
  `,
})
export class ActivityDetailsPageComponent implements OnDestroy {
  private readonly api = inject(ActivitiesApiService);
  private readonly paymentsApi = inject(PaymentsApiService);
  private readonly router = inject(Router);
  private readonly bookmarks = inject(BookmarksService);
  private readonly toast = inject(ToastService);

  readonly auth = inject(AuthStore);
  readonly commentsHub = inject(CommentsHubService);

  // Router param component input binding!
  readonly id = input.required<string>();

  readonly activity = signal<Activity | null>(null);
  readonly loading = signal(true);
  readonly mutating = signal(false);
  readonly checkingIn = signal(false);

  commentDraft = '';
  checkInCodeInput = '';

  readonly coverUrl = computed(() => {
    const ev = this.activity();
    return ev ? getCategoryImage(ev.category, ev.image) : '/images/categoryImages/backend.jpg';
  });
  readonly isPaid = computed(() => (this.activity()?.price ?? 0) > 0);
  readonly priceLabel = computed(() =>
    formatActivityPrice(this.activity()?.price, this.activity()?.currency),
  );
  readonly availability = computed(() =>
    getAvailabilityInfo(
      this.activity() ?? { maxCapacity: null, attendees: [], waitlistCount: 0 },
    ),
  );
  readonly saved = computed(() =>
    this.activity() ? this.bookmarks.isSaved(this.activity()!.id) : false,
  );
  readonly isHost = computed(() => {
    const username = this.auth.user()?.username;
    return !!username && this.activity()?.hostUsername === username;
  });
  readonly isGoing = computed(() => {
    const username = this.auth.user()?.username;
    return !!username && !!this.activity()?.attendees.some((a) => a.username === username);
  });

  constructor() {
    effect(() => {
      const activityId = this.id();
      const authenticated = this.auth.isAuthenticated();
      if (activityId) {
        void this.loadDetails(activityId);
        void this.commentsHub.connect(activityId, authenticated);
      }
    });
  }

  ngOnDestroy(): void {
    this.commentsHub.disconnect();
  }

  async loadDetails(id: string): Promise<void> {
    this.loading.set(true);
    try {
      const data = await firstValueFrom(this.api.details(id));
      this.activity.set(data);
    } catch {
      this.activity.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  async toggleAttendance(): Promise<void> {
    const ev = this.activity();
    if (!ev) return;
    this.mutating.set(true);
    try {
      const msg = await firstValueFrom(this.api.attend(ev.id));
      const user = this.auth.user();
      if (user) {
        this.activity.update((prev) => {
          if (!prev) return prev;
          if (prev.hostUsername === user.username) {
            return { ...prev, isCancelled: !prev.isCancelled };
          }
          const alreadyGoing = prev.attendees.some((a) => a.username === user.username);
          if (alreadyGoing) {
            return {
              ...prev,
              attendees: prev.attendees.filter((a) => a.username !== user.username),
            };
          }
          const isFull = Boolean(prev.maxCapacity && prev.attendees.length >= prev.maxCapacity);
          if (isFull) {
            const nextWaitlisted = !prev.isWaitlisted;
            return {
              ...prev,
              isWaitlisted: nextWaitlisted,
              waitlistCount: Math.max(0, (prev.waitlistCount ?? 0) + (nextWaitlisted ? 1 : -1)),
            };
          }
          return {
            ...prev,
            attendees: [
              ...prev.attendees,
              {
                username: user.username,
                displayName: user.displayName,
                image: user.image ?? null,
                isHost: false,
                following: false,
                followersCount: 0,
                followingCount: 0,
              },
            ],
          };
        });
      }
      toastMessage(this.toast, msg || 'Attendance updated.');
      const fresh = await firstValueFrom(this.api.details(ev.id));
      this.activity.set(fresh);
    } catch {
      this.toast.error('Could not update attendance. Please try again.');
    } finally {
      this.mutating.set(false);
    }
  }

  async startCheckout(): Promise<void> {
    const ev = this.activity();
    if (!ev) return;
    this.mutating.set(true);
    try {
      const session = await firstValueFrom(this.paymentsApi.checkout(ev.id));
      if (session.isSandbox) {
        await this.router.navigate(['/payment/checkout'], {
          queryParams: { orderId: session.orderId, activityId: ev.id },
        });
      } else if (session.checkoutUrl) {
        window.location.href = session.checkoutUrl;
      }
    } catch {
      this.toast.error('Could not initialize ticket checkout session.');
    } finally {
      this.mutating.set(false);
    }
  }

  async postComment(): Promise<void> {
    if (!this.commentDraft.trim()) return;
    const text = this.commentDraft;
    this.commentDraft = '';
    await this.commentsHub.sendComment(text);
  }

  async verifyCheckIn(): Promise<void> {
    const code = this.checkInCodeInput.trim().toUpperCase();
    if (!code) return;
    this.checkingIn.set(true);
    try {
      const result = await firstValueFrom(this.paymentsApi.checkIn(code));
      this.toast.success(
        `Checked in ${result.attendeeDisplayName} (${result.checkInCode})`,
        'Ticket Verified',
      );
      this.checkInCodeInput = '';
    } catch {
      this.toast.error('Invalid or already used check-in code.', 'Check-In Rejected');
    } finally {
      this.checkingIn.set(false);
    }
  }

  toggleBookmark(): void {
    const ev = this.activity();
    if (!ev) return;
    const added = this.bookmarks.toggle(ev.id);
    this.toast.info(added ? 'Event saved.' : 'Removed from saved.');
  }
}

function toastMessage(toast: ToastService, msg: string) {
  toast.success(msg);
}
