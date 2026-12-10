
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../api/api";
import { sessionReadSignal } from "../../api/accountScope";
import { authRequestMessage } from "../../components/auth/authFormValidation";

const sessionFailure = "Kirish tasdiqlandi, ammo sessiya saqlanmadi. Sahifani yangilab, qayta kiring.";
const invalidSessionResponse = "Kirish xizmati kutilmagan javob qaytardi. Birozdan keyin qayta urinib ko‘ring.";

async function fetchSession(options) {
  const { data } = await api.get("/auth/me", options);
  if (data?.success !== true || !Object.hasOwn(data, "user")) throw new Error(invalidSessionResponse);
  return data.user;
}

export const getMe = createAsyncThunk(
  "auth/getMe",
  async (_, { rejectWithValue, signal }) => {
    try {
      return await fetchSession({ signal: sessionReadSignal(signal) });
    } catch (error) {
      return rejectWithValue(authRequestMessage(error, invalidSessionResponse));
    }
  },
  { condition: (options, { getState }) => !getState().auth.logoutRequestId && !getState().auth.loginRequestId && (options?.refresh || getState().auth.sessionStatus !== "pending") }
);

export const loginUser = createAsyncThunk(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    let userId;
    try {
      const { data } = await api.post("/auth/login", credentials);
      userId = data.user?.id;
    } catch (error) {
      return rejectWithValue(authRequestMessage(error, "Kirish so‘rovi bajarilmadi. Qayta urinib ko‘ring."));
    }

    if (!userId) return rejectWithValue(invalidSessionResponse);
    try {
      const user = await fetchSession();
      if (user?.id !== userId) return rejectWithValue(sessionFailure);
      return user;
    } catch (error) {
      if (error.response?.status === 401) return rejectWithValue(sessionFailure);
      return rejectWithValue(authRequestMessage(error, invalidSessionResponse));
    }
  }
);

export const logoutUser = createAsyncThunk(
  "auth/logout",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.post("/auth/logout");
      if (data?.success !== true) return rejectWithValue(invalidSessionResponse);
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
    logoutRequestId: null,
    loginRequestId: null,
    error: null
  },
  reducers: {
    updateSessionUser(state, action) {
      if (state.sessionStatus === "ready" && state.user?.id === action.payload?.id) state.user = action.payload;
    },
    clearError(state) {
      state.error = null;
    }
  },
  extraReducers(builder) {
    builder
      .addCase(getMe.pending, (state, action) => {
        state.sessionStatus = "pending";
        state.user = null;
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
      .addCase(loginUser.pending, (state, action) => {
        state.loginRequestId = action.meta.requestId;
        state.sessionRequestId = null;
        state.user = null;
        state.sessionStatus = "pending";
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        if (state.loginRequestId !== action.meta.requestId) return;
        state.loginRequestId = null;
        state.loading = false;
        state.sessionStatus = "ready";
        state.sessionRequestId = null;
        state.user = action.payload;
      })
      .addCase(loginUser.rejected, (state, action) => {
        if (state.loginRequestId !== action.meta.requestId) return;
        state.loginRequestId = null;
        state.sessionStatus = "ready";
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(logoutUser.pending, (state, action) => {
        state.logoutRequestId = action.meta.requestId;
        state.loginRequestId = null;
        state.loading = false;
        state.sessionRequestId = null;
        state.sessionStatus = "pending";
        state.user = null;
      })
      .addCase(logoutUser.rejected, (state, action) => {
        if (state.logoutRequestId !== action.meta.requestId) return;
        state.logoutRequestId = null;
        state.sessionStatus = "failed";
      })
      .addCase(logoutUser.fulfilled, (state, action) => {
        if (state.logoutRequestId !== action.meta.requestId) return;
        state.logoutRequestId = null;
        state.sessionStatus = "ready";
        state.sessionRequestId = null;
        state.user = null;
      });
  }
});

export const { clearError, updateSessionUser } = authSlice.actions;
export default authSlice.reducer;
