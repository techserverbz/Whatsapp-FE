// API client for AIOWA. All requests carry the JWT (Authorization header).

const TOKEN_KEY = "wa_auth_token";

export function getWaApiUrl(): string {
  return process.env.NEXT_PUBLIC_WA_API_URL ?? "http://192.168.5.163:8002";
}

function readToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
}

async function waFetch(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers || {});
  const token = readToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${getWaApiUrl()}${path}`, { ...init, headers });
  if (res.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    window.location.href = "/login";
  }
  return res;
}

// ─── Types ─────────────────────────────────────────────────────

export type WASession = {
  id: string;
  type: "baileys" | "wwebjs" | "official";
  sessionName: string;
  phoneNumber: string | null;
  connectionStatus: string;
  lastConnected: string | null;
  lastError: string | null;
  createdAt: string;
};

export type WAChat = {
  id: string;
  name: string;
  isGroup: boolean;
  unreadCount: number;
  lastMessage: string | null;
  timestamp: string | null;
  phoneNumber: string;
};

export type WAChatMessage = {
  id: string;
  from: string;
  fromName: string | null;
  to: string;
  body: string | null;
  type: string;
  timestamp: string | null;
  fromMe: boolean;
  hasMedia: boolean;
  fileUrl: string | null;
  fileName: string | null;
  width?: number | null;
  height?: number | null;
};

// ─── Session ops ──────────────────────────────────────────────

export async function fetchWASessions(): Promise<WASession[]> {
  const res = await waFetch(`/sessions`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data as { sessions?: WASession[] }).sessions ?? [];
}

export async function createWASession(body: { session_name: string }): Promise<{ ok: boolean; session?: WASession; error?: string }> {
  const res = await waFetch(`/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "wwebjs", session_name: body.session_name }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: (data as { error?: string }).error ?? `HTTP ${res.status}` };
  return { ok: true, session: data as WASession };
}

export async function deleteWASession(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await waFetch(`/sessions/${id}`, { method: "DELETE" });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  return { ok: true };
}

export async function startWASession(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await waFetch(`/sessions/${id}/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  return { ok: true };
}

export async function stopWASession(id: string): Promise<{ ok: boolean; error?: string }> {
  const res = await waFetch(`/sessions/${id}/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  return { ok: true };
}

export async function fetchWAQR(id: string): Promise<{ qr: string | null; status: string }> {
  const res = await waFetch(`/sessions/${id}/qr`);
  if (!res.ok) return { qr: null, status: "disconnected" };
  return res.json();
}

// ─── Chat / messages ──────────────────────────────────────────

export async function fetchWAChats(id: string, limit = 50): Promise<WAChat[]> {
  const res = await waFetch(`/sessions/${id}/chats?limit=${limit}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data as { chats?: WAChat[] }).chats ?? [];
}

export async function fetchWAChatMessages(id: string, contactId: string, limit = 100): Promise<WAChatMessage[]> {
  const res = await waFetch(`/sessions/${id}/chats/${encodeURIComponent(contactId)}?limit=${limit}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data as { messages?: WAChatMessage[] }).messages ?? [];
}

export async function sendWAMessage(id: string, to: string, message: string): Promise<{ ok: boolean; error?: string }> {
  const res = await waFetch(`/sessions/${id}/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to, message }),
  });
  if (!res.ok) { const d = await res.json().catch(() => ({})); return { ok: false, error: (d as { error?: string }).error ?? `HTTP ${res.status}` }; }
  return { ok: true };
}

export async function sendWAMedia(
  id: string,
  to: string,
  file: File | Blob,
  opts: { fileName?: string; caption?: string; sendType?: "ptt" } = {},
): Promise<{ ok: boolean; error?: string }> {
  const fd = new FormData();
  fd.append("to", to);
  fd.append("file", file, opts.fileName ?? (file instanceof File ? file.name : "upload"));
  if (opts.caption) fd.append("caption", opts.caption);
  if (opts.sendType) fd.append("send_type", opts.sendType);
  const res = await waFetch(`/sessions/${id}/send-media`, { method: "POST", body: fd });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    return { ok: false, error: (d as { error?: string }).error ?? `HTTP ${res.status}` };
  }
  return { ok: true };
}

export async function backfillWASession(id: string): Promise<{ ok: boolean; inserted?: number; error?: string }> {
  const res = await waFetch(`/sessions/${id}/backfill`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: (data as { error?: string }).error ?? `HTTP ${res.status}` };
  return { ok: true, inserted: (data as { inserted?: number }).inserted };
}

/** Download-only media URL. img/video src can't set headers, so the token rides as a query param. */
export function getWAMediaDownloadUrl(sessionId: string, messageId: string): string {
  const base = `${getWaApiUrl()}/sessions/${sessionId}/media/${encodeURIComponent(messageId)}`;
  const token = readToken();
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

// ─── Auth API ───────────────────────────────────────────────────
type AuthResult = { token?: string; user?: Record<string, unknown>; error?: string; message?: string };
async function authPost(path: string, body: unknown): Promise<AuthResult> {
  const res = await fetch(`${getWaApiUrl()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}
export const apiLogin = (loginId: string, password: string) =>
  authPost("/auth/login", loginId.includes("@") ? { email: loginId, password } : { username: loginId, password });
export const apiSendSignupOtp = (email: string) => authPost("/auth/otp/send-signup", { email });
export const apiSignup = (b: { username: string; fullName: string; email: string; password: string; code: string }) =>
  authPost("/auth/signup", b);
export const apiForgotPassword = (email: string) => authPost("/auth/forgot-password", { email });
export const apiResetPassword = (email: string, code: string, newPassword: string) =>
  authPost("/auth/reset-password", { email, code, newPassword });

// ─── Admin API ──────────────────────────────────────────────────
export type AdminUser = { id: string; username: string; fullName: string; email: string; role: string; isDisabled: boolean };
export type AdminAccount = { id: string; sessionName: string; phoneNumber: string | null; connectionStatus: string; clientReady: boolean };

export async function adminListUsers(): Promise<AdminUser[]> {
  const res = await waFetch("/admin/users");
  if (!res.ok) return [];
  return (await res.json()).users ?? [];
}
export async function adminListAccounts(): Promise<AdminAccount[]> {
  const res = await waFetch("/admin/accounts");
  if (!res.ok) return [];
  return (await res.json()).accounts ?? [];
}
export async function adminGetUserAccess(userId: string): Promise<string[]> {
  const res = await waFetch(`/admin/users/${userId}/access`);
  if (!res.ok) return [];
  return (await res.json()).sessionIds ?? [];
}
export async function adminSetUserAccess(userId: string, sessionIds: string[]): Promise<boolean> {
  const res = await waFetch(`/admin/users/${userId}/access`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionIds }),
  });
  return res.ok;
}
export async function adminUpdateUser(userId: string, patch: { role?: string; isDisabled?: boolean }): Promise<boolean> {
  const res = await waFetch(`/admin/users/${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return res.ok;
}

/** Force a download of media. The `download` attribute is ignored cross-origin,
 *  so fetch the bytes as a blob and trigger a same-origin object-URL download. */
export async function downloadWAMedia(url: string, fileName: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}
