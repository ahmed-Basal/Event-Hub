import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { ToastService } from '../services/toast.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnTo: state.url },
  });
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/activities']) : true;
};

export function roleGuard(allowedRoles: readonly string[]): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthStore);
    const router = inject(Router);
    const toast = inject(ToastService);

    if (!auth.isAuthenticated()) {
      return router.createUrlTree(['/login'], {
        queryParams: { returnTo: state.url },
      });
    }

    const userRoles = auth.roles();
    const hasAccess = allowedRoles.some((r) => userRoles.includes(r.toLowerCase()));
    if (hasAccess) {
      return true;
    }

    toast.warning('You do not have permission to view this workspace.', 'Access Restricted');
    return router.createUrlTree(['/activities']);
  };
}
