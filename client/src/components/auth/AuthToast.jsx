import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

function AuthToast({ message, type = "error", onDismiss }) {
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          className={`auth-toast ${type}`}
          role={type === "error" ? "alert" : "status"}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
        >
          <span>{message}</span>
          <button type="button" aria-label="Xabarni yopish" onClick={onDismiss}><X size={16} /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default AuthToast;
