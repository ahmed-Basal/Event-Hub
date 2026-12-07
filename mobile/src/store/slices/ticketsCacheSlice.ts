import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { TicketOrderDto } from '../api/types';

export interface TicketsCacheState {
  orders: TicketOrderDto[];
  lastSyncedAt: string | null;
}

const initialState: TicketsCacheState = {
  orders: [],
  lastSyncedAt: null,
};

const ticketsCacheSlice = createSlice({
  name: 'ticketsCache',
  initialState,
  reducers: {
    setCachedOrders: (state, action: PayloadAction<TicketOrderDto[]>) => {
      state.orders = action.payload;
      state.lastSyncedAt = new Date().toISOString();
    },
    clearCachedOrders: (state) => {
      state.orders = [];
      state.lastSyncedAt = null;
    },
  },
});

export const { setCachedOrders, clearCachedOrders } = ticketsCacheSlice.actions;
export default ticketsCacheSlice.reducer;
