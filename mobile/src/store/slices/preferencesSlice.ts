import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface PreferencesState {
  hasCompletedOnboarding: boolean;
  favoriteTracks: string[];
  preferredCity: string | null;
  hapticsEnabled: boolean;
  bookmarkedActivityIds: string[];
}

export const initialPreferencesState: PreferencesState = {
  hasCompletedOnboarding: false,
  favoriteTracks: [],
  preferredCity: null,
  hapticsEnabled: true,
  bookmarkedActivityIds: [],
};

const preferencesSlice = createSlice({
  name: 'preferences',
  initialState: initialPreferencesState,
  reducers: {
    completeOnboarding: (
      state,
      action: PayloadAction<{ favoriteTracks: string[]; preferredCity: string | null }>
    ) => {
      state.hasCompletedOnboarding = true;
      state.favoriteTracks = action.payload.favoriteTracks;
      state.preferredCity = action.payload.preferredCity;
    },
    toggleFavoriteTrack: (state, action: PayloadAction<string>) => {
      const track = action.payload;
      if (state.favoriteTracks.includes(track)) {
        state.favoriteTracks = state.favoriteTracks.filter((t) => t !== track);
      } else {
        state.favoriteTracks.push(track);
      }
    },
    setPreferredCity: (state, action: PayloadAction<string | null>) => {
      state.preferredCity = action.payload;
    },
    toggleBookmark: (state, action: PayloadAction<string>) => {
      const id = action.payload;
      if (state.bookmarkedActivityIds.includes(id)) {
        state.bookmarkedActivityIds = state.bookmarkedActivityIds.filter((item) => item !== id);
      } else {
        state.bookmarkedActivityIds.push(id);
      }
    },
    setHapticsEnabled: (state, action: PayloadAction<boolean>) => {
      state.hapticsEnabled = action.payload;
    },
    resetOnboarding: (state) => {
      state.hasCompletedOnboarding = false;
    },
  },
});

export const {
  completeOnboarding,
  toggleFavoriteTrack,
  setPreferredCity,
  toggleBookmark,
  setHapticsEnabled,
  resetOnboarding,
} = preferencesSlice.actions;

export default preferencesSlice.reducer;
