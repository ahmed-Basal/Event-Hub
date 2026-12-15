import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ThemeService } from './core/services/theme.service';

describe('DevMeet Angular Root & ThemeService', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('creates the root application component', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('toggles between dark and light themes via signals', () => {
    const theme = TestBed.inject(ThemeService);
    const initial = theme.mode();
    theme.toggle();
    expect(theme.mode()).toBe(initial === 'dark' ? 'light' : 'dark');
  });
});
