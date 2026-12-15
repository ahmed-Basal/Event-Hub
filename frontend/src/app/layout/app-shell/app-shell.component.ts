import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastContainerComponent } from '../../shared/ui/toast-container/toast-container.component';
import { FooterComponent } from '../footer/footer.component';
import { NavbarComponent } from '../navbar/navbar.component';

@Component({
  selector: 'dm-app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, NavbarComponent, FooterComponent, ToastContainerComponent],
  template: `
    <div class="flex min-h-screen flex-col">
      <dm-navbar />
      <main class="flex-1">
        <router-outlet />
      </main>
      <dm-footer />
      <dm-toast-container />
    </div>
  `,
})
export class AppShellComponent {}
