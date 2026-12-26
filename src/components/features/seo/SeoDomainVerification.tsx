"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, Globe2, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import {
  confirmSeoDomainVerificationAction,
  getSeoDomainVerificationStatusAction,
  startSeoDomainVerificationAction,
} from "@/app/actions/seo-domain-verification";

type VerificationChallenge = {
  domain: string;
  token: string;
  recordName: string;
  recordType: "TXT";
  recordValue: string;
  expiresAt: string;
};

type VerificationStatus = {
  domain: string;
  status: "unverified" | "verified";
  method: string | null;
  verifiedAt: string | Date | null;
};

export function SeoDomainVerification() {
  const { language, direction } = useTheme();
  const isFa = language === "fa";
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [challenge, setChallenge] = useState<VerificationChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchStatus = useCallback(
    () => getSeoDomainVerificationStatusAction(),
    [],
  );

  const applyStatusResult = useCallback((result: Awaited<ReturnType<typeof getSeoDomainVerificationStatusAction>>) => {
    if (!result.success) {
      setStatus(null);
      setError(result.error);
    } else {
      setStatus(result.result as VerificationStatus);
      setError("");
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      applyStatusResult(await fetchStatus());
    } catch {
      setError(isFa ? "دریافت وضعیت تأیید دامنه ممکن نشد." : "Could not load domain verification status.");
    } finally {
      setLoading(false);
    }
  }, [applyStatusResult, fetchStatus, isFa]);

  useEffect(() => {
    let active = true;

    fetchStatus()
      .then((result) => {
        if (active) applyStatusResult(result);
      })
      .catch(() => {
        if (active) {
          setError(isFa ? "دریافت وضعیت تأیید دامنه ممکن نشد." : "Could not load domain verification status.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyStatusResult, fetchStatus, isFa]);

  const start = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await startSeoDomainVerificationAction();
      if (!result.success) {
        setError(result.error);
      } else if ("alreadyVerified" in result.result && result.result.alreadyVerified) {
        setChallenge(null);
        setNotice(isFa ? "این وب‌سایت قبلاً تأیید شده است." : "This Website is already verified.");
        await refresh();
      } else if ("verification" in result.result) {
        setChallenge(result.result.verification as VerificationChallenge);
        setNotice(isFa ? "رکورد DNS ساخته شد. آن را در تنظیمات DNS دامنه منتشر کنید." : "A DNS challenge was created. Publish the TXT record in your domain DNS settings.");
      }
    } catch {
      setError(isFa ? "ایجاد درخواست تأیید ممکن نشد." : "Could not create a verification challenge.");
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!challenge) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await confirmSeoDomainVerificationAction({ token: challenge.token });
      if (!result.success) {
        const messages: Record<string, [string, string]> = {
          DNS_RECORD_NOT_FOUND: ["رکورد TXT هنوز در DNS قابل مشاهده نیست. پس از انتشار آن دوباره تلاش کنید.", "The TXT record is not visible in DNS yet. Publish it and try again."],
          VERIFICATION_CHALLENGE_INVALID: ["درخواست تأیید نامعتبر یا منقضی شده است. درخواست جدیدی ایجاد کنید.", "The verification challenge is invalid, expired, or already used. Create a new one."],
          WEBSITE_REQUIRED: ["برای این فضای کاری وب‌سایت فعالی ثبت نشده است.", "This Workspace has no active registered Website."],
          WEBSITE_REQUIRES_RESTORATION: ["وب‌سایت این فضای کاری حذف نرم‌افزاری شده و ابتدا باید بازیابی شود.", "This Workspace Website is soft-deleted and must be restored first."],
        };
        setError(messages[result.error]?.[isFa ? 0 : 1] ?? result.error);
      } else {
        setChallenge(null);
        setNotice(isFa ? "مالکیت دامنه در بخش SEO تأیید شد." : "Domain ownership has been verified for SEO.");
        await refresh();
      }
    } catch {
      setError(isFa ? "بررسی رکورد DNS انجام نشد." : "DNS verification could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(isFa ? "کپی شد." : "Copied.");
    } catch {
      setError(isFa ? "کپی خودکار در این مرورگر در دسترس نیست." : "Clipboard access is unavailable in this browser.");
    }
  };

  return (
    <div className="space-y-6 text-start" dir={direction}>
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <ShieldCheck className="text-[var(--sky-blue-500)]" size={26} />
          <h1 className="text-2xl font-black text-[var(--text-primary)]">
            {isFa ? "تأیید مالکیت دامنه" : "Domain ownership verification"}
          </h1>
        </div>
        <p className="max-w-3xl text-sm leading-7 text-[var(--text-muted)]">
          {isFa
            ? "تأیید دامنه فقط برای قابلیت‌های SEO که به اثبات کنترل وب‌سایت نیاز دارند استفاده می‌شود و هیچ نقشی در تکمیل Onboarding یا دسترسی به سایر بخش‌ها ندارد."
            : "Domain verification is used only by SEO capabilities that require proof of Website control. It is not part of onboarding and does not gate access to other product areas."}
        </p>
      </header>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <LoaderCircle className="animate-spin" size={18} />
            {isFa ? "در حال دریافت وضعیت وب‌سایت..." : "Loading Website status..."}
          </div>
        ) : status ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Globe2 className="text-[var(--text-muted)]" size={19} />
                <span className="font-semibold text-[var(--text-primary)]" dir="ltr">{status.domain}</span>
              </div>
              {status.status === "verified" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ox-success-bg)] px-3 py-1 text-xs font-bold text-[var(--ox-success)]">
                  <CheckCircle2 size={14} />{isFa ? "تأیید شده" : "Verified"}
                </span>
              ) : (
                <span className="rounded-full bg-[var(--ox-warning-bg)] px-3 py-1 text-xs font-bold text-[var(--ox-warning)]">
                  {isFa ? "تأیید نشده" : "Not verified"}
                </span>
              )}
            </div>
            {status.status === "verified" && status.verifiedAt && (
              <p className="text-xs text-[var(--text-muted)]">
                {isFa ? "زمان تأیید: " : "Verified at: "}
                {new Date(status.verifiedAt).toLocaleString(isFa ? "fa-IR" : "en-US")}
                {status.method ? ` · ${status.method}` : ""}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={start} disabled={busy || status.status === "verified"} className="inline-flex items-center gap-2 rounded-xl bg-[var(--ox-brand-700)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                {isFa ? "شروع تأیید دامنه" : "Start domain verification"}
              </button>
              <button type="button" onClick={() => void refresh()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] disabled:opacity-50">
                <RefreshCw size={15} />{isFa ? "به‌روزرسانی" : "Refresh"}
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">{error || (isFa ? "وب‌سایت فعالی برای این فضای کاری پیدا نشد." : "No active Website was found for this Workspace.")}</p>
        )}
      </section>

      {challenge && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
          <h2 className="font-bold text-[var(--text-primary)]">{isFa ? "رکورد DNS موردنیاز" : "Required DNS record"}</h2>
          <p className="text-sm leading-6 text-[var(--text-muted)]">
            {isFa ? "رکورد زیر را در DNS دامنه اضافه کنید. پس از انتشار رکورد، دکمه بررسی را بزنید. این درخواست به حساب و نشست فعلی متصل است و پس از یک ساعت منقضی می‌شود." : "Add this record to your domain DNS settings. After it propagates, select Verify. This challenge is bound to your account and current session and expires after one hour."}
          </p>
          {([
            [isFa ? "نام" : "Name", challenge.recordName],
            [isFa ? "نوع" : "Type", challenge.recordType],
            [isFa ? "مقدار" : "Value", challenge.recordValue],
          ] as const).map(([label, value]) => (
            <div key={label} className="space-y-1">
              <span className="text-xs font-bold text-[var(--text-secondary)]">{label}</span>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] p-2">
                <code className="min-w-0 flex-1 break-all text-xs text-[var(--text-primary)]" dir="ltr">{value}</code>
                <button type="button" onClick={() => void copy(value)} className="shrink-0 rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--muted-surface)]" aria-label={isFa ? "کپی" : "Copy"}>
                  <Copy size={15} />
                </button>
              </div>
            </div>
          ))}
          <p className="text-xs text-[var(--text-muted)]">{isFa ? "انقضا: " : "Expires: "}{new Date(challenge.expiresAt).toLocaleString(isFa ? "fa-IR" : "en-US")}</p>
          <button type="button" onClick={confirm} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[var(--ox-brand-700)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            {isFa ? "بررسی رکورد و تأیید" : "Verify DNS record"}
          </button>
        </section>
      )}

      {error && <p role="alert" className="rounded-xl border border-[var(--ox-error)]/30 bg-[var(--ox-error-bg)] p-3 text-sm text-[var(--ox-error)]">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-[var(--ox-success)]/30 bg-[var(--ox-success-bg)] p-3 text-sm text-[var(--ox-success)]">{notice}</p>}
      <p className="text-xs leading-6 text-[var(--text-muted)]">
        {isFa
          ? "این نتیجه، کنترل دامنه را در زمان بررسی ثبت می‌کند و پایش مداوم DNS یا مالکیت را انجام نمی‌دهد. تأیید دامنه به‌تنهایی اشتراک SEO را فعال نمی‌کند."
          : "This records domain control at the time of verification; it does not continuously monitor DNS or ownership. Verification alone does not activate an SEO subscription."}
      </p>
    </div>
  );
}
