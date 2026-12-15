import { Injectable, computed, signal } from '@angular/core';

const STORAGE_KEY = 'devmeet_saved_bookmarks';

@Injectable({ providedIn: 'root' })
export class BookmarksService {
  private readonly _ids = signal<string[]>(this.read());

  readonly ids = this._ids.asReadonly();
  readonly count = computed(() => this._ids().length);

  isSaved(id: string): boolean {
    return this._ids().includes(id);
  }

  toggle(id: string): boolean {
    let added = false;
    this._ids.update((current) => {
      if (current.includes(id)) {
        added = false;
        return current.filter((x) => x !== id);
      }
      added = true;
      return [...current, id];
    });
    this.persist();
    return added;
  }

  private read(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this._ids()));
    } catch {
      // Ignore storage quota errors
    }
  }
}
