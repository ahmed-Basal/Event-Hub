import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';

@Component({
  selector: 'dm-auth-callback-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <div
        class="h-10 w-10 animate-spin rounded-full border-4 border-t-transparent"
        style="border-color: var(--dm-primary); border-top-color: transparent"
      ></div>
      <p class="font-display mt-4 text-lg font-bold" style="color: var(--dm-text)">
        Completing secure OIDC sign-in...
      </p>
    </div>
  `,
})
export class AuthCallbackPageComponent implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  readonly code = input<string>();

  async ngOnInit(): Promise<void> {
    const authCode = this.code();
    if (!authCode) {
      await this.router.navigateByUrl('/login');
      return;
    }
    const target = await this.auth.completePkceCallback(authCode);
    await this.router.navigateByUrl(target);
  }
}
