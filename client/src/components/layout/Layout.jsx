import { Suspense, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { fetchSubs } from "../../redux/slices/subsSlice";
import Header from "./Header";
import Sidebar from "./Sidebar";
import { aiDraftKey, readAiHistory, startNewAiSession } from "../../utils/aiHistory";
import { updateAiSession } from "../../utils/smartAiHistory";

const AI_IDLE_MS = 5 * 60 * 1000;
const isMediaPath = (pathname) => pathname === "/shorts" || pathname.startsWith("/watch/");

function rotateActiveChat(userId) {
  const active = readAiHistory("general").find((session) => session.active);
  if (!active) return;
  let hasDraft = false;
  try {
    hasDraft = Boolean(window.sessionStorage.getItem(aiDraftKey(userId, "general", active.id)));
  } catch (error) {
    console.error("AI qoralamasini tekshirishda xato:", error);
  }
  if (!active.messages?.length && !hasDraft) return;
  const next = startNewAiSession("general");
  if (userId) updateAiSession("general", next.id, { ownerId: userId });
  window.dispatchEvent(new CustomEvent("newtube-ai-idle-reset", {
    detail: { userId, sessionId: next.id },
  }));
}

export default function Layout() {
  const dispatch = useDispatch();
  const location = useLocation();
  const user = useSelector((state) => state.auth.user);
  const userId = user?._id || user?.id || "local";
  const previousPath = useRef(location.pathname);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("nova-sidebar") === "collapsed");
  useEffect(() => {
    const request = dispatch(fetchSubs());
    return () => request.abort();
  }, [dispatch, userId]);

  useEffect(() => {
    const activityKey = `newtube-last-activity:${userId}`;
    let fallbackLastActivity = Date.now();
    const saveActivity = (time = Date.now()) => {
      fallbackLastActivity = time;
      try {
        window.sessionStorage.setItem(activityKey, String(time));
        window.localStorage.setItem(activityKey, String(time));
      } catch (error) {
        console.error("Faollik vaqtini saqlashda xato:", error);
      }
    };

    const pathChanged = previousPath.current !== location.pathname;
    previousPath.current = location.pathname;
    if (pathChanged) saveActivity();

    if (isMediaPath(location.pathname)) return undefined;

    const readLastActivity = () => {
      try {
        return Number(window.sessionStorage.getItem(activityKey)
          || window.localStorage.getItem(activityKey)
          || fallbackLastActivity);
      } catch (error) {
        console.error("Faollik vaqtini o‘qishda xato:", error);
        return fallbackLastActivity;
      }
    };
    let timer;
    let lastRecordedActivity = 0;
    const checkIdle = () => {
      const lastActivity = readLastActivity();
      const remaining = AI_IDLE_MS - (Date.now() - lastActivity);
      if (remaining <= 0) {
        rotateActiveChat(userId);
        saveActivity();
        timer = window.setTimeout(checkIdle, AI_IDLE_MS);
      } else {
        timer = window.setTimeout(checkIdle, remaining);
      }
    };
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastRecordedActivity < 1000) return;
      lastRecordedActivity = now;
      saveActivity(now);
      window.clearTimeout(timer);
      checkIdle();
    };
    const onPageHide = () => saveActivity();
    const onVisibilityChange = () => {
      if (!document.hidden) {
        window.clearTimeout(timer);
        checkIdle();
      }
    };
    const activityEvents = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"];
    activityEvents.forEach((eventName) => window.addEventListener(eventName, recordActivity, { passive: true }));
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    checkIdle();

    return () => {
      window.clearTimeout(timer);
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, recordActivity));
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [location.pathname, userId]);

  const toggleSidebar = () => setCollapsed((v) => {
    const next = !v;
    localStorage.setItem("nova-sidebar", next ? "collapsed" : "open");
    return next;
  });

  return (
    <div className={`nova-home${collapsed ? " sidebar-collapsed" : ""}${location.pathname === "/shorts" ? " nova-home--shorts" : ""}`}>
      <Header onMenu={toggleSidebar} shorts={location.pathname === "/shorts"} />
      <Sidebar collapsed={collapsed} />
      <main className="nova-content">
        <Suspense fallback={<p className="muted" role="status">Sahifa yuklanmoqda…</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
