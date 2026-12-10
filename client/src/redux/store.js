import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { accountChangeKey, resetSessionReads, setRequestAccount } from "../api/accountScope";
import authReducer, { getMe, loginUser, logoutUser } from "./slices/authSlice";
import subsReducer from "./slices/subsSlice";

const combine = combineReducers({ auth: authReducer, subs: subsReducer });
const owner = (auth) => auth?.sessionStatus === "ready" ? auth.user?.id || null : null;
const reducer = (previous, action) => {
  const next = combine(previous, action);
  if (owner(previous?.auth) === owner(next.auth)) return next;
  return { ...next, subs: subsReducer(undefined, { type: "account/reset" }) };
};

const syncAccount = ({ getState }) => (next) => (action) => {
  if (getMe.pending.match(action) || loginUser.pending.match(action) || logoutUser.pending.match(action)) resetSessionReads();
  const before = owner(getState().auth);
  const result = next(action);
  const after = owner(getState().auth);
  if (before !== after) setRequestAccount(after);
  if ((loginUser.fulfilled.match(action) && after) || logoutUser.fulfilled.match(action) ||
      (getMe.fulfilled.match(action) && action.meta.arg?.announce && after)) {
    try { localStorage.setItem(accountChangeKey, String(Date.now())); }
    catch { /* The current tab is still isolated if storage is unavailable. */ }
  }
  return result;
};

export const store = configureStore({
  reducer,
  middleware: (defaults) => defaults().prepend(syncAccount)
});
