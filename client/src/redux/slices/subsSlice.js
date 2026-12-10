import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../api/api";

export const fetchSubs = createAsyncThunk("subs/fetch", async (_, { rejectWithValue, signal }) => {
  try {
    const { data } = await api.get("/social/subscriptions", { signal });
    return Array.isArray(data.subscriptions) ? data.subscriptions : [];
  } catch {
    return rejectWithValue("Obunalarni yuklab bo'lmadi");
  }
});

export const toggleSub = createAsyncThunk("subs/toggle", async ({ channelId, channelTitle, channelAvatar }, { rejectWithValue, signal }) => {
  try {
    const { data } = await api.post("/social/subscriptions/toggle", { channelId, channelTitle, channelAvatar }, { signal });
    return { channelId, channelTitle, channelAvatar, subscribed: data.subscribed };
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || "Obuna bo'lib bo'lmadi. Qayta urinib ko'ring.");
  }
});

const subsSlice = createSlice({
  name: "subs",
  initialState: { items: [], fetchId: null, mutations: {} },
  reducers: {},
  extraReducers(builder) {
    builder
      .addCase(fetchSubs.pending, (state, action) => { state.fetchId = action.meta.requestId; })
      .addCase(fetchSubs.fulfilled, (state, action) => {
        if (state.fetchId !== action.meta.requestId) return;
        state.fetchId = null;
        state.items = action.payload;
      })
      .addCase(fetchSubs.rejected, (state, action) => {
        if (state.fetchId === action.meta.requestId) state.fetchId = null;
      })
      .addCase(toggleSub.pending, (state, action) => { state.mutations[action.meta.requestId] = true; })
      .addCase(toggleSub.rejected, (state, action) => { delete state.mutations[action.meta.requestId]; })
      .addCase(toggleSub.fulfilled, (state, action) => {
        if (!state.mutations[action.meta.requestId]) return;
        delete state.mutations[action.meta.requestId];
        state.fetchId = null;
        const { channelId, channelTitle, channelAvatar, subscribed } = action.payload;
        state.items = state.items.filter((x) => x.channelId !== channelId);
        if (subscribed) state.items.unshift({ channelId, channelTitle, channelAvatar });
      });
  }
});

export default subsSlice.reducer;
