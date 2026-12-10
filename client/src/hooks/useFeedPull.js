import { useEffect } from "react";

export default function useFeedPull(reload, area, blocked = false) {
  useEffect(() => {
    if (blocked) return undefined;
    const element = area?.current || window;
    let start;
    function atTop() {
      return area ? element.scrollTop <= 1 : window.scrollY <= 1;
    }
    const touchStart = (event) => {
      start = null;
      if (!atTop() || event.touches.length !== 1 || event.target.closest?.("input, textarea, .drawer, .short-rail, .short-info .row, .short-feed-tools")) return;
      start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    };
    const touchMove = (event) => {
      if (!start || !atTop() || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const down = touch.clientY - start.y;
      if (down > 12 && down > 1.5 * Math.abs(touch.clientX - start.x) && event.cancelable) event.preventDefault();
    };
    const touchEnd = (event) => {
      const touch = event.changedTouches[0];
      const refresh = start && atTop() && touch && touch.clientY - start.y >= 80 &&
        touch.clientY - start.y > 1.5 * Math.abs(touch.clientX - start.x);
      start = null;
      if (refresh) void reload();
    };
    const cancel = () => { start = null; };
    element.addEventListener("touchstart", touchStart, { passive: true });
    element.addEventListener("touchmove", touchMove, { passive: false });
    element.addEventListener("touchend", touchEnd, { passive: true });
    element.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      element.removeEventListener("touchstart", touchStart);
      element.removeEventListener("touchmove", touchMove);
      element.removeEventListener("touchend", touchEnd);
      element.removeEventListener("touchcancel", cancel);
    };
  }, [area, blocked, reload]);
}
