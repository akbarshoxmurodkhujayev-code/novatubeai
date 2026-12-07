import { useEffect, useRef, useState } from "react";
import api from "../../api/api";

let googleScriptPromise;

function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.id = "google-identity-services";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      googleScriptPromise = undefined;
      reject(new Error("Google kirish oynasini yuklab bo'lmadi"));
    };
    document.head.appendChild(script);
  });
  return googleScriptPromise;
}

function GoogleSignInButton({ onCredential, onError }) {
  const buttonRef = useRef(null);
  const [clientId, setClientId] = useState(import.meta.env.VITE_GOOGLE_CLIENT_ID || "");

  useEffect(() => {
    let active = true;
    if (clientId) return undefined;
    api.get("/auth/config")
      .then(({ data }) => {
        if (active && data.googleClientId) setClientId(data.googleClientId);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [clientId]);

  useEffect(() => {
    let active = true;
    if (!clientId) return undefined;
    const container = buttonRef.current;

    loadGoogleIdentity()
      .then(() => {
        if (!active || !container) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (!response.credential) {
              onError("Google tasdiqlash tokenini qaytarmadi");
              return;
            }
            onCredential(response.credential);
          }
        });
        window.google.accounts.id.renderButton(container, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: Math.min(buttonRef.current.clientWidth || 350, 400),
          logo_alignment: "left"
        });
      })
      .catch((error) => {
        if (active) onError(error.message);
      });

    return () => {
      active = false;
      container?.replaceChildren();
    };
  }, [clientId, onCredential, onError]);

  if (!clientId) return null;

  return <div className="google-signin"><div ref={buttonRef} className="google-signin-button" /></div>;
}

export default GoogleSignInButton;
