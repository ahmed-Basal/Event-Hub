import { configureStore } from '@reduxjs/toolkit';
import offlineCheckInReducer, {
  clearCompleted,
  enqueueCheckIn,
  syncOfflineCheckInQueue,
} from '@/store/slices/offlineCheckInSlice';

function createTestStore() {
  return configureStore({
    reducer: {
      offlineCheckIn: offlineCheckInReducer,
    },
  });
}

describe('offlineCheckInSlice', () => {
  it('enqueues normalized codes and deduplicates pending/synced items', () => {
    const store = createTestStore();

    store.dispatch(enqueueCheckIn({ checkInCode: '  devmeet-abc123  ', id: 'q1' }));
    store.dispatch(enqueueCheckIn({ checkInCode: 'DEVMEET-ABC123', id: 'q2' }));

    const queue = store.getState().offlineCheckIn.queue;
    expect(queue).toHaveLength(1);
    expect(queue[0].checkInCode).toBe('DEVMEET-ABC123');
    expect(queue[0].status).toBe('pending');
  });

  it('syncs pending check-ins and marks 200 OK as synced', async () => {
    const store = createTestStore();
    store.dispatch(enqueueCheckIn({ checkInCode: 'DEVMEET-111', id: 'q1' }));

    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        succeeded: true,
        data: { attendeeDisplayName: 'Ahmed Basal' },
      }),
    })) as unknown as typeof fetch;

    await store.dispatch(
      syncOfflineCheckInQueue({
        apiUrl: 'https://api.example.com/api',
        getToken: async () => 'jwt-token',
        fetchFn: mockFetch,
      })
    );

    const item = store.getState().offlineCheckIn.queue[0];
    expect(item.status).toBe('synced');
    expect(item.attendeeDisplayName).toBe('Ahmed Basal');
  });

  it('marks 409 already checked-in responses as conflict', async () => {
    const store = createTestStore();
    store.dispatch(enqueueCheckIn({ checkInCode: 'DEVMEET-222', id: 'q2' }));

    const mockFetch = jest.fn(async () => ({
      ok: false,
      status: 409,
      json: async () => ({ message: 'Already checked in.' }),
    })) as unknown as typeof fetch;

    await store.dispatch(
      syncOfflineCheckInQueue({
        apiUrl: 'https://api.example.com/api',
        getToken: async () => 'jwt-token',
        fetchFn: mockFetch,
      })
    );

    const item = store.getState().offlineCheckIn.queue[0];
    expect(item.status).toBe('conflict');
    expect(item.lastError).toBe('Already checked in.');
  });

  it('increments attempts on network errors and clears completed items', async () => {
    const store = createTestStore();
    store.dispatch(enqueueCheckIn({ checkInCode: 'DEVMEET-333', id: 'q3' }));

    const mockFetch = jest.fn(async () => {
      throw new Error('Network offline');
    }) as unknown as typeof fetch;

    await store.dispatch(
      syncOfflineCheckInQueue({
        apiUrl: 'https://api.example.com/api',
        getToken: async () => 'jwt-token',
        fetchFn: mockFetch,
      })
    );

    const item = store.getState().offlineCheckIn.queue[0];
    expect(item.status).toBe('failed');
    expect(item.attempts).toBe(1);
    expect(item.lastError).toBe('Network offline');

    store.dispatch(clearCompleted());
    expect(store.getState().offlineCheckIn.queue).toHaveLength(1);
  });
});
