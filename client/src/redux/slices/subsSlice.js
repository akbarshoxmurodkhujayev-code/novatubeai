import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../api/api";

export const fetchSubs = createAsyncThunk("subs/fetch", async (_, { rejectWithValue }) => {
  try {
    const { data } = await api.get("/social/subscriptions");
    return data.subscriptions;
  } catch {
    return rejectWithValue("Obunalarni yuklab bo'lmadi");
  }
});

export const toggleSub = createAsyncThunk("subs/toggle", async ({ channelId, channelTitle, channelAvatar }, { rejectWithValue }) => {
  try {
    const { data } = await api.post("/social/subscriptions/toggle", { channelId, channelTitle, channelAvatar });
    return { channelId, channelTitle, channelAvatar, subscribed: data.subscribed };
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || "Obuna bo'lib bo'lmadi. Qayta urinib ko'ring.");
  }
});

const subsSlice = createSlice({
  name: "subs",
  initialState: { items: [] },
  reducers: {},
  extraReducers(builder) {
    builder
      .addCase(fetchSubs.fulfilled, (state, action) => { state.items = action.payload; })
      .addCase(toggleSub.fulfilled, (state, action) => {
        const { channelId, channelTitle, channelAvatar, subscribed } = action.payload;
        state.items = state.items.filter((x) => x.channelId !== channelId);
        if (subscribed) state.items.unshift({ channelId, channelTitle, channelAvatar });
      });
  }
});

export default subsSlice.reducer;
