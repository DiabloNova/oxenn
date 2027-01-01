"use client";

import React, { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/Card";
import { SeorchableLogo } from "@/components/marketing/SeorchableLogo";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Mail, RotateCw } from "lucide-react";
import { requestVerification, verifyEmailAction, verifyLegacyEmailAction } from "@/app/actions/auth";
import { getSafeLocaleReturnTo } from "@/services/auth/return-to";
import { normalizeVerificationCodeInput } from "@/services/auth/verification-code";

export default function VerifyEmailPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = use(params);
  const isFa = locale === "fa";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = useAuth();
  const [email, setEmail] = useState(searchParams?.get("email") ?? "");
  const [code, setCode] = useState(searchParams?.get("code") ?? "");
  const legacyToken = searchParams?.get("token") ?? "";
  const requestedReturnTo = searchParams?.get("returnTo") ?? "";
  const postVerificationDestination = getSafeLocaleReturnTo(requestedReturnTo, locale) ?? `/${locale}/dashboard/profile`;
  const loginHref = `/${locale}/login?returnTo=${encodeURIComponent(postVerificationDestination)}`;
  const deliveryFailed = searchParams?.get("delivery") === "failed";
  const recoveryRequested = searchParams?.get("recovery") === "1";
  const [error, setError] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isLegacyVerifying, setIsLegacyVerifying] = useState(Boolean(legacyToken));
  const legacyVerificationStarted = useRef("");
  const [isResending, setIsResending] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [sessionError, setSessionError] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(recoveryRequested || deliveryFailed ? 0 : 60);
  const [resendMessage, setResendMessage] = useState("");

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const t = {
    title: isFa ? "تأیید ایمیل" : "Verify your email",
    desc: isFa ? "کد ۸ رقمی ارسال‌شده به ایمیل خود را وارد کنید تا ثبت‌نام تکمیل شود." : "Enter the 8-digit code sent to your email to complete registration.",
    email: isFa ? "آدرس ایمیل" : "Email address",
    code: isFa ? "کد تأیید ۸ رقمی" : "8-digit verification code",
    verify: isFa ? "تأیید ایمیل و ورود به حساب" : "Verify email and sign in",
    verifying: isFa ? "در حال تأیید..." : "Verifying...",
    resend: isFa ? "ارسال مجدد کد" : "Resend code",
    resendIn: isFa ? `ارسال مجدد تا ${resendCooldown} ثانیه دیگر` : `Resend in ${resendCooldown}s`,
    home: isFa ? "بازگشت به صفحه اصلی" : "Back to home",
    login: isFa ? "ورود به حساب" : "Sign in",
    verified: isFa ? "ایمیل تأیید شد" : "Email verified",
    account: isFa ? "حساب شما تأیید شد؛ برای ورود به پیشخوان از گزینه زیر استفاده کنید." : "Your account is verified. Use the button below to open your dashboard account.",
    resendFailed: isFa ? "ارسال کد انجام نشد. لطفاً دوباره تلاش کنید." : "The code could not be sent. Please try again.",
    invalid: isFa ? "کد واردشده معتبر نیست یا منقضی شده است." : "The code is invalid or has expired.",
    legacyPending: isFa ? "در حال بررسی لینک تأیید قدیمی..." : "Verifying your existing email confirmation link...",
    sessionFailed: isFa ? "ایمیل تأیید شد، اما ایجاد نشست خودکار موفق نشد. لطفاً وارد حساب خود شوید." : "Email was verified, but automatic sign-in could not be completed. Please sign in.",
    deliveryFailed: isFa ? "ارسال اولیه ایمیل ناموفق بود. می‌توانید کد را از این صفحه دوباره درخواست کنید." : "The initial email could not be delivered. You can request a new code here.",
  };

  // Preserve verification links already emailed by the previous SHA-256 token flow.
  // New registrations use the 8-digit code form below.
  useEffect(() => {
    if (!legacyToken || legacyVerificationStarted.current === legacyToken) return;
    legacyVerificationStarted.current = legacyToken;
    setIsLegacyVerifying(true);
    setError("");
    setIsVerified(false);
    setSessionError(false);
    const verifyLegacyLink = async () => {
      try {
        const result = await verifyLegacyEmailAction(legacyToken);
        if (legacyVerificationStarted.current !== legacyToken) return;
        if (!result.success) {
          setError(isFa ? "لینک تأیید نامعتبر یا منقضی شده است." : "This verification link is invalid or has expired.");
          return;
        }
        setIsVerified(true);
        if (!result.sessionCreated) {
          setSessionError(true);
          return;
        }
        try {
          const session = await refreshSession();
          if (legacyVerificationStarted.current !== legacyToken) return;
          if (!session.user || session.status !== "authenticated") {
            setSessionError(true);
            return;
          }
          router.replace(postVerificationDestination);
          router.refresh();
        } catch {
          if (legacyVerificationStarted.current === legacyToken) setSessionError(true);
        }
      } catch {
        if (legacyVerificationStarted.current === legacyToken) {
          setError(isFa ? "تأیید لینک انجام نشد. ایمیل خود را وارد کنید و کد تازه بگیرید." : "The link could not be verified. Enter your email to request a new code.");
        }
      } finally {
        if (legacyVerificationStarted.current === legacyToken) setIsLegacyVerifying(false);
      }
    };

    void verifyLegacyLink();
  }, [legacyToken, isFa, locale, refreshSession, router, postVerificationDestination]);

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!email.trim() || !/^\d{8}$/.test(code)) {
      setError(isFa ? "ایمیل و کد ۸ رقمی را به‌درستی وارد کنید." : "Enter a valid email address and an 8-digit code.");
      return;
    }
    setIsVerifying(true);
    try {
      const result = await verifyEmailAction(email.trim(), code);
      if (!result.success) throw new Error("INVALID_CODE");
      setIsVerified(true);
      if (!result.sessionCreated) {
        setSessionError(true);
        return;
      }
      try {
        const session = await refreshSession();
        if (session.status !== "authenticated" || !session.user) {
          setSessionError(true);
          return;
        }
        router.replace(postVerificationDestination);
        router.refresh();
      } catch {
        setSessionError(true);
      }
    } catch {
      setError(t.invalid);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim() || isResending || resendCooldown > 0) return;
    setIsResending(true);
    setError("");
    setResendMessage("");
    try {
      const result = await requestVerification(email.trim(), locale as "fa" | "en");
      if (!result.success) throw new Error(result.errorCode ?? "SEND_FAILED");
      setResendCooldown(60);
      setResendMessage(isFa ? "در صورت ثبت بودن ایمیل و فعال بودن سرویس ارسال، کد جدید ارسال می‌شود." : "If the email is registered and delivery is configured, a new code will be sent.");
    } catch {
      setError(t.resendFailed);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--background)] p-4" dir={isFa ? "rtl" : "ltr"}>
      <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-20" />
      <div className="relative z-10 w-full max-w-[460px] space-y-6">
        <div className="flex flex-col items-center"><Link href={`/${locale}`} className="flex items-center gap-2"><SeorchableLogo className="h-10 w-10"/><span className="text-xl font-black text-[var(--text-primary)]">{isFa ? "اوژن" : "oxenn"}</span></Link></div>
        <Card className="rounded-3xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-2 shadow-2xl sm:p-4">
          <CardHeader className="text-center">
            <CardTitle className="text-xl font-black">{isVerified ? t.verified : t.title}</CardTitle>
            <CardDescription className="mt-1 text-xs leading-relaxed">{isVerified ? t.account : t.desc}</CardDescription>
          </CardHeader>
          <CardContent>
            {isVerified ? (
              <div className="space-y-4 text-center">
                <CheckCircle2 className="mx-auto text-emerald-500" size={42}/>
                {sessionError && <p role="alert" className="text-sm text-amber-600">{t.sessionFailed}</p>}
                <Link href={sessionError ? loginHref : postVerificationDestination} className="block rounded-xl bg-[var(--sky-blue-500)] px-4 py-3 text-sm font-bold text-white">{sessionError ? t.login : (isFa ? "رفتن به حساب کاربری" : "Go to my account")}</Link>
              </div>
            ) : isLegacyVerifying ? (
              <p role="status" className="py-6 text-center text-sm text-[var(--text-muted)]">{t.legacyPending}</p>
            ) : (
              <div className="space-y-4">
                {deliveryFailed && <p className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700">{t.deliveryFailed}</p>}
                {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-[var(--color-error)]/25 bg-[var(--color-error)]/10 p-3 text-xs text-[var(--color-error)]"><AlertCircle size={15} className="mt-0.5 shrink-0"/><span>{error}</span></div>}
                <form onSubmit={handleVerify} className="space-y-4">
                  <Input type="email" inputMode="email" label={t.email} value={email} onChange={(event) => setEmail(event.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={isVerifying} required />
                  <Input
                    label={t.code}
                    value={code}
                    onChange={(event) => {
                      setCode(normalizeVerificationCodeInput(event.target.value));
                    }}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={16}
                    disabled={isVerifying}
                    required
                    className="text-center text-lg tracking-[0.35em]"
                  />
                  <Button type="submit" variant="primary" disabled={isVerifying} className="w-full py-3">{isVerifying ? t.verifying : <span className="inline-flex items-center justify-center gap-2"><CheckCircle2 size={15}/>{t.verify}</span>}</Button>
                </form>
                <div className="border-t border-[var(--border)] pt-4 text-center">
                  <button type="button" onClick={handleResend} disabled={isResending || resendCooldown > 0 || !email.trim()} className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--sky-blue-500)] disabled:cursor-not-allowed disabled:opacity-50">
                    {isResending ? <RotateCw size={14} className="animate-spin"/> : <Mail size={14}/>} {resendCooldown > 0 ? t.resendIn : t.resend}
                  </button>
                  {resendMessage && <p className="mt-2 text-xs text-emerald-600">{resendMessage}</p>}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href={`/${locale}`} className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">{isFa ? <ArrowRight size={14}/> : <ArrowLeft size={14}/>}<span>{t.home}</span></Link>
          <Link href={loginHref} className="text-xs text-[var(--sky-blue-500)] hover:underline">{t.login}</Link>
        </div>
      </div>
    </div>
  );
}
