import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  clearAuth,
  getCaptcha,
  getStoredAuth,
  loginMobile,
  logoutRemote,
  saveAuth,
  sendMobileCode,
  type AuthData,
} from "../lib/auth";
import { t, type Locale } from "../lib/i18n";
import { cancelPendingUpload, syncNow } from "../lib/userData";
import { useLocale } from "../lib/useLocale";

/** Event fired on `window` when the auth state changes (login / logout). */
export const AUTH_EVENT = "gitfun:auth";

export function readAuth(): AuthData | null {
  return getStoredAuth();
}

/** Hook for other islands (favorite buttons) that need to know if a user is signed in. */
export function useAuth(): AuthData | null {
  // Start as signed-out so the first render matches the server HTML (no
  // localStorage there); read the real session in an effect. Otherwise React
  // warns about hydration text mismatch ("登录" vs a masked phone number).
  const [auth, setAuth] = useState<AuthData | null>(null)
  useEffect(() => {
    const onChange = () => setAuth(getStoredAuth());
    window.addEventListener(AUTH_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(AUTH_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  return auth;
}

function maskMobile(m: string): string {
  return m.length < 7 ? m : `${m.slice(0, 3)}****${m.slice(-4)}`;
}

const validPhone = (p: string) => /^1\d{10}$/.test(p);

/**
 * Nav account control + login modal.
 * Signed out: shows 「登录」, opens a phone + captcha + SMS-code dialog.
 * Signed in:  shows the masked phone; the dialog offers sign-out.
 * On mount, a stored session triggers a background favorites sync.
 */
export default function LoginButton() {
  const [locale] = useLocale();
  // Start as signed-out so the first render matches the server HTML (no
  // localStorage there); read the real session in an effect. Otherwise React
  // warns about hydration text mismatch ("登录" vs a masked phone number).
  const [auth, setAuth] = useState<AuthData | null>(null)
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [captchaUid, setCaptchaUid] = useState("");
  const [captchaImage, setCaptchaImage] = useState("");
  const [captchaCode, setCaptchaCode] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  };

  const loadCaptcha = async () => {
    setBusy(true);
    setError("");
    try {
      const { captchaUid: uid, captchaImage: image } = await getCaptcha();
      setCaptchaUid(uid);
      setCaptchaImage(image);
      setCaptchaCode("");
    } catch (e) {
      setCaptchaUid("");
      setCaptchaImage("");
      setError(e instanceof Error ? e.message : t("auth.captchaFailed", locale));
    } finally {
      setBusy(false);
    }
  };

  // Restore the stored session after mount (first render is null to match SSR).
  useEffect(() => {
    const stored = getStoredAuth();
    if (stored) {
      setAuth(stored);
      void syncNow().catch(() => {});
    }
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((v) => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Lock body scroll while the modal is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Escape closes the modal.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy]);

  const openModal = () => {
    setOpen(true);
    setError("");
    setNotice("");
    if (!auth && !captchaUid) void loadCaptcha();
  };

  const handleSendCode = async () => {
    if (!validPhone(phone)) return setError(t("auth.phoneInvalid", locale));
    if (!captchaCode.trim()) return setError(t("auth.captchaMissing", locale));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await sendMobileCode(phone, captchaUid, captchaCode.trim());
      if (result.code !== 200) {
        // Only a wrong captcha (-1) invalidates the image; other errors keep input.
        if (result.code === -1) await loadCaptcha();
        setError(result.message || t("auth.sendFailed", locale));
        return;
      }
      setNotice(t("auth.sent", locale));
      setCountdown(60);
    } catch {
      setError(t("auth.network", locale));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    if (!validPhone(phone)) return setError(t("auth.phoneInvalid", locale));
    if (!smsCode.trim()) return setError(t("auth.smsMissing", locale));
    if (!captchaCode.trim()) return setError(t("auth.captchaMissing", locale));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { result, auth: newAuth } = await loginMobile(phone, smsCode.trim(), captchaUid, captchaCode.trim());
      if (result.code !== 200 || !newAuth) {
        if (result.code === -1) await loadCaptcha();
        setError(result.message || t("auth.loginFailed", locale));
        return;
      }
      saveAuth(newAuth);
      setAuth(newAuth);
      window.dispatchEvent(new Event(AUTH_EVENT));
      setOpen(false);
      setPhone("");
      setSmsCode("");
      setCaptchaCode("");
      setCaptchaUid("");
      setCaptchaImage("");
      showToast(t("auth.loginOkSyncing", locale));
      try {
        const synced = await syncNow();
        showToast(synced ? t("auth.loginOkSynced", locale) : t("auth.loginOk", locale));
      } catch {
        showToast(t("auth.loginOk", locale));
      }
    } catch {
      setError(t("auth.network", locale));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      cancelPendingUpload();
      await logoutRemote(auth?.accessToken);
    } catch {
      /* best effort */
    } finally {
      clearAuth();
      setAuth(null);
      setBusy(false);
      setOpen(false);
      window.dispatchEvent(new Event(AUTH_EVENT));
      showToast(t("auth.loggedOut", locale));
    }
  };

  const btn = "rounded-md px-3 py-1.5 text-sm transition-colors disabled:opacity-60";
  const input =
    "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-haspopup="dialog"
        title={auth ? auth.user.mobile || auth.user.nickname : t("auth.login", locale)}
        className="rounded-md border border-zinc-300 px-3 py-1 text-xs text-zinc-700 hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white"
      >
        {auth ? maskMobile(auth.user.mobile || auth.user.nickname || auth.user.uid) : t("auth.login", locale)}
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4"
            onClick={() => !busy && setOpen(false)}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={auth ? t("auth.account", locale) : t("auth.phoneLogin", locale)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">{auth ? t("auth.account", locale) : t("auth.phoneLogin", locale)}</h2>
              <button type="button" onClick={() => !busy && setOpen(false)} aria-label={t("auth.close", locale)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                ✕
              </button>
            </div>

            {auth ? (
              <div className="text-center">
                {auth.user.avatar ? (
                  <img src={auth.user.avatar} alt="" width={56} height={56} className="mx-auto rounded-full" referrerPolicy="no-referrer" />
                ) : (
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-zinc-100 text-2xl dark:bg-zinc-800">👤</div>
                )}
                <p className="mt-3 font-medium">{auth.user.nickname || t("auth.user", locale)}</p>
                {auth.user.mobile && <p className="text-xs text-zinc-500">{maskMobile(auth.user.mobile)}</p>}
                <p className="mt-3 text-xs text-zinc-500">{t("auth.syncHint", locale)}</p>
                <button type="button" onClick={handleLogout} disabled={busy} className={`${btn} mt-4 w-full border border-zinc-300 text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300`}>
                  {busy ? t("auth.logoutBusy", locale) : t("auth.logout", locale)}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-xs text-zinc-600 dark:text-zinc-400">
                  {t("auth.phone", locale)}
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={phone}
                    placeholder={t("auth.phonePlaceholder", locale)}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    autoComplete="tel"
                    className={`${input} mt-1`}
                  />
                </label>

                <label className="block text-xs text-zinc-600 dark:text-zinc-400">
                  {t("auth.captcha", locale)}
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      value={captchaCode}
                      placeholder={t("auth.captchaPlaceholder", locale)}
                      onChange={(e) => setCaptchaCode(e.target.value.trim())}
                      autoComplete="off"
                      className={input}
                    />
                    {captchaImage ? (
                      <img
                        src={captchaImage}
                        alt={t("auth.captcha", locale)}
                        title={t("auth.captchaRefresh", locale)}
                        onClick={loadCaptcha}
                        className="h-9 w-28 cursor-pointer rounded-md border border-zinc-300 object-cover dark:border-zinc-700"
                      />
                    ) : (
                      <button type="button" onClick={loadCaptcha} disabled={busy} className={`${btn} border border-zinc-300 text-xs dark:border-zinc-700`}>
                        {t("auth.captchaRefresh", locale)}
                      </button>
                    )}
                  </div>
                </label>

                <label className="block text-xs text-zinc-600 dark:text-zinc-400">
                  {t("auth.sms", locale)}
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={smsCode}
                      placeholder={t("auth.smsPlaceholder", locale)}
                      onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ""))}
                      autoComplete="one-time-code"
                      className={input}
                    />
                    <button type="button" onClick={handleSendCode} disabled={busy || countdown > 0} className={`${btn} shrink-0 bg-zinc-900 text-white hover:bg-zinc-700 disabled:hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300`}>
                      {countdown > 0 ? t("auth.resendIn", locale, { n: countdown }) : t("auth.send", locale)}
                    </button>
                  </div>
                </label>

                {error && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {error}
                  </p>
                )}
                {notice && <p className="text-xs text-emerald-600 dark:text-emerald-400">{notice}</p>}

                <button type="button" onClick={handleLogin} disabled={busy} className={`${btn} w-full bg-zinc-900 font-medium text-white hover:bg-zinc-700 disabled:hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300`}>
                  {busy ? t("auth.sending", locale) : t("auth.login", locale)}
                </button>

                <p className="text-center text-[11px] text-zinc-500">{t("auth.hint", locale)}</p>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {toast &&
        createPortal(
          <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-md bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
            {toast}
          </div>,
          document.body,
        )}
    </>
  );
}
