"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, ShieldCheck, Check, LogOut } from "lucide-react";
import {
  adminListUsers, adminListAccounts, adminGetUserAccess, adminSetUserAccess, adminUpdateUser,
  type AdminUser, type AdminAccount,
} from "@/lib/api";
import { fetchMe, logout } from "@/lib/auth";

export default function AdminPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [access, setAccess] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const me = await fetchMe();
      if (!me) { router.replace("/login"); return; }
      if (me.role !== "admin") { router.replace("/"); return; }
      setAuthChecked(true);
    })();
  }, [router]);

  const loadAll = useCallback(async () => {
    const [u, a] = await Promise.all([adminListUsers(), adminListAccounts()]);
    setUsers(u);
    setAccounts(a);
  }, []);

  useEffect(() => { if (authChecked) loadAll(); }, [authChecked, loadAll]);

  async function openUser(u: AdminUser) {
    setSelectedUser(u);
    setSavedMsg(null);
    const ids = await adminGetUserAccess(u.id);
    setAccess(new Set(ids));
  }

  function toggle(id: string) {
    setAccess((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function save() {
    if (!selectedUser) return;
    setSaving(true);
    const ok = await adminSetUserAccess(selectedUser.id, [...access]);
    setSaving(false);
    setSavedMsg(ok ? "Access saved." : "Failed to save.");
  }

  async function toggleDisabled(u: AdminUser) {
    await adminUpdateUser(u.id, { isDisabled: !u.isDisabled });
    loadAll();
  }

  if (!authChecked) {
    return <div className="min-h-screen grid place-items-center bg-[var(--bg-0)]"><Loader2 className="size-6 animate-spin text-[var(--fg-2)]" /></div>;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-0)] text-[var(--fg-0)]">
      <header className="flex items-center gap-3 px-6 py-4 border-b border-[var(--line)] bg-[var(--bg-1)]">
        <Link href="/" className="size-8 rounded-lg grid place-items-center hover:bg-[var(--bg-4)] transition" title="Back to chats">
          <ArrowLeft className="size-4" />
        </Link>
        <ShieldCheck className="size-5 text-[var(--accent)]" />
        <h1 className="text-sm font-semibold">Admin Panel</h1>
        <span className="text-xs text-[var(--fg-2)]">Users &amp; business-account access</span>
        <button onClick={logout} className="ml-auto flex items-center gap-1.5 text-xs text-[var(--fg-2)] hover:text-[var(--rose)] transition">
          <LogOut className="size-3.5" /> Log out
        </button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 max-w-5xl mx-auto">
        {/* Users */}
        <section>
          <h2 className="text-xs font-semibold text-[var(--fg-2)] uppercase tracking-wide mb-3">Users ({users.length})</h2>
          <div className="flex flex-col gap-2">
            {users.map((u) => (
              <button key={u.id} onClick={() => openUser(u)}
                className={`text-left rounded-xl border px-4 py-3 transition ${selectedUser?.id === u.id ? "border-[var(--accent)] bg-[var(--bg-3)]" : "border-[var(--line)] bg-[var(--bg-2)] hover:bg-[var(--bg-3)]/60"}`}>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{u.fullName || u.username}</span>
                  {u.role === "admin" && <span className="text-[9px] font-bold uppercase bg-[var(--accent)]/20 text-[var(--accent)] px-1.5 py-0.5 rounded">admin</span>}
                  {u.isDisabled && <span className="text-[9px] font-bold uppercase bg-[var(--rose)]/20 text-[var(--rose)] px-1.5 py-0.5 rounded">disabled</span>}
                </div>
                <div className="text-[11px] text-[var(--fg-2)] mt-0.5">@{u.username} · {u.email}</div>
                {u.role !== "admin" && (
                  <button onClick={(e) => { e.stopPropagation(); toggleDisabled(u); }}
                    className="mt-2 text-[10px] text-[var(--fg-2)] hover:text-[var(--fg-0)] underline">
                    {u.isDisabled ? "Enable account" : "Disable account"}
                  </button>
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Access editor */}
        <section>
          <h2 className="text-xs font-semibold text-[var(--fg-2)] uppercase tracking-wide mb-3">Business accounts</h2>
          {!selectedUser ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--fg-2)]">
              Select a user to choose which WhatsApp accounts they can view.
            </div>
          ) : selectedUser.role === "admin" ? (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-2)] p-6 text-sm text-[var(--fg-1)]">
              <b>{selectedUser.fullName}</b> is an admin and can already view all accounts.
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-2)] p-4">
              <p className="text-xs text-[var(--fg-2)] mb-3">Accounts <b className="text-[var(--fg-0)]">{selectedUser.fullName}</b> can view:</p>
              <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto">
                {accounts.length === 0 && <p className="text-xs text-[var(--fg-2)]">No business accounts linked yet.</p>}
                {accounts.map((a) => {
                  const on = access.has(a.id);
                  return (
                    <button key={a.id} onClick={() => toggle(a.id)}
                      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition ${on ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-[var(--line)] hover:bg-[var(--bg-3)]"}`}>
                      <span className={`size-4 rounded grid place-items-center border ${on ? "bg-[var(--accent)] border-[var(--accent)]" : "border-[var(--fg-3)]"}`}>
                        {on && <Check className="size-3 text-black" />}
                      </span>
                      <span className="flex-1">
                        <span className="text-sm">{a.sessionName}</span>
                        <span className="block text-[11px] text-[var(--fg-2)]">{a.phoneNumber || "not linked"} · {a.connectionStatus}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-3 mt-4">
                <button onClick={save} disabled={saving}
                  className="h-9 px-5 rounded-lg bg-[var(--accent)] text-black text-sm font-semibold grid place-items-center hover:brightness-110 transition disabled:opacity-60">
                  {saving ? <Loader2 className="size-4 animate-spin" /> : "Save access"}
                </button>
                {savedMsg && <span className="text-xs text-[var(--accent)]">{savedMsg}</span>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
