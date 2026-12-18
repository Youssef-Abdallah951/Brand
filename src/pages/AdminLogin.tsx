import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LanguageContext";
import { t } from "../i18n/translations";
import { adminAuth, isAdminAuthConfigured, signOutAdmin, verifyAdminAccess } from "../lib/adminAuth";
import { AlertIcon, EyeIcon, LockIcon, UserIcon } from "../components/icons";
import { usePageMeta } from "../lib/meta";

type Notice = { text: string } | null;

export default function AdminLogin() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const denied = (location.state as { reason?: string } | null)?.reason === "forbidden";

  usePageMeta(`${t("adminLoginTitle", lang)} | Jia`);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(
    denied ? { text: t("adminAccessDenied", lang) } : null,
  );

  const field =
    "w-full rounded-2xl border border-line dark:border-[#2e2822] bg-white dark:bg-[#1c1815] text-ink dark:text-[#f3ede3] px-4 py-3.5 text-sm outline-none focus:border-bronze transition placeholder:text-mute/60";

  const fail = (text: string) => {
    setNotice({ text });
    setPassword("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) return fail(t("adminEmailRequired", lang));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return fail(t("adminEmailInvalid", lang));
    }
    if (!password) return fail(t("adminPasswordRequired", lang));
    if (!adminAuth) return fail(t("adminUnavailable", lang));

    setBusy(true);
    try {
      const { error } = await adminAuth.auth.signInWithPassword({
        email: cleanEmail.toLowerCase(),
        password,
      });
      if (error) {
        fail(t("adminInvalidCredentials", lang));
        return;
      }

      // Authorization is decided by the server, never by this email string.
      const access = await verifyAdminAccess();
      if (!access.ok) {
        await signOutAdmin();
        fail(
          access.reason === "forbidden"
            ? t("adminAccessDenied", lang)
            : t("adminUnavailable", lang),
        );
        return;
      }

      setPassword("");
      navigate("/admin", { replace: true });
    } catch {
      fail(t("adminUnavailable", lang));
      try { await signOutAdmin(); } catch { /*noop*/ }
    } finally {
      setBusy(false);
    }
  };

  const visibleNotice = notice ?? (!isAdminAuthConfigured ? { text: t("adminUnavailable", lang) } : null);

  return (
    <main className="min-h-screen bg-white dark:bg-black text-ink dark:text-[#f3ede3]">
      <div className="min-h-screen grid place-items-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-bronze hover:text-bronze-deep transition underline-offset-4 hover:underline"
          >
            <span aria-hidden="true">{lang === "ar" ? "←" : "→"}</span>
            {t("adminBackToStore", lang)}
          </Link>

          <div className="mt-5 rounded-3xl border border-line dark:border-[#2e2822] bg-cream dark:bg-[#191512] soft-shadow p-7 sm:p-9">
            <div className="w-12 h-12 rounded-full bg-sand dark:bg-[#201a15] grid place-items-center text-bronze">
              <LockIcon className="w-6 h-6" />
            </div>
            <h1 className="font-display t-h2 font-bold mt-5">{t("adminLoginTitle", lang)}</h1>
            <p className="text-sm text-mute dark:text-[#a89f92] leading-relaxed mt-2">
              {t("adminLoginSub", lang)}
            </p>

            <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
              <label className="block">
                <span className="text-xs font-bold tracking-wide mb-1.5 block">{t("adminEmail", lang)}</span>
                <span className="relative block">
                  <UserIcon className="w-4 h-4 text-mute absolute top-1/2 -translate-y-1/2 start-4" />
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className={`${field} ps-10`}
                    aria-invalid={Boolean(visibleNotice)}
                    disabled={busy}
                  />
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-bold tracking-wide mb-1.5 block">{t("adminPassword", lang)}</span>
                <span className="relative block">
                  <LockIcon className="w-4 h-4 text-mute absolute top-1/2 -translate-y-1/2 start-4" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`${field} ps-10 pe-20`}
                    aria-invalid={Boolean(visibleNotice)}
                    disabled={busy}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 -translate-y-1/2 end-3 inline-flex items-center gap-1 text-xs font-bold text-bronze hover:text-bronze-deep transition px-1"
                    aria-label={showPassword ? t("adminHidePassword", lang) : t("adminShowPassword", lang)}
                  >
                    <EyeIcon className="w-4 h-4" />
                    {showPassword ? t("adminHidePassword", lang) : t("adminShowPassword", lang)}
                  </button>
                </span>
              </label>

              {visibleNotice && (
                <p
                  role="alert"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-2xl bg-clay/10 border border-clay/25 text-clay text-sm font-bold px-4 py-3"
                >
                  <AlertIcon className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{visibleNotice.text}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-full bg-ink dark:bg-[#f3ede3] text-[#f3ede3] dark:text-ink font-bold text-sm hover:bg-bronze-deep dark:hover:bg-bronze transition btn-press disabled:opacity-60 disabled:cursor-wait"
              >
                {busy ? t("adminLoggingIn", lang) : t("adminLoginBtn", lang)}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
