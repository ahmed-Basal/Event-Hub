import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { ApiResponse, CheckInTicketResult } from '../api/types';

export type OfflineCheckInStatus = 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed';

export interface OfflineCheckInItem {
  id: string;
  checkInCode: string;
  scannedAtUtc: string;
  status: OfflineCheckInStatus;
  attempts: number;
  lastError?: string;
  attendeeDisplayName?: string;
}

export interface OfflineCheckInState {
  queue: OfflineCheckInItem[];
  isSyncing: boolean;
}

export const initialOfflineCheckInState: OfflineCheckInState = {
  queue: [],
  isSyncing: false,
};

const MAX_SYNC_ATTEMPTS = 5;

export interface SyncCheckInDeps {
  apiUrl: string;
  getToken: () => Promise<string | null>;
  fetchFn?: typeof fetch;
}

export const syncOfflineCheckInQueue = createAsyncThunk<
  void,
  SyncCheckInDeps,
  { state: { offlineCheckIn: OfflineCheckInState } }
>('offlineCheckIn/syncQueue', async (deps, { getState, dispatch }) => {
  const fetchImpl = deps.fetchFn ?? fetch;
  const items = getState().offlineCheckIn.queue.filter(
    (item) =>
      item.status === 'pending' ||
      (item.status === 'failed' && item.attempts < MAX_SYNC_ATTEMPTS)
  );

  if (items.length === 0) return;

  const token = await deps.getToken();
  if (!token) return;

  for (const item of items) {
    dispatch(markSyncing(item.id));
    try {
      const response = await fetchImpl(`${deps.apiUrl.replace(/\/$/, '')}/payments/check-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ checkInCode: item.checkInCode }),
      });

      if (response.ok) {
        const json = (await response.json()) as ApiResponse<CheckInTicketResult>;
        dispatch(
          markSynced({
            id: item.id,
            attendeeDisplayName: json.data?.attendeeDisplayName,
          })
        );
      } else if (response.status === 409 || response.status === 400 || response.status === 404) {
        let message = `HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as { message?: string };
          if (errJson?.message) message = errJson.message;
        } catch {
          // ignore non-json error body
        }
        dispatch(markConflict({ id: item.id, error: message }));
      } else {
        dispatch(markFailed({ id: item.id, error: `Server returned ${response.status}` }));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Network error';
      dispatch(markFailed({ id: item.id, error: message }));
    }
  }
});

const offlineCheckInSlice = createSlice({
  name: 'offlineCheckIn',
  initialState: initialOfflineCheckInState,
  reducers: {
    enqueueCheckIn: (state, action: PayloadAction<{ checkInCode: string; id?: string }>) => {
      const normalized = action.payload.checkInCode.trim().toUpperCase();
      if (!normalized) return;

      const duplicate = state.queue.some(
        (item) =>
          item.checkInCode === normalized &&
          (item.status === 'pending' || item.status === 'syncing' || item.status === 'synced')
      );
      if (duplicate) return;

      state.queue.unshift({
        id: action.payload.id ?? `${normalized}-${Date.now()}`,
        checkInCode: normalized,
        scannedAtUtc: new Date().toISOString(),
        status: 'pending',
        attempts: 0,
      });
    },
    markSyncing: (state, action: PayloadAction<string>) => {
      const item = state.queue.find((q) => q.id === action.payload);
      if (item) {
        item.status = 'syncing';
      }
    },
    markSynced: (
      state,
      action: PayloadAction<{ id: string; attendeeDisplayName?: string }>
    ) => {
      const item = state.queue.find((q) => q.id === action.payload.id);
      if (item) {
        item.status = 'synced';
        item.lastError = undefined;
        item.attendeeDisplayName = action.payload.attendeeDisplayName;
      }
    },
    markConflict: (state, action: PayloadAction<{ id: string; error: string }>) => {
      const item = state.queue.find((q) => q.id === action.payload.id);
      if (item) {
        item.status = 'conflict';
        item.lastError = action.payload.error;
      }
    },
    markFailed: (state, action: PayloadAction<{ id: string; error: string }>) => {
      const item = state.queue.find((q) => q.id === action.payload.id);
      if (item) {
        item.status = 'failed';
        item.attempts += 1;
        item.lastError = action.payload.error;
      }
    },
    clearCompleted: (state) => {
      state.queue = state.queue.filter((item) => item.status === 'pending' || item.status === 'failed');
    },
    removeQueueItem: (state, action: PayloadAction<string>) => {
      state.queue = state.queue.filter((item) => item.id !== action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(syncOfflineCheckInQueue.pending, (state) => {
        state.isSyncing = true;
      })
      .addCase(syncOfflineCheckInQueue.fulfilled, (state) => {
        state.isSyncing = false;
      })
      .addCase(syncOfflineCheckInQueue.rejected, (state) => {
        state.isSyncing = false;
      });
  },
});

export const {
  enqueueCheckIn,
  markSyncing,
  markSynced,
  markConflict,
  markFailed,
  clearCompleted,
  removeQueueItem,
} = offlineCheckInSlice.actions;

export default offlineCheckInSlice.reducer;
