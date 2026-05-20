"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, Loader2, Eye, EyeOff } from "lucide-react";
import { apiLogin, apiForgotPassword, apiResetPassword } from "@/lib/api";
import { setToken } from "@/lib/auth";

type Mode = "login" | "forgot" | "reset";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);

  // forgot/reset state
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!loginId.trim() || !password) { setError("Username and password are required"); return; }
    setLoading(true);
    try {
      const data = await apiLogin(loginId.trim(), password);
      if (data.token) setToken(data.token, remember);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    if (!email.trim()) { setError("Email is required"); return; }
    setLoading(true);
    try {
      await apiForgotPassword(email.trim());
      setNotice("We sent a 6-digit code to your email.");
      setMode("reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send code");
    } finally { setLoading(false); }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    if (!code.trim() || !newPassword) { setError("Code and new password are required"); return; }
    setLoading(true);
    try {
      await apiResetPassword(email.trim(), code.trim(), newPassword);
      setNotice("Password updated. Please log in.");
      setMode("login"); setPassword(""); setCode(""); setNewPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-[var(--bg-0)] px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-7">
          <div className="size-12 rounded-2xl bg-[var(--accent)] grid place-items-center mb-3 shadow-lg">
            <MessageCircle className="size-6 text-black" />
          </div>
          <h1 className="text-xl font-semibold text-[var(--fg-0)]">WhatsApp Panel</h1>
          <p className="text-xs text-[var(--fg-2)] mt-1">
            {mode === "login" ? "Sign in to your account" : "Reset your password"}
          </p>
        </div>

        <div className="bg-[var(--bg-2)] border border-[var(--line)] rounded-2xl p-6 shadow-xl">
          {error && <p className="mb-3 text-xs text-[var(--rose)] bg-[var(--rose)]/10 rounded-lg px-3 py-2">{error}</p>}
          {notice && <p className="mb-3 text-xs text-[var(--accent)] bg-[var(--accent)]/10 rounded-lg px-3 py-2">{notice}</p>}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <Field label="Username or email">
                <input value={loginId} onChange={(e) => setLoginId(e.target.value)} autoFocus
                  className={inputCls} placeholder="admin" />
              </Field>
              <Field label="Password">
                <div className="relative">
                  <input type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                    className={inputCls} placeholder="••••••••" />
                  <button type="button" onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--fg-2)] hover:text-[var(--fg-0)]">
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <label className="flex items-center gap-2 text-xs text-[var(--fg-1)] select-none">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[var(--accent)]" />
                Remember me
              </label>
              <SubmitButton loading={loading}>Sign in</SubmitButton>
              <div className="flex items-center justify-between text-xs mt-1">
                <button type="button" onClick={() => { setMode("forgot"); setError(null); setNotice(null); }}
                  className="text-[var(--fg-2)] hover:text-[var(--accent)]">Forgot password?</button>
                <Link href="/signup" className="text-[var(--accent)] hover:underline">Create account</Link>
              </div>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="flex flex-col gap-3">
              <Field label="Account email">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus className={inputCls} placeholder="you@example.com" />
              </Field>
              <SubmitButton loading={loading}>Send reset code</SubmitButton>
              <button type="button" onClick={() => { setMode("login"); setError(null); setNotice(null); }}
                className="text-xs text-[var(--fg-2)] hover:text-[var(--accent)]">Back to sign in</button>
            </form>
          )}

          {mode === "reset" && (
            <form onSubmit={handleReset} className="flex flex-col gap-3">
              <Field label="6-digit code">
                <input value={code} onChange={(e) => setCode(e.target.value)} autoFocus className={inputCls} placeholder="123456" inputMode="numeric" />
              </Field>
              <Field label="New password">
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputCls} placeholder="Strong password" />
              </Field>
              <SubmitButton loading={loading}>Update password</SubmitButton>
              <button type="button" onClick={() => { setMode("login"); setError(null); setNotice(null); }}
                className="text-xs text-[var(--fg-2)] hover:text-[var(--accent)]">Back to sign in</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full bg-[var(--bg-4)] border border-transparent focus:border-[var(--accent)] rounded-lg px-3 py-2.5 text-sm text-[var(--fg-0)] outline-none transition";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium text-[var(--fg-2)]">{label}</span>
      {children}
    </label>
  );
}

function SubmitButton({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={loading}
      className="mt-1 h-10 rounded-lg bg-[var(--accent)] text-black text-sm font-semibold grid place-items-center hover:brightness-110 transition disabled:opacity-60">
      {loading ? <Loader2 className="size-4 animate-spin" /> : children}
    </button>
  );
}
