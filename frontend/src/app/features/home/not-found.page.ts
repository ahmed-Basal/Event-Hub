import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p class="font-mono text-sm font-bold tracking-widest uppercase" style="color: var(--dm-primary)">
        404 · Route Not Found
      </p>
      <h1 class="font-display mt-3 text-4xl font-extrabold" style="color: var(--dm-text)">
        This session moved or does not exist
      </h1>
      <p class="mt-3 text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
        Head back to the discovery feed to browse live meetups, interactive maps, and upcoming sessions.
      </p>
      <a
        routerLink="/activities"
        class="dm-btn-primary mt-7 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm"
      >
        <span>Browse Meetups</span>
        <dm-icon name="arrow-right" [size]="16" />
      </a>
    </div>
  `,
})
export class NotFoundPageComponent {}
