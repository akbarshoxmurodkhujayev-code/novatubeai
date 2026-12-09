
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../api/api";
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
      return await fetchSession({ signal });
    } catch (error) {
      return rejectWithValue(authRequestMessage(error, invalidSessionResponse));
    }
  },
  { condition: (options, { getState }) => options?.refresh || getState().auth.sessionStatus !== "pending" }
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
