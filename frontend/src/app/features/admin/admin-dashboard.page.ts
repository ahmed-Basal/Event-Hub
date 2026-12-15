import { CurrencyPipe, DatePipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { AdminStore } from './admin.store';

type AdminTab = 'events' | 'orders' | 'users' | 'audit';

@Component({
  selector: 'dm-admin-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AdminStore],
  imports: [RouterLink, DatePipe, CurrencyPipe, UpperCasePipe, IconComponent],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <!-- Header -->
      <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div
            class="mb-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase"
            style="background: var(--dm-indigo-soft); color: var(--dm-indigo)"
          >
            <dm-icon name="shield" [size]="12" />
            <span>Governance &amp; Operations</span>
          </div>
          <h1 class="font-display text-3xl font-extrabold" style="color: var(--dm-text)">
            Admin Command Center
          </h1>
        </div>

        <button
          type="button"
          (click)="store.loadAll()"
          class="dm-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs"
        >
          <dm-icon name="refresh" [size]="14" />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      <!-- KPI Strip -->
      @if (store.dashboard(); as dash) {
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div class="dm-card rounded-2xl p-5">
            <p class="text-xs font-semibold uppercase" style="color: var(--dm-text-muted)">Revenue</p>
            <p class="font-display mt-2 text-2xl font-extrabold tabular-nums" style="color: var(--dm-primary)">
              {{ dash.kpis.totalRevenue | currency: 'USD' : 'symbol' : '1.0-0' }}
            </p>
          </div>
          <div class="dm-card rounded-2xl p-5">
            <p class="text-xs font-semibold uppercase" style="color: var(--dm-text-muted)">Paid Orders</p>
            <p class="font-display mt-2 text-2xl font-extrabold tabular-nums" style="color: var(--dm-text)">
              {{ dash.kpis.paidOrdersCount }}
            </p>
          </div>
          <div class="dm-card rounded-2xl p-5">
            <p class="text-xs font-semibold uppercase" style="color: var(--dm-text-muted)">Total Users</p>
            <p class="font-display mt-2 text-2xl font-extrabold tabular-nums" style="color: var(--dm-text)">
              {{ dash.kpis.totalUsers }}
            </p>
          </div>
          <div class="dm-card rounded-2xl p-5">
            <p class="text-xs font-semibold uppercase" style="color: var(--dm-text-muted)">Active Events</p>
            <p class="font-display mt-2 text-2xl font-extrabold tabular-nums" style="color: var(--dm-indigo)">
              {{ dash.kpis.activeEventsCount }}
            </p>
          </div>
          <div class="dm-card rounded-2xl p-5">
            <p class="text-xs font-semibold uppercase" style="color: var(--dm-text-muted)">Cancelled</p>
            <p class="font-display mt-2 text-2xl font-extrabold tabular-nums" style="color: var(--dm-accent)">
              {{ dash.kpis.cancelledEventsCount }}
            </p>
          </div>
        </div>

        <!-- Track Analytics Breakdown -->
        @if (dash.trackAnalytics.length > 0) {
          <section class="dm-card mt-6 rounded-2xl p-5">
            <h2 class="font-display mb-4 text-sm font-bold uppercase" style="color: var(--dm-text)">
              Track Performance
            </h2>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              @for (track of dash.trackAnalytics; track track.track) {
                <div class="rounded-xl border p-3.5" style="background: var(--dm-surface-2); border-color: var(--dm-border)">
                  <p class="font-mono text-xs font-bold uppercase" style="color: var(--dm-primary)">
                    {{ track.track }}
                  </p>
                  <p class="mt-1 text-sm font-bold tabular-nums" style="color: var(--dm-text)">
                    {{ track.eventsCount }} {{ track.eventsCount === 1 ? 'event' : 'events' }} · {{ track.attendeesCount }} {{ track.attendeesCount === 1 ? 'attendee' : 'attendees' }}
                  </p>
                  <p class="mt-0.5 font-mono text-xs tabular-nums" style="color: var(--dm-text-muted)">
                    {{ track.revenue | currency: 'USD' : 'symbol' : '1.0-0' }} revenue
                  </p>
                </div>
              }
            </div>
          </section>
        }
      }

      <!-- Tabs -->
      <div class="mt-7 flex flex-wrap gap-2 border-b pb-3" style="border-color: var(--dm-border)">
        @for (t of tabs; track t.value) {
          <button
            type="button"
            (click)="activeTab.set(t.value)"
            class="rounded-xl px-4 py-2 text-xs font-bold transition"
            [style.background]="activeTab() === t.value ? 'var(--dm-primary)' : 'var(--dm-surface)'"
            [style.color]="activeTab() === t.value ? 'var(--dm-primary-ink)' : 'var(--dm-text-secondary)'"
          >
            {{ t.label }}
          </button>
        }
      </div>

      <!-- Tab Content -->
      <div class="dm-card mt-5 overflow-hidden rounded-2xl">
        @if (store.loading()) {
          <div class="p-10 text-center text-sm" style="color: var(--dm-text-muted)">
            Loading telemetry...
          </div>
        } @else {
          @switch (activeTab()) {
            @case ('events') {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b font-mono text-[11px] uppercase" style="background: var(--dm-surface-2); border-color: var(--dm-border); color: var(--dm-text-muted)">
                    <tr>
                      <th class="px-5 py-3.5">Event</th>
                      <th class="px-5 py-3.5">Host</th>
                      <th class="px-5 py-3.5">Date</th>
                      <th class="px-5 py-3.5">Attendees</th>
                      <th class="px-5 py-3.5">Status</th>
                      <th class="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y" style="border-color: var(--dm-border)">
                    @for (ev of store.dashboard()?.activities ?? []; track ev.id) {
                      <tr>
                        <td class="px-5 py-3.5">
                          <a [routerLink]="['/activities', ev.id]" class="font-bold hover:underline" style="color: var(--dm-text)">
                            {{ ev.title }}
                          </a>
                          <p class="font-mono text-[11px] uppercase" style="color: var(--dm-text-muted)">
                            {{ ev.category }} · {{ ev.city }}
                          </p>
                        </td>
                        <td class="px-5 py-3.5 text-xs" style="color: var(--dm-text-secondary)">{{ ev.hostDisplayName }}</td>
                        <td class="px-5 py-3.5 font-mono text-xs tabular-nums" style="color: var(--dm-text-secondary)">
                          {{ ev.date | date: 'MMM dd, y' }}
                        </td>
                        <td class="px-5 py-3.5 font-mono text-xs tabular-nums" style="color: var(--dm-text)">
                          {{ ev.attendeesCount }}
                        </td>
                        <td class="px-5 py-3.5">
                          <span
                            class="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                            [style.background]="ev.isCancelled ? 'var(--dm-accent-soft)' : 'var(--dm-primary-soft)'"
                            [style.color]="ev.isCancelled ? 'var(--dm-accent)' : 'var(--dm-primary)'"
                          >
                            {{ ev.isCancelled ? 'Cancelled' : 'Active' }}
                          </span>
                        </td>
                        <td class="px-5 py-3.5 text-right">
                          <div class="inline-flex gap-2">
                            <button
                              type="button"
                              [disabled]="store.busyId() === ev.id"
                              (click)="store.toggleCancelActivity(ev.id)"
                              class="dm-btn-secondary rounded-lg px-3 py-1.5 text-xs"
                            >
                              {{ ev.isCancelled ? 'Restore' : 'Cancel' }}
                            </button>
                            <button
                              type="button"
                              [disabled]="store.busyId() === ev.id"
                              (click)="store.deleteActivity(ev.id)"
                              class="dm-btn-danger rounded-lg px-3 py-1.5 text-xs"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            @case ('orders') {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b font-mono text-[11px] uppercase" style="background: var(--dm-surface-2); border-color: var(--dm-border); color: var(--dm-text-muted)">
                    <tr>
                      <th class="px-5 py-3.5">Event</th>
                      <th class="px-5 py-3.5">Buyer</th>
                      <th class="px-5 py-3.5">Amount</th>
                      <th class="px-5 py-3.5">Status</th>
                      <th class="px-5 py-3.5 text-right">Refund</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y" style="border-color: var(--dm-border)">
                    @for (order of store.dashboard()?.orders ?? []; track order.id) {
                      <tr>
                        <td class="px-5 py-3.5 font-semibold" style="color: var(--dm-text)">{{ order.activityTitle }}</td>
                        <td class="px-5 py-3.5 text-xs" style="color: var(--dm-text-secondary)">
                          {{ order.buyerDisplayName }}
                          @if (order.buyerEmail) {
                            <span class="block font-mono text-[10px]" style="color: var(--dm-text-muted)">{{ order.buyerEmail }}</span>
                          }
                        </td>
                        <td class="px-5 py-3.5 font-mono text-xs font-bold tabular-nums" style="color: var(--dm-text)">
                          {{ order.amount }} {{ order.currency | uppercase }}
                        </td>
                        <td class="px-5 py-3.5 font-mono text-xs uppercase" style="color: var(--dm-primary)">
                          {{ order.status }}
                        </td>
                        <td class="px-5 py-3.5 text-right">
                          @if (order.status.toLowerCase() === 'paid') {
                            <button
                              type="button"
                              [disabled]="store.busyId() === order.id"
                              (click)="store.refundOrder(order.id)"
                              class="dm-btn-danger rounded-lg px-3 py-1.5 text-xs"
                            >
                              Issue Refund
                            </button>
                          } @else {
                            <span class="text-xs" style="color: var(--dm-text-muted)">—</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            @case ('users') {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="border-b font-mono text-[11px] uppercase" style="background: var(--dm-surface-2); border-color: var(--dm-border); color: var(--dm-text-muted)">
                    <tr>
                      <th class="px-5 py-3.5">User</th>
                      <th class="px-5 py-3.5">Email</th>
                      <th class="px-5 py-3.5">RBAC Roles (Click to Toggle)</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y" style="border-color: var(--dm-border)">
                    @for (user of store.users(); track user.id) {
                      <tr>
                        <td class="px-5 py-3.5">
                          <a [routerLink]="['/profiles', user.username]" class="font-bold hover:underline" style="color: var(--dm-text)">
                            {{ user.displayName }}
                          </a>
                          <span class="block font-mono text-[11px]" style="color: var(--dm-text-muted)">&#64;{{ user.username }}</span>
                        </td>
                        <td class="px-5 py-3.5 font-mono text-xs" style="color: var(--dm-text-secondary)">
                          {{ user.email || '—' }}
                        </td>
                        <td class="px-5 py-3.5">
                          <div class="flex flex-wrap gap-1.5">
                            @for (role of availableRoles; track role) {
                              <button
                                type="button"
                                [disabled]="store.busyId() === user.id"
                                (click)="store.toggleUserRole(user, role)"
                                class="rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition"
                                [style.background]="user.roles.includes(role) ? 'var(--dm-primary)' : 'var(--dm-surface-2)'"
                                [style.color]="user.roles.includes(role) ? 'var(--dm-primary-ink)' : 'var(--dm-text-muted)'"
                                [style.borderColor]="user.roles.includes(role) ? 'var(--dm-primary)' : 'var(--dm-border)'"
                              >
                                {{ role }}
                              </button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            @case ('audit') {
              <div class="divide-y" style="border-color: var(--dm-border)">
                @for (log of store.auditLogs(); track log.id) {
                  <div class="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center">
                    <div>
                      <span
                        class="rounded px-2 py-0.5 font-mono text-[11px] font-bold"
                        style="background: var(--dm-surface-2); color: var(--dm-primary)"
                      >
                        {{ log.action }}
                      </span>
                      <span class="ml-2 text-xs font-semibold" style="color: var(--dm-text)">
                        {{ log.entityType }} · {{ log.entityId }}
                      </span>
                      <p class="mt-1 font-mono text-[11px]" style="color: var(--dm-text-muted)">
                        Actor: {{ log.actorUsername || log.actorUserId }}
                        @if (log.ipAddress) {
                          · IP: {{ log.ipAddress }}
                        }
                      </p>
                    </div>
                    <span class="font-mono text-xs tabular-nums" style="color: var(--dm-text-muted)">
                      {{ log.timestampUtc | date: 'MMM dd, HH:mm:ss' }}
                    </span>
                  </div>
                } @empty {
                  <p class="p-8 text-center text-sm" style="color: var(--dm-text-muted)">
                    No audit entries recorded yet.
                  </p>
                }
              </div>
            }
          }
        }
      </div>
    </div>
  `,
})
export class AdminDashboardPageComponent implements OnInit {
  readonly store = inject(AdminStore);
  readonly activeTab = signal<AdminTab>('events');
  readonly availableRoles = ['User', 'Moderator', 'Organizer', 'Admin'];

  readonly tabs: { label: string; value: AdminTab }[] = [
    { label: 'Events Moderation', value: 'events' },
    { label: 'Orders & Refunds', value: 'orders' },
    { label: 'Users & RBAC', value: 'users' },
    { label: 'Audit Logs', value: 'audit' },
  ];

  ngOnInit(): void {
    void this.store.loadAll();
  }
}
