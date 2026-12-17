import { useEffect, useState } from "react";
import { Preferences } from "@capacitor/preferences";
import { Capacitor } from "@capacitor/core";
import { Building2, KeyRound, Mail, Server, ShieldCheck } from "lucide-react";
import { ApiError, NetworkError } from "@/lib/api/client";
import { defaultApiBase, getApiBase, serverSettingsAllowed, setApiBase } from "@/lib/api/base";
import { useAuth } from "@/lib/auth/AuthContext";
import { Logo } from "@/ui/extras";
import { Button, Field, Input, Notice } from "@/ui/kit";

const LAST_KEY = "staffsy.lastLogin";

/** Sign-in (mockup #1). Credentials are company code + work email + one-time code; a password field appears here only once password login exists on the server. */
export function LoginScreen() {
  const { requestOtp, login, completeMfa } = useAuth();
  const [step, setStep] = useState<"identity" | "otp" | "mfa">("identity");
  const [tenantCode, setTenantCode] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [devOtp, setDevOtp] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showServer, setShowServer] = useState(false);
  const [server, setServer] = useState(getApiBase() || defaultApiBase());

  useEffect(() => {
    Preferences.get({ key: LAST_KEY }).then(({ value }) => {
      if (!value) return;
      try {
        const v = JSON.parse(value) as { tenantCode: string; email: string };
        setTenantCode(v.tenantCode);
        setEmail(v.email);
      } catch {
        /* ignore */
      }
    });
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : e instanceof NetworkError ? e.message : e instanceof Error && /server|https/i.test(e.message) ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      if (Capacitor.isNativePlatform() && serverSettingsAllowed && showServer) await setApiBase(server);
      const r = await requestOtp(tenantCode.trim().toLowerCase(), email.trim());
      setDevOtp(r.devOtp);
      setStep("otp");
    });

  const verify = () =>
    run(async () => {
      const code = tenantCode.trim().toLowerCase();
      const out = await login({ tenantCode: code, email: email.trim(), otp: otp.trim() });
      await Preferences.set({ key: LAST_KEY, value: JSON.stringify({ tenantCode: code, email: email.trim() }) });
      if (!out.ok) {
        setMfaToken(out.mfaPendingToken);
        setOtp("");
        setStep("mfa");
      }
    });

  const verifyMfa = () =>
    run(async () => {
      await completeMfa(mfaToken, otp.trim(), tenantCode.trim().toLowerCase(), email.trim());
    });

  const icon = (el: React.ReactNode) => <span className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-brand-700">{el}</span>;

  return (
    <div className="mx-auto flex h-full max-w-md flex-col overflow-y-auto px-7 pb-8">
      <div className="pt-safe">
        <div className="pt-14">
          <Logo />
        </div>
      </div>

      <div className="mt-16 flex-1">
        {step === "identity" && (
          <div className="space-y-5">
            <div>
              <h1 className="text-[30px] font-bold tracking-tight">Welcome Back</h1>
              <p className="mt-1 text-[15px] text-ink/70">Sign in to your account</p>
            </div>
            <div className="space-y-3.5">
              <div className="relative">
                {icon(<Building2 size={19} />)}
                <Input className="glass h-14 pl-12" aria-label="Company code" placeholder="Company code" autoCapitalize="none" autoCorrect="off" value={tenantCode} onChange={(e) => setTenantCode(e.target.value)} />
              </div>
              <div className="relative">
                {icon(<Mail size={19} />)}
                <Input className="glass h-14 pl-12" aria-label="Work email" type="email" inputMode="email" autoCapitalize="none" placeholder="Employee email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            {error && <Notice tone="red">{error}</Notice>}
            <Button block loading={busy} disabled={!tenantCode.trim() || !email.includes("@")} onClick={sendCode} className="h-14 text-[16px]">
              Login
            </Button>
            <p className="text-center text-[13px] text-muted">We'll send a one-time code to your work email.</p>
            {Capacitor.isNativePlatform() && serverSettingsAllowed && (
              <div className="pt-1">
                <button className="mx-auto flex items-center gap-1.5 text-xs text-muted" onClick={() => setShowServer((v) => !v)}>
                  <Server size={13} /> Server settings
                </button>
                {showServer && (
                  <div className="mt-2">
                    <Field label="Server URL" hint="For UAT / local testing only.">
                      <Input value={server} onChange={(e) => setServer(e.target.value)} autoCapitalize="none" />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {step === "otp" && (
          <div className="space-y-5">
            <div>
              <h1 className="text-[30px] font-bold tracking-tight">Enter your code</h1>
              <p className="mt-1 text-[15px] text-ink/70">
                We sent a one-time code to <span className="font-medium text-ink">{email}</span>.
              </p>
            </div>
            {devOtp && <Notice icon={<KeyRound size={16} />}>UAT build — use code <b>{devOtp}</b>.</Notice>}
            <Input aria-label="One-time code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} className="glass h-16 text-center text-2xl font-semibold tracking-[0.4em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} autoFocus />
            {error && <Notice tone="red">{error}</Notice>}
            <Button block loading={busy} disabled={otp.length < 4} onClick={verify} className="h-14 text-[16px]">
              Verify & sign in
            </Button>
            <div className="flex justify-center gap-6">
              <Button variant="ghost" size="sm" onClick={sendCode}>Resend code</Button>
              <Button variant="ghost" size="sm" onClick={() => { setStep("identity"); setOtp(""); setError(null); }}>Change email</Button>
            </div>
          </div>
        )}

        {step === "mfa" && (
          <div className="space-y-5">
            <div>
              <h1 className="flex items-center gap-2 text-[30px] font-bold tracking-tight"><ShieldCheck className="text-brand-600" /> Verify</h1>
              <p className="mt-1 text-[15px] text-ink/70">Enter the 6-digit code from your authenticator app.</p>
            </div>
            <Input aria-label="Authenticator code" inputMode="numeric" maxLength={6} className="glass h-16 text-center text-2xl font-semibold tracking-[0.4em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} autoFocus />
            {error && <Notice tone="red">{error}</Notice>}
            <Button block loading={busy} disabled={otp.length !== 6} onClick={verifyMfa} className="h-14 text-[16px]">
              Verify
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
