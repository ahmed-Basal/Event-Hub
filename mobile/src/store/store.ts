import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  persistReducer,
  persistStore,
  PURGE,
  REGISTER,
  REHYDRATE,
} from 'redux-persist';
import { baseApi } from './api/baseApi';
import networkReducer from './slices/networkSlice';
import offlineCheckInReducer from './slices/offlineCheckInSlice';
import preferencesReducer from './slices/preferencesSlice';
import ticketsCacheReducer from './slices/ticketsCacheSlice';
import { mmkvStorage } from './storage';

const rootReducer = combineReducers({
  preferences: preferencesReducer,
  network: networkReducer,
  ticketsCache: ticketsCacheReducer,
  offlineCheckIn: offlineCheckInReducer,
  [baseApi.reducerPath]: baseApi.reducer,
});

const persistConfig = {
  key: 'devmeet-root',
  version: 1,
  storage: mmkvStorage,
  whitelist: ['preferences', 'ticketsCache', 'offlineCheckIn'],
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).concat(baseApi.middleware),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = typeof store.dispatch;
