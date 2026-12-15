import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <footer class="mt-20 border-t" style="background: var(--dm-bg-subtle); border-color: var(--dm-border)">
      <div class="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 py-10 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div>
          <div class="flex items-center gap-2.5">
            <span
              class="flex h-8 w-8 items-center justify-center rounded-lg"
              style="background: var(--dm-primary); color: var(--dm-primary-ink)"
            >
              <dm-icon name="users" [size]="16" />
            </span>
            <span class="font-display text-base font-extrabold" style="color: var(--dm-text)">
              DevMeet
            </span>
          </div>
          <p class="mt-2 max-w-md text-xs leading-relaxed" style="color: var(--dm-text-secondary)">
            Engineering meetups, concurrency-safe ticketing, live SignalR Q&amp;A, and real-time community operations powered by Angular Signals &amp; .NET 11.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-6 text-xs font-semibold" style="color: var(--dm-text-secondary)">
          <a routerLink="/activities" class="transition hover:opacity-80">Discover</a>
          <a routerLink="/tickets" class="transition hover:opacity-80">Ticket Wallet</a>
          @if (auth.isOrganizer()) {
            <a routerLink="/create-activity" class="transition hover:opacity-80">Host Event</a>
          }
          @if (auth.user(); as user) {
            <a [routerLink]="['/profiles', user.username]" class="transition hover:opacity-80">My Profile</a>
          } @else {
            <a routerLink="/login" class="transition hover:opacity-80">Sign In</a>
          }
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  readonly auth = inject(AuthStore);
}
