import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../../core/auth/auth.store';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-register-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div class="dm-card w-full rounded-3xl p-7 text-center sm:p-8">
        <div
          class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style="background: var(--dm-primary); color: var(--dm-primary-ink)"
        >
          <dm-icon name="users" [size]="22" />
        </div>
        <h1 class="font-display mt-5 text-2xl font-extrabold" style="color: var(--dm-text)">
          Create Your DevMeet Account
        </h1>
        <p class="mt-2 text-sm leading-relaxed" style="color: var(--dm-text-secondary)">
          @if (isDemoMode) {
            This live portfolio environment comes pre-seeded with Admin, Organizer, Host, and Attendee accounts for instant 1-click access.
          } @else {
            Account creation is secured through Keycloak OIDC PKCE so passwords and MFA keys never touch the frontend bundle.
          }
        </p>

        @if (isDemoMode) {
          <a
            routerLink="/login"
            class="dm-btn-primary mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
          >
            <span>Open 1-Click Demo Role Login</span>
            <dm-icon name="arrow-right" [size]="15" />
          </a>
        } @else {
          <button
            type="button"
            (click)="registerWithKeycloak()"
            class="dm-btn-primary mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
          >
            <span>Register via Keycloak SSO</span>
            <dm-icon name="arrow-right" [size]="15" />
          </button>
        }

        <p class="mt-6 text-xs" style="color: var(--dm-text-secondary)">
          Already have an account?
          <a routerLink="/login" class="font-bold hover:underline" style="color: var(--dm-primary)">
            Sign in instead
          </a>
        </p>
      </div>
    </div>
  `,
})
export class RegisterPageComponent {
  private readonly auth = inject(AuthStore);
  readonly isDemoMode = environment.authMode === 'demo';

  registerWithKeycloak(): void {
    void this.auth.loginWithKeycloakPkce('/activities');
  }
}
