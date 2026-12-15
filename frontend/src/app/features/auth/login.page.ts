import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { IconComponent } from '../../shared/ui/icon/icon.component';

@Component({
  selector: 'dm-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div class="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div class="dm-card w-full rounded-3xl p-7 sm:p-8">
        <div class="mb-6">
          <div
            class="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl"
            style="background: var(--dm-primary); color: var(--dm-primary-ink)"
          >
            <dm-icon name="lock" [size]="20" />
          </div>
          <h1 class="font-display text-2xl font-extrabold" style="color: var(--dm-text)">
            Sign in to DevMeet
          </h1>
          <p class="mt-1 text-sm" style="color: var(--dm-text-secondary)">
            Authenticate via Keycloak OIDC PKCE or your local credentials.
          </p>
        </div>

        <!-- Primary Keycloak OIDC PKCE Button -->
        <button
          type="button"
          (click)="loginWithPkce()"
          class="dm-btn-secondary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
        >
          <dm-icon name="shield" [size]="16" />
          <span>Continue with Keycloak SSO (PKCE)</span>
        </button>

        <div class="my-6 flex items-center gap-3 text-xs" style="color: var(--dm-text-muted)">
          <div class="h-px flex-1" style="background: var(--dm-border)"></div>
          <span>OR DIRECT CREDENTIALS</span>
          <div class="h-px flex-1" style="background: var(--dm-border)"></div>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          <label class="block">
            <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
              Username or Email
            </span>
            <input
              type="text"
              formControlName="email"
              autocomplete="username"
              placeholder="admin or you@example.com"
              class="dm-input w-full rounded-xl px-4 py-2.5 text-sm"
            />
          </label>

          <label class="block">
            <span class="mb-1.5 block text-xs font-semibold" style="color: var(--dm-text-secondary)">
              Password
            </span>
            <input
              type="password"
              formControlName="password"
              autocomplete="current-password"
              placeholder="Enter password"
              class="dm-input w-full rounded-xl px-4 py-2.5 text-sm"
            />
          </label>

          @if (auth.error()) {
            <div
              class="rounded-xl border px-3.5 py-2.5 text-xs font-medium"
              style="background: var(--dm-accent-soft); border-color: var(--dm-accent-border); color: var(--dm-accent)"
            >
              {{ auth.error() }}
            </div>
          }

          <button
            type="submit"
            [disabled]="auth.loading() || form.invalid"
            class="dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm disabled:opacity-45"
          >
            <span>{{ auth.loading() ? 'Signing in...' : 'Sign In' }}</span>
            <dm-icon name="arrow-right" [size]="15" />
          </button>
        </form>

        <!-- Quick Demo Role Fill (Docker Keycloak Realm) -->
        <div class="mt-6 border-t pt-5" style="border-color: var(--dm-border)">
          <p class="mb-2.5 font-mono text-[10px] font-bold tracking-wider uppercase" style="color: var(--dm-text-muted)">
            Local Docker Demo Accounts (1-Tap Fill)
          </p>
          <div class="grid grid-cols-2 gap-2">
            @for (demo of demoAccounts; track demo.username) {
              <button
                type="button"
                (click)="fillDemo(demo.username, demo.password)"
                class="rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition hover:opacity-85"
                style="background: var(--dm-surface-2); border-color: var(--dm-border); color: var(--dm-text)"
              >
                {{ demo.label }}
              </button>
            }
          </div>
        </div>

        <p class="mt-6 text-center text-xs" style="color: var(--dm-text-secondary)">
          New to DevMeet?
          <a routerLink="/register" class="font-bold hover:underline" style="color: var(--dm-primary)">
            Create an account
          </a>
        </p>
      </div>
    </div>
  `,
})
export class LoginPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  readonly auth = inject(AuthStore);

  readonly returnTo = input<string>();

  readonly demoAccounts = [
    { label: 'Admin', username: 'admin', password: 'Pa$$w0rd' },
    { label: 'Organizer', username: 'bob', password: 'Pa$$w0rd' },
    { label: 'Attendee', username: 'tom', password: 'Pa$$w0rd' },
    { label: 'Member', username: 'jane', password: 'Pa$$w0rd' },
  ];

  readonly form = this.fb.group({
    email: ['', Validators.required],
    password: ['', Validators.required],
  });

  fillDemo(username: string, password: string): void {
    this.auth.clearError();
    this.form.patchValue({ email: username, password });
  }

  loginWithPkce(): void {
    void this.auth.loginWithKeycloakPkce(this.returnTo() || '/activities');
  }

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    const ok = await this.auth.loginWithCredentials(email, password);
    if (ok) {
      await this.router.navigateByUrl(this.returnTo() || '/activities');
    }
  }
}
