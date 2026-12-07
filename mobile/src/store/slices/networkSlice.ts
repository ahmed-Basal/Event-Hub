import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface NetworkState {
  isConnected: boolean;
  isServerWaking: boolean;
  lastWakeStartedAt: number | null;
}

const initialState: NetworkState = {
  isConnected: true,
  isServerWaking: false,
  lastWakeStartedAt: null,
};

const networkSlice = createSlice({
  name: 'network',
  initialState,
  reducers: {
    setConnected: (state, action: PayloadAction<boolean>) => {
      state.isConnected = action.payload;
    },
    setServerWaking: (state, action: PayloadAction<boolean>) => {
      state.isServerWaking = action.payload;
      state.lastWakeStartedAt = action.payload ? Date.now() : null;
    },
  },
});

export const { setConnected, setServerWaking } = networkSlice.actions;
export default networkSlice.reducer;
