import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react-native';
import { ColdStartBanner } from '@/components/common/ColdStartBanner';
import networkReducer, { setServerWaking } from '@/store/slices/networkSlice';
import offlineCheckInReducer from '@/store/slices/offlineCheckInSlice';

function createNetworkStore() {
  return configureStore({
    reducer: {
      network: networkReducer,
      offlineCheckIn: offlineCheckInReducer,
    },
  });
}

describe('ColdStartBanner', () => {
  it('renders nothing when server is not waking', async () => {
    const store = createNetworkStore();
    await render(
      <Provider store={store}>
        <ColdStartBanner />
      </Provider>
    );

    expect(screen.queryByTestId('cold-start-banner')).toBeNull();
  });

  it('shows waking banner when isServerWaking is true', async () => {
    const store = createNetworkStore();
    store.dispatch(setServerWaking(true));

    await render(
      <Provider store={store}>
        <ColdStartBanner />
      </Provider>
    );

    expect(screen.getByTestId('cold-start-banner')).toBeTruthy();
    expect(screen.getByText('Waking up DevMeet Azure servers...')).toBeTruthy();
  });
});
