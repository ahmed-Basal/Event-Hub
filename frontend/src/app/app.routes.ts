import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guards';
import { AppShellComponent } from './layout/app-shell/app-shell.component';

export const routes: Routes = [
  {
    path: '',
    component: AppShellComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'DevMeet — Engineering Meetups & Ticketing',
        loadComponent: () =>
          import('./features/home/home.page').then((m) => m.HomePageComponent),
      },
      {
        path: 'activities',
        title: 'Discover Meetups · DevMeet',
        loadComponent: () =>
          import('./features/activities/activities-dashboard.page').then(
            (m) => m.ActivitiesDashboardPageComponent,
          ),
      },
      {
        path: 'activities/:id',
        title: 'Event Details · DevMeet',
        loadComponent: () =>
          import('./features/activity-details/activity-details.page').then(
            (m) => m.ActivityDetailsPageComponent,
          ),
      },
      {
        path: 'create-activity',
        canActivate: [roleGuard(['Organizer', 'Admin'])],
        title: 'Host Meetup · DevMeet',
        loadComponent: () =>
          import('./features/activity-form/activity-form.page').then(
            (m) => m.ActivityFormPageComponent,
          ),
      },
      {
        path: 'createActivity',
        redirectTo: 'create-activity',
        pathMatch: 'full',
      },
      {
        path: 'manage/:id',
        canActivate: [roleGuard(['Organizer', 'Admin'])],
        title: 'Edit Meetup · DevMeet',
        loadComponent: () =>
          import('./features/activity-form/activity-form.page').then(
            (m) => m.ActivityFormPageComponent,
          ),
      },
      {
        path: 'tickets',
        canActivate: [authGuard],
        title: 'My Tickets · DevMeet',
        loadComponent: () =>
          import('./features/tickets/tickets.page').then((m) => m.TicketsPageComponent),
      },
      {
        path: 'payment/checkout',
        canActivate: [authGuard],
        title: 'Checkout · DevMeet',
        loadComponent: () =>
          import('./features/tickets/payment-checkout.page').then(
            (m) => m.PaymentCheckoutPageComponent,
          ),
      },
      {
        path: 'payment/success',
        canActivate: [authGuard],
        title: 'Payment Confirmed · DevMeet',
        loadComponent: () =>
          import('./features/tickets/payment-success.page').then(
            (m) => m.PaymentSuccessPageComponent,
          ),
      },
      {
        path: 'profiles/:username',
        title: 'Developer Profile · DevMeet',
        loadComponent: () =>
          import('./features/profiles/profile.page').then((m) => m.ProfilePageComponent),
      },
      {
        path: 'admin',
        canActivate: [roleGuard(['Admin'])],
        title: 'Admin Command Center · DevMeet',
        loadComponent: () =>
          import('./features/admin/admin-dashboard.page').then(
            (m) => m.AdminDashboardPageComponent,
          ),
      },
      {
        path: 'login',
        canActivate: [guestGuard],
        title: 'Sign In · DevMeet',
        loadComponent: () =>
          import('./features/auth/login.page').then((m) => m.LoginPageComponent),
      },
      {
        path: 'register',
        canActivate: [guestGuard],
        title: 'Create Account · DevMeet',
        loadComponent: () =>
          import('./features/auth/register.page').then((m) => m.RegisterPageComponent),
      },
      {
        path: 'auth/callback',
        title: 'Signing In · DevMeet',
        loadComponent: () =>
          import('./features/auth/auth-callback.page').then(
            (m) => m.AuthCallbackPageComponent,
          ),
      },
      {
        path: '**',
        title: 'Not Found · DevMeet',
        loadComponent: () =>
          import('./features/home/not-found.page').then((m) => m.NotFoundPageComponent),
      },
    ],
  },
];
