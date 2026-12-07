import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import subsReducer from "./slices/subsSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    subs: subsReducer
  }
});
