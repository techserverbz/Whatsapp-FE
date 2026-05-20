"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, Loader2 } from "lucide-react";
import { apiSendSignupOtp, apiSignup } from "@/lib/api";
import { setToken } from "@/lib/auth";

const inputCls =
  "w-full bg-[var(--bg-4)] border border-transparent focus:border-[var(--accent)] rounded-lg px-3 py-2.5 text-sm text-[var(--fg-0)] outline-none transition";

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    if (!email.trim()) { setError("Email is required"); return; }
    setLoading(true);
    try {
      await apiSendSignupOtp(email.trim());
      setNotice("Verification code sent to your email.");
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send code");
    } finally { setLoading(false); }
  }

  async function doSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !fullName.trim() || !password || !code.trim()) {
      setError("All fields and the code are required"); return;
    }
    setLoading(true);
    try {
      const data = await apiSignup({ username: username.trim(), fullName: fullName.trim(), email: email.trim(), password, code: code.trim() });
      if (data.token) setToken(data.token, true);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-[var(--bg-0)] px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-7">
          <div className="size-12 rounded-2xl bg-[var(--accent)] grid place-items-center mb-3 shadow-lg">
            <MessageCircle className="size-6 text-black" />
          </div>
          <h1 className="text-xl font-semibold text-[var(--fg-0)]">Create your account</h1>
          <p className="text-xs text-[var(--fg-2)] mt-1">An admin will grant you access to business accounts.</p>
        </div>

        <div className="bg-[var(--bg-2)] border border-[var(--line)] rounded-2xl p-6 shadow-xl">
          {error && <p className="mb-3 text-xs text-[var(--rose)] bg-[var(--rose)]/10 rounded-lg px-3 py-2">{error}</p>}
          {notice && <p className="mb-3 text-xs text-[var(--accent)] bg-[var(--accent)]/10 rounded-lg px-3 py-2">{notice}</p>}

          {step === 1 ? (
            <form onSubmit={sendCode} className="flex flex-col gap-3">
              <Field label="Email">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus className={inputCls} placeholder="you@example.com" />
              </Field>
              <Submit loading={loading}>Send verification code</Submit>
            </form>
          ) : (
            <form onSubmit={doSignup} className="flex flex-col gap-3">
              <Field label="Full name">
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus className={inputCls} placeholder="Jane Doe" />
              </Field>
              <Field label="Username">
                <input value={username} onChange={(e) => setUsername(e.target.value)} className={inputCls} placeholder="jane" />
              </Field>
              <Field label="Password">
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} placeholder="8+ chars, mixed case, number, symbol" />
              </Field>
              <Field label={`Code sent to ${email}`}>
                <input value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} placeholder="123456" inputMode="numeric" />
              </Field>
              <Submit loading={loading}>Create account</Submit>
              <button type="button" onClick={() => setStep(1)} className="text-xs text-[var(--fg-2)] hover:text-[var(--accent)]">Use a different email</button>
            </form>
          )}

          <p className="text-xs text-[var(--fg-2)] text-center mt-4">
            Already have an account? <Link href="/login" className="text-[var(--accent)] hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium text-[var(--fg-2)]">{label}</span>
      {children}
    </label>
  );
}

function Submit({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={loading}
      className="mt-1 h-10 rounded-lg bg-[var(--accent)] text-black text-sm font-semibold grid place-items-center hover:brightness-110 transition disabled:opacity-60">
      {loading ? <Loader2 className="size-4 animate-spin" /> : children}
    </button>
  );
}
