import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../../core/auth/auth.store';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';

interface QuickDemoRole {
  label: string;
  username: string;
  email: string;
  password: string;
  description: string;
  accent: string;
}

function sanitizeReturnTo(raw: string | undefined, fallback = '/activities'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}

@Component({
  selector: 'dm-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div class="mx-auto flex min-h-[75vh] max-w-4xl items-center px-4 py-12">
      <div class="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <!-- Standard Credentials & PKCE Card -->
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
              @if (isDemoMode) {
                Sign in with direct demo credentials or click any role card for instant 1-click access.
              } @else {
                Authenticate via Keycloak OIDC PKCE, direct credentials, or 1-click Quick Role Login.
              }
            </p>
          </div>

          @if (!isDemoMode) {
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
          }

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

          <p class="mt-6 text-center text-xs" style="color: var(--dm-text-secondary)">
            New to DevMeet?
            <a routerLink="/register" class="font-bold hover:underline" style="color: var(--dm-primary)">
              Create an account
            </a>
          </p>
        </div>

        <!-- Quick Demo Role Login Card -->
        <div class="dm-card w-full rounded-3xl p-6 sm:p-7">
          <div class="mb-4">
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider uppercase"
              style="background: var(--dm-primary-soft); color: var(--dm-primary)"
            >
              <dm-icon name="shield" [size]="12" />
              <span>1-Click Instant Access</span>
            </span>
            <h2 class="font-display mt-2.5 text-xl font-extrabold" style="color: var(--dm-text)">
              Quick Demo Role Login
            </h2>
            <p class="mt-1 text-xs" style="color: var(--dm-text-secondary)">
              Sign in instantly as any role, or copy the email &amp; password shown below.
            </p>
          </div>

          <div class="space-y-3">
            @for (demo of demoAccounts; track demo.username) {
              <div
                class="rounded-2xl border p-3.5 transition"
                style="background: var(--dm-surface-2); border-color: var(--dm-border)"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span
                    class="rounded-md px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
                    [style.background]="demo.accent + '22'"
                    [style.color]="demo.accent"
                  >
                    {{ demo.label }}
                  </span>

                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      [disabled]="auth.loading()"
                      (click)="fillDemo(demo.email, demo.password)"
                      class="rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-85 disabled:opacity-40"
                      style="background: var(--dm-surface); border-color: var(--dm-border); color: var(--dm-text-secondary)"
                    >
                      Fill
                    </button>
                    <button
                      type="button"
                      [disabled]="auth.loading()"
                      (click)="quickLogin(demo)"
                      class="rounded-lg px-3 py-1 text-[11px] font-bold text-white transition hover:opacity-90 disabled:opacity-45"
                      [style.background]="demo.accent"
                    >
                      {{ quickRole() === demo.label && auth.loading() ? 'Signing in...' : 'Login as ' + demo.label }}
                    </button>
                  </div>
                </div>

                <p class="mt-1.5 text-[11px]" style="color: var(--dm-text-secondary)">
                  {{ demo.description }}
                </p>

                <div class="mt-2.5 space-y-1 font-mono text-[11px]">
                  <div
                    class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1"
                    style="background: var(--dm-bg); border-color: var(--dm-border)"
                  >
                    <span class="truncate" style="color: var(--dm-text)">{{ demo.email }}</span>
                    <button
                      type="button"
                      (click)="copyText(demo.email, demo.label + ' email')"
                      class="shrink-0 text-[10px] font-semibold hover:underline"
                      style="color: var(--dm-primary)"
                    >
                      Copy
                    </button>
                  </div>
                  <div
                    class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1"
                    style="background: var(--dm-bg); border-color: var(--dm-border)"
                  >
                    <span style="color: var(--dm-text-secondary)">{{ demo.password }}</span>
                    <button
                      type="button"
                      (click)="copyText(demo.password, demo.label + ' password')"
                      class="shrink-0 text-[10px] font-semibold hover:underline"
                      style="color: var(--dm-primary)"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthStore);

  readonly returnTo = input<string>();
  readonly quickRole = signal<string | null>(null);
  readonly isDemoMode = environment.authMode === 'demo';

  readonly demoAccounts: readonly QuickDemoRole[] = [
    {
      label: 'Admin',
      username: 'admin',
      email: 'admin@test.com',
      password: 'Pa$$w0rd',
      description: 'Full Admin Command Center, KPIs, Refunds, RBAC & Moderation',
      accent: '#F43F5E',
    },
    {
      label: 'Organizer',
      username: 'sara',
      email: 'sara@test.com',
      password: 'Pa$$w0rd',
      description: 'Create & manage events, cover uploads, and QR check-in',
      accent: '#0EA5E9',
    },
    {
      label: 'Host',
      username: 'omar',
      email: 'omar@test.com',
      password: 'Pa$$w0rd',
      description: 'Organizer host access with event management & Q&A',
      accent: '#F59E0B',
    },
    {
      label: 'Attendee',
      username: 'bob',
      email: 'bob@test.com',
      password: 'Pa$$w0rd',
      description: 'Discover feed, map, RSVP/waitlist, checkout & tickets',
      accent: '#14B8A6',
    },
  ];

  readonly form = this.fb.group({
    email: ['', Validators.required],
    password: ['', Validators.required],
  });

  fillDemo(email: string, password: string): void {
    this.auth.clearError();
    this.form.patchValue({ email, password });
  }

  async quickLogin(demo: QuickDemoRole): Promise<void> {
    this.quickRole.set(demo.label);
    this.form.patchValue({ email: demo.email, password: demo.password });
    const ok = await this.auth.loginWithCredentials(demo.email, demo.password);
    this.quickRole.set(null);
    if (ok) {
      await this.router.navigateByUrl(sanitizeReturnTo(this.returnTo()));
    }
  }

  async copyText(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.toast.success(`Copied ${label}`);
    } catch {
      this.toast.info(`${label}: ${value}`);
    }
  }

  loginWithPkce(): void {
    void this.auth.loginWithKeycloakPkce(sanitizeReturnTo(this.returnTo()));
  }

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    const ok = await this.auth.loginWithCredentials(email, password);
    if (ok) {
      await this.router.navigateByUrl(sanitizeReturnTo(this.returnTo()));
    }
  }
}
