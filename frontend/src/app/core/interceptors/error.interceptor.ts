import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '../services/toast.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        const isSilentProbe =
          req.url.includes('/account') || req.url.includes('/notifications/ticket');

        if (!isSilentProbe && err.status >= 500) {
          toast.error('Server error — please verify the .NET API is running and try again.');
        } else if (!isSilentProbe && err.status === 409) {
          const msg =
            err.error?.message ||
            err.error?.detail ||
            'A concurrent update occurred. Refreshing latest data.';
          toast.warning(msg, 'Conflict Detected');
        }
      }
      return throwError(() => err);
    }),
  );
};
