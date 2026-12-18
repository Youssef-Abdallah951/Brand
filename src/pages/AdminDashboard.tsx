import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LanguageContext";
import { t } from "../i18n/translations";
import { signOutAdmin, verifyAdminAccess, adminAuth } from "../lib/adminAuth";
import { AlertIcon, CheckIcon, LockIcon } from "../components/icons";
import { usePageMeta } from "../lib/meta";

type Status = "verifying" | "allowed" | "unavailable";

export default function AdminDashboard() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("verifying");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  usePageMeta(`${t("adminDashboardTitle", lang)} | Jia`);

  const check = useCallback(async () => {
    const result = await verifyAdminAccess();
    if (result.ok) {
      setEmail(result.email);
      setStatus("allowed");
      return;
    }
    if (result.reason === "unavailable") {
      setStatus("unavailable");
      return;
    }
    try { await signOutAdmin(); } catch { /*noop*/ }
    navigate("/admin/login", {
      replace: true,
      state: result.reason === "forbidden" ? { reason: "forbidden" } : null,
    });
  }, [navigate]);

  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => {
    void (async () => {
      // Retry getSession() a few times to allow session restoration from localStorage
      // getSession() may return null on first mount before localStorage sync completes
      let attempts = 0;
      const maxAttempts = 5;
      let sessionRestored = false;

      while (attempts < maxAttempts && !sessionRestored) {
        const { data, error } = await adminAuth!.auth.getSession();
        if (error || !data?.session?.access_token) {
          attempts++;
          if (attempts >= maxAttempts) {
            // After retries, try verifyAdminAccess one final time
            const r = await verifyAdminAccess();
            if (r.ok) {
              setEmail(r.email);
              setStatus("allowed");
            } else if (r.reason === "unavailable") {
              setStatus("unavailable");
            } else {
              try { await signOutAdmin(); } catch { /*noop*/ }
              navigate("/admin/login", {
                replace: true,
                state: r.reason === "forbidden" ? { reason: "forbidden" } : null,
              });
            }
            sessionRestored = true;
          } else {
            // Wait briefly before retrying (100ms, 200ms, 300ms, ...)
            await new Promise((resolve) => setTimeout(resolve, 100 * attempts));
          }
          continue;
        }
        // Session is restored, now verify admin access
        const r = await verifyAdminAccess();
        if (r.ok) {
          setEmail(r.email);
          setStatus("allowed");
        } else if (r.reason === "unavailable") {
          setStatus("unavailable");
        } else {
          try { await signOutAdmin(); } catch { /*noop*/ }
          navigate("/admin/login", {
            replace: true,
            state: r.reason === "forbidden" ? { reason: "forbidden" } : null,
          });
        }
        sessionRestored = true;
      }
    })();
  }, [navigate]);

  const logout = async () => {
    setBusy(true);
    try { await signOutAdmin(); } catch { /*noop*/ }
    navigate("/admin/login", { replace: true });
  };

  const card = "w-full max-w-xl rounded-3xl border border-line dark:border-[#2e2822] bg-cream dark:bg-[#191512] soft-shadow p-7 sm:p-10";

  return (
    <main className="min-h-screen bg-white dark:bg-black text-ink dark:text-[#f3ede3] grid place-items-center px-4 py-12">
      <div className="w-full flex flex-col items-center">
        <div className="w-14 h-14 rounded-full bg-sand dark:bg-[#201a15] grid place-items-center text-bronze">
          <LockIcon className="w-7 h-7" />
        </div>

        {status === "verifying" ? (
          <div className={`${card} mt-5 text-center`} aria-live="polite">
            <h1 className="font-display t-h3 font-bold">{t("adminVerifying", lang)}</h1>
            <div className="mx-auto mt-5 h-1 w-28 rounded-full bg-line dark:bg-[#2e2822] overflow-hidden">
              <span className="block h-full w-1/2 bg-bronze animate-pulse" />
            </div>
          </div>
        ) : status === "unavailable" ? (
          <div className={`${card} mt-5 text-center`} role="alert">
            <AlertIcon className="w-9 h-9 mx-auto text-clay" />
            <h1 className="font-display t-h3 font-bold mt-4">{t("adminDeniedTitle", lang)}</h1>
            <p className="text-sm text-mute dark:text-[#a89f92] leading-relaxed mt-2">
              {t("adminUnavailable", lang)}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => void check()}
                className="min-h-[44px] px-6 rounded-full bg-ink dark:bg-[#f3ede3] text-[#f3ede3] dark:text-ink font-bold text-sm hover:bg-bronze-deep transition btn-press"
              >
                {t("adminRetry", lang)}
              </button>
              <Link to="/" className="min-h-[44px] inline-flex items-center px-6 rounded-full border border-line dark:border-[#2e2822] font-bold text-sm hover:bg-sand dark:hover:bg-[#201a15] transition">
                {t("adminBackToStore", lang)}
              </Link>
            </div>
          </div>
        ) : (
          <div className={`${card} mt-5`}>
            <div className="w-10 h-10 rounded-full bg-bronze/10 text-bronze grid place-items-center">
              <CheckIcon className="w-6 h-6" />
            </div>
            <h1 className="font-display t-h3 font-bold mt-5">{t("adminDashboardTitle", lang)}</h1>
            <p className="text-sm text-mute dark:text-[#a89f92] leading-relaxed mt-2">
              {t("adminDashboardSub", lang)}
            </p>
            <div className="mt-6 rounded-2xl bg-white dark:bg-[#1c1815] border border-line dark:border-[#2e2822] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-mute dark:text-[#a89f92] font-bold">{t("adminSignedInAs", lang)}</span>
              <span dir="ltr" className="text-sm font-bold text-bronze-deep dark:text-bronze">{email}</span>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={() => void logout()}
                disabled={busy}
                className="min-h-[44px] px-6 rounded-full bg-ink dark:bg-[#f3ede3] text-[#f3ede3] dark:text-ink font-bold text-sm hover:bg-bronze-deep transition btn-press disabled:opacity-60"
              >
                {t("adminLogout", lang)}
              </button>
              <Link to="/" className="min-h-[44px] inline-flex items-center px-6 rounded-full border border-line dark:border-[#2e2822] font-bold text-sm hover:bg-sand dark:hover:bg-[#201a15] transition">
                {t("adminBackToStore", lang)}
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
