import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PaymentsApiService } from '../../core/api/payments.api';
import { OrderStatusResult } from '../../core/models/domain.models';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-payment-success-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
      <div class="dm-card rounded-3xl p-8">
        <div
          class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
          style="background: var(--dm-primary-soft); color: var(--dm-primary)"
        >
          <dm-icon name="check-circle" [size]="28" />
        </div>
        <h1 class="font-display mt-5 text-2xl font-extrabold" style="color: var(--dm-text)">
          Seat Confirmed!
        </h1>
        <p class="mt-2 text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
          Your ticket pass has been issued and added to your wallet.
          @if (order(); as o) {
            We'll see you at <strong style="color: var(--dm-text)">{{ o.activityTitle }}</strong>.
          }
        </p>

        <div class="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <a routerLink="/tickets" class="dm-btn-primary rounded-xl px-5 py-3 text-sm">
            Open Ticket Wallet
          </a>
          <a routerLink="/activities" class="dm-btn-secondary rounded-xl px-5 py-3 text-sm">
            Browse More Meetups
          </a>
        </div>
      </div>
    </div>
  `,
})
export class PaymentSuccessPageComponent implements OnInit {
  private readonly paymentsApi = inject(PaymentsApiService);
  readonly orderId = input<string>();
  readonly order = signal<OrderStatusResult | null>(null);

  async ngOnInit(): Promise<void> {
    const id = this.orderId();
    if (!id) return;
    try {
      this.order.set(await firstValueFrom(this.paymentsApi.getOrderStatus(id)));
    } catch {
      // Ignore
    }
  }
}
