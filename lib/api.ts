// Minimal API client for AIOWA — no auth required.
// aiowa-be runs a dev-auth middleware that bootstraps a shared org+user.

export function getWaApiUrl(): string {
  return process.env.NEXT_PUBLIC_WA_API_URL ?? "http://localhost:8003";
}

async function waFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${getWaApiUrl()}${path}`, init);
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

/** Download-only media URL (GET /sessions/:id/media/:messageId) — browser requests it directly. */
export function getWAMediaDownloadUrl(sessionId: string, messageId: string): string {
  return `${getWaApiUrl()}/sessions/${sessionId}/media/${encodeURIComponent(messageId)}`;
}
