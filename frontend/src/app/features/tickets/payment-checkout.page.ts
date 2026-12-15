import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaymentsApiService } from '../../core/api/payments.api';
import { formatActivityPrice } from '../../core/models/activity.helpers';
import { OrderStatusResult } from '../../core/models/domain.models';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-payment-checkout-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div class="dm-card overflow-hidden rounded-3xl p-7">
        <div
          class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase"
          style="background: var(--dm-amber-soft); color: var(--dm-amber)"
        >
          <dm-icon name="lock" [size]="12" />
          <span>Sandbox Demo Checkout</span>
        </div>

        <h1 class="font-display mt-4 text-2xl font-extrabold" style="color: var(--dm-text)">
          Complete Your Ticket Reservation
        </h1>
        <p class="mt-1.5 text-sm" style="color: var(--dm-text-secondary)">
          No real card is charged. Confirming generates a real <span class="font-mono">DEVMEET-*</span> check-in code under transaction-safe seat locks.
        </p>

        @if (status(); as order) {
          <div
            class="mt-6 space-y-2.5 rounded-2xl border p-4 text-sm"
            style="background: var(--dm-surface-2); border-color: var(--dm-border)"
          >
            <div class="flex justify-between">
              <span style="color: var(--dm-text-secondary)">Event</span>
              <span class="font-bold" style="color: var(--dm-text)">{{ order.activityTitle }}</span>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--dm-text-secondary)">Amount</span>
              <span class="font-mono font-bold tabular-nums" style="color: var(--dm-primary)">
                {{ formatPrice(order.amount, order.currency) }}
              </span>
            </div>
            <div class="flex justify-between">
              <span style="color: var(--dm-text-secondary)">Order ID</span>
              <span class="font-mono text-xs" style="color: var(--dm-text-muted)">{{ order.orderId }}</span>
            </div>
          </div>
        }

        <div class="mt-6 space-y-2.5">
          <button
            type="button"
            [disabled]="processing() || !orderId()"
            (click)="completeSandbox()"
            class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm disabled:opacity-45"
          >
            <dm-icon name="check-circle" [size]="16" />
            <span>{{ processing() ? 'Confirming Order...' : 'Confirm Sandbox Payment' }}</span>
          </button>

          <a
            routerLink="/activities"
            class="dm-btn-secondary flex w-full items-center justify-center rounded-xl px-5 py-2.5 text-xs"
          >
            Cancel &amp; Return
          </a>
        </div>
      </div>
    </div>
  `,
})
export class PaymentCheckoutPageComponent implements OnInit {
  private readonly paymentsApi = inject(PaymentsApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly orderId = input<string>();
  readonly status = signal<OrderStatusResult | null>(null);
  readonly processing = signal(false);

  async ngOnInit(): Promise<void> {
    const id = this.orderId();
    if (!id) return;
    try {
      const res = await firstValueFrom(this.paymentsApi.getOrderStatus(id));
      this.status.set(res);
    } catch {
      // Ignore
    }
  }

  async completeSandbox(): Promise<void> {
    const id = this.orderId();
    if (!id) return;
    this.processing.set(true);
    try {
      await firstValueFrom(this.paymentsApi.sandboxComplete(id));
      this.toast.success('Ticket confirmed and issued!');
      await this.router.navigate(['/payment/success'], {
        queryParams: { orderId: id },
      });
    } catch {
      this.toast.error('Could not complete sandbox order.');
    } finally {
      this.processing.set(false);
    }
  }

  formatPrice(amount: number, currency: string): string {
    return formatActivityPrice(amount, currency);
  }
}
