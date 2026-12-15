import { DatePipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaymentsApiService } from '../../core/api/payments.api';
import { formatActivityPrice } from '../../core/models/activity.helpers';
import { MyOrderDto } from '../../core/models/domain.models';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-tickets-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, UpperCasePipe, IconComponent],
  template: `
    <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="font-display text-3xl font-extrabold" style="color: var(--dm-text)">
            Ticket Wallet
          </h1>
          <p class="mt-1 text-sm" style="color: var(--dm-text-secondary)">
            Your verified event passes, venue QR check-in codes, and payment history.
          </p>
        </div>

        <a routerLink="/activities" class="dm-btn-secondary rounded-xl px-4 py-2 text-xs">
          Explore More Events
        </a>
      </div>

      @if (loading()) {
        <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
          @for (n of [1, 2]; track n) {
            <div class="dm-card h-56 animate-pulse rounded-2xl"></div>
          }
        </div>
      } @else if (orders().length > 0) {
        <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
          @for (order of orders(); track order.id) {
            <article class="dm-card flex flex-col justify-between overflow-hidden rounded-2xl">
              <div class="p-5">
                <div class="flex items-start justify-between gap-3">
                  <span
                    class="rounded-full px-2.5 py-1 font-mono text-[11px] font-bold uppercase"
                    [style.background]="statusBg(order.status)"
                    [style.color]="statusColor(order.status)"
                  >
                    {{ order.checkedInAtUtc ? 'CHECKED IN' : (order.status | uppercase) }}
                  </span>
                  <span class="font-mono text-sm font-bold tabular-nums" style="color: var(--dm-text)">
                    {{ formatPrice(order.amount, order.currency) }}
                  </span>
                </div>

                <a
                  [routerLink]="['/activities', order.activityId]"
                  class="font-display mt-3 block text-lg font-bold transition hover:opacity-80"
                  style="color: var(--dm-text)"
                >
                  {{ order.activityTitle }}
                </a>

                <p class="mt-1 font-mono text-xs tabular-nums" style="color: var(--dm-text-muted)">
                  Purchased {{ (order.paidAt || order.createdAt) | date: 'MMM dd, y · HH:mm' }}
                </p>
              </div>

              <!-- Perforated Ticket Stub -->
              <div
                class="flex items-center justify-between gap-4 border-t border-dashed px-5 py-4"
                style="background: var(--dm-surface-2); border-color: var(--dm-border-strong)"
              >
                @if (order.checkInCode) {
                  <div>
                    <p class="text-[10px] font-bold tracking-wider uppercase" style="color: var(--dm-text-muted)">
                      Check-In Pass Code
                    </p>
                    <p class="mt-0.5 font-mono text-base font-extrabold tracking-wider" style="color: var(--dm-primary)">
                      {{ order.checkInCode }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="copyCode(order.checkInCode)"
                    class="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs"
                  >
                    <dm-icon name="copy" [size]="14" />
                    <span>Copy</span>
                  </button>
                } @else if (order.status.toLowerCase() === 'pending') {
                  <span class="text-xs" style="color: var(--dm-amber)">Payment pending confirmation</span>
                  <a
                    routerLink="/payment/checkout"
                    [queryParams]="{ orderId: order.id, activityId: order.activityId }"
                    class="dm-btn-primary rounded-xl px-3.5 py-2 text-xs"
                  >
                    Complete Checkout
                  </a>
                } @else {
                  <span class="text-xs" style="color: var(--dm-text-muted)">No active check-in code</span>
                }
              </div>
            </article>
          }
        </div>
      } @else {
        <div class="dm-card rounded-2xl p-12 text-center">
          <div
            class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style="background: var(--dm-primary-soft); color: var(--dm-primary)"
          >
            <dm-icon name="ticket" [size]="22" />
          </div>
          <h2 class="font-display mt-4 text-lg font-bold" style="color: var(--dm-text)">
            No paid tickets yet
          </h2>
          <p class="mt-1.5 text-sm" style="color: var(--dm-text-secondary)">
            Paid meetup passes and QR check-in codes appear here immediately after checkout.
          </p>
          <a routerLink="/activities" class="dm-btn-primary mt-6 inline-flex rounded-xl px-5 py-2.5 text-xs">
            Discover Paid &amp; Free Meetups
          </a>
        </div>
      }
    </div>
  `,
})
export class TicketsPageComponent implements OnInit {
  private readonly paymentsApi = inject(PaymentsApiService);
  private readonly toast = inject(ToastService);

  readonly orders = signal<MyOrderDto[]>([]);
  readonly loading = signal(true);

  async ngOnInit(): Promise<void> {
    try {
      const list = await firstValueFrom(this.paymentsApi.getMyOrders());
      this.orders.set(list);
    } catch {
      this.orders.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  formatPrice(amount: number, currency: string): string {
    return formatActivityPrice(amount, currency);
  }

  statusBg(status: string): string {
    const s = status.toLowerCase();
    if (s === 'paid' || s === 'completed') return 'var(--dm-primary-soft)';
    if (s === 'refunded' || s === 'expired' || s === 'failed') return 'var(--dm-accent-soft)';
    return 'var(--dm-amber-soft)';
  }

  statusColor(status: string): string {
    const s = status.toLowerCase();
    if (s === 'paid' || s === 'completed') return 'var(--dm-primary)';
    if (s === 'refunded' || s === 'expired' || s === 'failed') return 'var(--dm-accent)';
    return 'var(--dm-amber)';
  }

  async copyCode(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.toast.success(`Copied ${code} to clipboard.`);
    } catch {
      this.toast.info(code, 'Pass Code');
    }
  }
}
