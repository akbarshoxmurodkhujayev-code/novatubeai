
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../api/api";

export const getMe = createAsyncThunk(
  "auth/getMe",
  async (_, { rejectWithValue, signal }) => {
    try {
      const { data } = await api.get("/auth/me", { signal });
      return data.user;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message);
    }
  },
  { condition: (options, { getState }) => options?.refresh || getState().auth.sessionStatus !== "pending" }
);

export const loginUser = createAsyncThunk(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    try {
      const { data } = await api.post("/auth/login", credentials);
      const session = await api.get("/auth/me");
      if (!data.user?.id || session.data.user?.id !== data.user.id) {
        return rejectWithValue("Sessiya ochilmadi. Brauzer cookie sozlamalarini tekshiring.");
      }
      return session.data.user;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Login xatosi"
      );
    }
  }
);

export const logoutUser = createAsyncThunk(
  "auth/logout",
  async (_, { rejectWithValue }) => {
    try {
      await api.post("/auth/logout");
      return true;
    } catch {
      return rejectWithValue("Chiqishda xatolik");
    }
  }
);

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: null,
    loading: false,
    sessionStatus: "idle",
    sessionRequestId: null,
    error: null
  },
  reducers: {
    updateSessionUser(state, action) {
      state.user = action.payload;
    },
    clearError(state) {
      state.error = null;
    }
  },
  extraReducers(builder) {
    builder
      .addCase(getMe.pending, (state, action) => {
        state.sessionStatus = "pending";
        state.sessionRequestId = action.meta.requestId;
      })
      .addCase(getMe.fulfilled, (state, action) => {
        if (state.sessionRequestId !== action.meta.requestId) return;
        state.sessionRequestId = null;
        state.sessionStatus = "ready";
        state.user = action.payload;
      })
      .addCase(getMe.rejected, (state, action) => {
        if (state.sessionRequestId !== action.meta.requestId) return;
        state.sessionRequestId = null;
        state.sessionStatus = state.user ? "ready" : "failed";
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.sessionStatus = "ready";
        state.sessionRequestId = null;
        state.user = action.payload;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.sessionStatus = "ready";
        state.sessionRequestId = null;
        state.user = null;
      });
  }
});

export const { clearError, updateSessionUser } = authSlice.actions;
export default authSlice.reducer;
