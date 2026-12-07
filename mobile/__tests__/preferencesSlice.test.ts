import preferencesReducer, {
  completeOnboarding,
  initialPreferencesState,
  resetOnboarding,
  setPreferredCity,
  toggleBookmark,
  toggleFavoriteTrack,
} from '@/store/slices/preferencesSlice';

describe('preferencesSlice', () => {
  it('completes onboarding with tracks and city', () => {
    const state = preferencesReducer(
      initialPreferencesState,
      completeOnboarding({ favoriteTracks: ['.NET', 'React'], preferredCity: 'Cairo' })
    );

    expect(state.hasCompletedOnboarding).toBe(true);
    expect(state.favoriteTracks).toEqual(['.NET', 'React']);
    expect(state.preferredCity).toBe('Cairo');
  });

  it('toggles favorite tracks, city, bookmarks, and resets onboarding', () => {
    let state = preferencesReducer(initialPreferencesState, toggleFavoriteTrack('Mobile'));
    expect(state.favoriteTracks).toEqual(['Mobile']);

    state = preferencesReducer(state, toggleFavoriteTrack('Mobile'));
    expect(state.favoriteTracks).toEqual([]);

    state = preferencesReducer(state, setPreferredCity('Smart Village'));
    expect(state.preferredCity).toBe('Smart Village');

    state = preferencesReducer(state, toggleBookmark('act-1'));
    expect(state.bookmarkedActivityIds).toEqual(['act-1']);
    state = preferencesReducer(state, toggleBookmark('act-1'));
    expect(state.bookmarkedActivityIds).toEqual([]);

    state = preferencesReducer(state, completeOnboarding({ favoriteTracks: ['AI & ML'], preferredCity: 'Giza' }));
    state = preferencesReducer(state, resetOnboarding());
    expect(state.hasCompletedOnboarding).toBe(false);
  });
});
