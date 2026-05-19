"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus, Power, Trash2, Send, Download, RefreshCw, Search,
  MessageSquare, Smartphone, Loader2, CheckCircle2, Paperclip,
  Image as ImageIcon, Video, FileText, Mic, MapPin, User as UserIcon,
} from "lucide-react";
import {
  fetchWASessions, createWASession, deleteWASession, startWASession, stopWASession,
  fetchWAQR, fetchWAChats, fetchWAChatMessages, sendWAMessage, backfillWASession,
  getWAMediaDownloadUrl,
  type WASession, type WAChat, type WAChatMessage,
} from "@/lib/api";
import { cn, formatTime, initials } from "@/lib/utils";

export default function AiowaPage() {
  const [sessions, setSessions] = useState<WASession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const [chats, setChats] = useState<WAChat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WAChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [search, setSearch] = useState("");

  const [qrForSessionId, setQrForSessionId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [qrStatus, setQrStatus] = useState<string>("connecting");

  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);
  const selectedChatRef = useRef<string | null>(null);
  useEffect(() => { selectedChatRef.current = selectedChatId; }, [selectedChatId]);
  const activeSessionRef = useRef<string | null>(null);
  useEffect(() => { activeSessionRef.current = activeSessionId; }, [activeSessionId]);

  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");

  const loadSessions = useCallback(async () => {
    const list = await fetchWASessions();
    setSessions(list);
    setLoadingSessions(false);
  }, []);

  const loadChats = useCallback(async (sessionId: string) => {
    const list = await fetchWAChats(sessionId, 50);
    setChats(list);
  }, []);

  const loadMessages = useCallback(async (sessionId: string, chatId: string) => {
    const msgs = await fetchWAChatMessages(sessionId, chatId, 100);
    setMessages(msgs);
  }, []);

  useEffect(() => {
    loadSessions();
    const i = setInterval(() => { loadSessions(); }, 10000);
    return () => clearInterval(i);
  }, [loadSessions]);

  useEffect(() => {
    if (!activeSessionId) { setChats([]); setSelectedChatId(null); setMessages([]); return; }
    loadChats(activeSessionId);
  }, [activeSessionId, loadChats]);

  useEffect(() => {
    if (!activeSessionId || !selectedChatId) { setMessages([]); return; }
    setLoadingMessages(true);
    loadMessages(activeSessionId, selectedChatId).finally(() => setLoadingMessages(false));
  }, [activeSessionId, selectedChatId, loadMessages]);

  useEffect(() => {
    if (!activeSessionId) return;
    const tick = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      setIsSyncing(true);
      try {
        const sess = activeSessionRef.current;
        const chat = selectedChatRef.current;
        if (!sess) return;
        const tasks: Promise<unknown>[] = [loadChats(sess)];
        if (chat) {
          tasks.push(
            fetchWAChatMessages(sess, chat, 100).then((m) => {
              setMessages((prev) => (prev.length === m.length ? prev : m));
            }),
          );
        }
        await Promise.all(tasks);
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    };
    const i = setInterval(tick, 10000);
    return () => clearInterval(i);
  }, [activeSessionId, loadChats]);

  useEffect(() => {
    if (!qrForSessionId) return;
    let active = true;
    const poll = async () => {
      if (!active) return;
      const res = await fetchWAQR(qrForSessionId);
      if (!active) return;
      setQr(res.qr);
      setQrStatus(res.status);
      if (res.status === "connected") {
        setQrForSessionId(null);
        setActiveSessionId(qrForSessionId);
        loadSessions();
      }
    };
    poll();
    const i = setInterval(poll, 3000);
    return () => { active = false; clearInterval(i); };
  }, [qrForSessionId, loadSessions]);

  const activeSession = useMemo(() => sessions.find((s) => s.id === activeSessionId) ?? null, [sessions, activeSessionId]);
  const selectedChat = useMemo(() => chats.find((c) => c.id === selectedChatId) ?? null, [chats, selectedChatId]);
  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) =>
      c.name.toLowerCase().includes(q) || c.phoneNumber.toLowerCase().includes(q),
    );
  }, [chats, search]);

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const r = await createWASession({ session_name: newName.trim() });
    if (!r.ok || !r.session) { alert(r.error ?? "Failed"); return; }
    setNewOpen(false); setNewName("");
    await startWASession(r.session.id);
    setQrForSessionId(r.session.id);
    setActiveSessionId(r.session.id);
    loadSessions();
  }

  async function handleDeleteSession(s: WASession) {
    if (!confirm(`Delete "${s.sessionName}"?`)) return;
    await deleteWASession(s.id);
    if (activeSessionId === s.id) setActiveSessionId(null);
    loadSessions();
  }

  async function handleStart(s: WASession) {
    await startWASession(s.id);
    setQrForSessionId(s.id);
    setActiveSessionId(s.id);
  }

  async function handleStop(s: WASession) {
    await stopWASession(s.id);
    loadSessions();
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSessionId || !selectedChatId || !messageText.trim()) return;
    setSending(true);
    const r = await sendWAMessage(activeSessionId, selectedChatId, messageText.trim());
    setSending(false);
    if (!r.ok) { alert(r.error ?? "Failed"); return; }
    setMessageText("");
    if (activeSessionId && selectedChatId) loadMessages(activeSessionId, selectedChatId);
  }

  async function handleBackfill() {
    if (!activeSessionId) return;
    setIsSyncing(true);
    const r = await backfillWASession(activeSessionId);
    setIsSyncing(false);
    if (!r.ok) { alert(r.error ?? "Backfill failed"); return; }
    if (activeSessionId) loadChats(activeSessionId);
    if (activeSessionId && selectedChatId) loadMessages(activeSessionId, selectedChatId);
  }

  return (
    <div className="h-full w-full flex text-[var(--fg-0)]">
      {/* Pane 1 — Sessions */}
      <aside className="w-[260px] shrink-0 flex flex-col bg-[var(--bg-1)] border-r border-[var(--line)]">
        <header className="px-4 py-5 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <div className="size-7 rounded-md bg-[var(--accent)] grid place-items-center">
              <MessageSquare className="size-4 text-black" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-[15px] font-semibold tracking-tight leading-none">aiowa</div>
              <div className="eyebrow mt-1">WhatsApp · multi-session</div>
            </div>
          </div>
        </header>

        <div className="flex items-center justify-between px-4 py-3">
          <span className="eyebrow">{sessions.length} linked</span>
          <button
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md bg-[var(--accent)] text-black hover:brightness-110 transition"
            title="Link a new WhatsApp"
          >
            <Plus className="size-3.5" strokeWidth={2.5} /> Link
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loadingSessions && <div className="p-4 text-xs text-[var(--fg-2)]">Loading…</div>}
          {!loadingSessions && sessions.length === 0 && (
            <div className="p-4 text-xs text-[var(--fg-2)] leading-relaxed">
              No sessions yet. Click <span className="text-[var(--fg-1)]">Link</span> to pair your first device.
            </div>
          )}
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveSessionId(s.id)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 text-left border-l-2 transition group",
                activeSessionId === s.id
                  ? "bg-[var(--bg-2)] border-[var(--accent)]"
                  : "border-transparent hover:bg-[var(--bg-2)]/60",
              )}
            >
              <div
                className={cn(
                  "size-9 rounded-full grid place-items-center text-[11px] font-mono font-semibold shrink-0 ring-1",
                  s.connectionStatus === "connected"
                    ? "bg-[var(--accent-dim)]/20 text-[var(--accent)] ring-[var(--accent)]/40"
                    : "bg-[var(--bg-4)] text-[var(--fg-1)] ring-[var(--fg-3)]",
                )}
              >
                {initials(s.sessionName)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate text-[var(--fg-0)]">{s.sessionName}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={cn(
                    "size-1.5 rounded-full shrink-0",
                    s.connectionStatus === "connected" ? "bg-[var(--accent)]" :
                    s.connectionStatus === "connecting" ? "bg-[var(--amber)] animate-pulse" :
                    "bg-[var(--rose)]",
                  )} />
                  <span className="text-[10px] uppercase tracking-wider text-[var(--fg-2)] truncate">
                    {s.connectionStatus}
                  </span>
                  {s.phoneNumber && (
                    <span className="text-[10px] font-mono text-[var(--fg-2)] ml-auto truncate">
                      {s.phoneNumber}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0">
                {s.connectionStatus === "disconnected" ? (
                  <IconAction title="Start" onClick={(e) => { e.stopPropagation(); handleStart(s); }} icon={Power} />
                ) : (
                  <IconAction title="Stop" onClick={(e) => { e.stopPropagation(); handleStop(s); }} icon={Power} danger />
                )}
                <IconAction title="Delete" onClick={(e) => { e.stopPropagation(); handleDeleteSession(s); }} icon={Trash2} danger />
              </div>
            </button>
          ))}
        </div>

        <footer className="p-3 border-t border-[var(--line)] text-[10px] text-[var(--fg-2)] font-mono">
          :8003 · dev
        </footer>
      </aside>

      {/* Pane 2 — Chat list */}
      <section className="w-[340px] shrink-0 flex flex-col bg-[var(--bg-2)] border-r border-[var(--line)]">
        {!activeSession ? (
          <EmptyPane title="No session selected" body="Choose a linked device on the left to load its chats." />
        ) : qrForSessionId === activeSession.id ? null : (
          <>
            <header className="px-4 py-4 border-b border-[var(--line)]">
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <div className="eyebrow">Conversations</div>
                  <div className="mt-1 flex items-center gap-2">
                    <h2 className="text-base font-semibold tracking-tight truncate">{activeSession.sessionName}</h2>
                    {isSyncing && <span className="pulse-dot" />}
                  </div>
                </div>
                <button
                  onClick={handleBackfill}
                  className="shrink-0 text-[10px] uppercase tracking-wider px-2 py-1 rounded border border-[var(--line-strong)] hover:bg-[var(--bg-4)] transition inline-flex items-center gap-1"
                  title="Backfill recent history"
                >
                  <RefreshCw className="size-3" /> Sync
                </button>
              </div>
              <div className="mt-3 relative">
                <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--fg-2)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search chats"
                  className="w-full bg-[var(--bg-3)] border border-transparent focus:border-[var(--line-strong)] rounded-md pl-8 pr-3 py-1.5 text-sm outline-none"
                />
              </div>
            </header>

            <div className="flex-1 overflow-y-auto">
              {filteredChats.length === 0 && (
                <div className="p-6 text-center text-xs text-[var(--fg-2)] leading-relaxed">
                  {activeSession.connectionStatus === "connected"
                    ? "No chats yet. Click Sync or send a message."
                    : "Link this device to load chats."}
                </div>
              )}
              {filteredChats.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedChatId(c.id)}
                  className={cn(
                    "w-full flex items-start gap-3 px-4 py-3 text-left border-b border-[var(--line)] transition",
                    selectedChatId === c.id ? "bg-[var(--bg-3)]" : "hover:bg-[var(--bg-3)]/60",
                  )}
                >
                  <div className="size-10 rounded-full bg-[var(--bg-4)] text-[var(--fg-1)] grid place-items-center text-xs font-semibold shrink-0 ring-1 ring-[var(--fg-3)]">
                    {initials(c.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <div className="text-sm font-medium text-[var(--fg-0)] truncate flex-1">{c.name}</div>
                      <div className="text-[10px] text-[var(--fg-2)] shrink-0 font-mono">{formatTime(c.timestamp)}</div>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <div className="text-xs text-[var(--fg-2)] truncate flex-1">
                        {c.lastMessage || <span className="opacity-50">No messages</span>}
                      </div>
                      {c.unreadCount > 0 && (
                        <div className="min-w-4 h-4 px-1 rounded-full bg-[var(--accent)] text-black text-[9px] font-bold grid place-items-center shrink-0">
                          {c.unreadCount > 99 ? "99+" : c.unreadCount}
                        </div>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--fg-3)] mt-0.5 truncate">{c.phoneNumber}</div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Pane 3 — Chat view */}
      <main className="flex-1 flex flex-col bg-[var(--bg-3)] min-w-0">
        {qrForSessionId && qrForSessionId === activeSessionId ? (
          <QRPairing qr={qr} status={qrStatus} />
        ) : !selectedChat ? (
          <EmptyHero />
        ) : (
          <>
            <header className="px-5 py-3.5 bg-[var(--bg-2)] border-b border-[var(--line)] flex items-center gap-3">
              <div className="size-9 rounded-full bg-[var(--bg-4)] text-[var(--fg-1)] grid place-items-center text-xs font-semibold ring-1 ring-[var(--fg-3)]">
                {initials(selectedChat.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold truncate">{selectedChat.name}</div>
                <div className="text-[10px] font-mono text-[var(--fg-2)] mt-0.5">{selectedChat.phoneNumber}</div>
              </div>
              {isSyncing && <span className="pulse-dot" />}
            </header>

            <div className="flex-1 overflow-y-auto bg-chat-pattern px-6 py-6">
              <div className="max-w-3xl mx-auto flex flex-col gap-1.5">
                {loadingMessages && messages.length === 0 && <SkeletonBubbles />}
                {!loadingMessages && messages.length === 0 && (
                  <div className="text-center py-16 text-[var(--fg-2)] text-sm">
                    No messages yet — send one to start the conversation.
                  </div>
                )}
                {messages.map((m, i) => (
                  <MessageBubble key={m.id + i} m={m} sessionId={activeSessionId ?? ""} />
                ))}
              </div>
            </div>

            <form
              onSubmit={handleSend}
              className="px-6 py-4 bg-[var(--bg-2)] border-t border-[var(--line)] flex items-center gap-3"
            >
              <input
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Type a message…"
                className="flex-1 bg-[var(--bg-4)] border border-transparent focus:border-[var(--line-strong)] rounded-full px-5 py-2.5 text-sm outline-none"
              />
              <button
                type="submit"
                disabled={sending || !messageText.trim()}
                className="size-10 rounded-full bg-[var(--accent)] grid place-items-center text-black hover:brightness-110 transition disabled:opacity-40"
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" strokeWidth={2.5} />}
              </button>
            </form>
          </>
        )}
      </main>

      {newOpen && (
        <Dialog onClose={() => setNewOpen(false)}>
          <h3 className="text-base font-semibold tracking-tight">Link a new device</h3>
          <p className="text-xs text-[var(--fg-2)] mt-1">Give this WhatsApp a label. You&apos;ll scan a QR on the next step.</p>
          <form onSubmit={handleCreateSession} className="mt-5 space-y-4">
            <label className="block">
              <span className="eyebrow">Label</span>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Main, Support, Sumukh"
                className="mt-1.5 w-full bg-[var(--bg-4)] border border-[var(--line-strong)] focus:border-[var(--accent)] rounded-md px-3 py-2 text-sm outline-none"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="px-3 py-1.5 text-xs rounded-md border border-[var(--line-strong)] hover:bg-[var(--bg-4)] transition"
              >Cancel</button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="px-3 py-1.5 text-xs rounded-md bg-[var(--accent)] text-black font-semibold hover:brightness-110 transition disabled:opacity-40"
              >Create & pair</button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}

type IconActionProps = { title: string; onClick: (e: React.MouseEvent) => void; icon: React.ComponentType<{ className?: string }>; danger?: boolean };
function IconAction({ title, onClick, icon: Icon, danger }: IconActionProps) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={cn(
        "size-7 rounded grid place-items-center transition",
        danger ? "hover:bg-[var(--rose)]/15 text-[var(--fg-2)] hover:text-[var(--rose)]" : "hover:bg-[var(--bg-4)] text-[var(--fg-2)] hover:text-[var(--fg-0)]",
      )}
    >
      <Icon className="size-3.5" />
    </button>
  );
}

function EmptyPane({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <div className="size-12 rounded-full bg-[var(--bg-4)] grid place-items-center mb-4">
        <Smartphone className="size-5 text-[var(--fg-2)]" />
      </div>
      <div className="text-sm font-semibold">{title}</div>
      <div className="text-xs text-[var(--fg-2)] mt-1 max-w-[220px]">{body}</div>
    </div>
  );
}

function EmptyHero() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
      <div className="size-20 rounded-2xl bg-gradient-to-br from-[var(--accent)]/20 to-transparent grid place-items-center mb-6 ring-1 ring-[var(--accent)]/20">
        <MessageSquare className="size-9 text-[var(--accent)]" strokeWidth={1.5} />
      </div>
      <h1 className="text-2xl font-bold tracking-tight">Shared WhatsApp Web</h1>
      <p className="text-sm text-[var(--fg-1)] max-w-md mt-2 leading-relaxed">
        Link multiple phones, share access with your team. The backend holds each session;
        any number of teammates can read and reply in parallel.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] uppercase tracking-[0.2em] text-[var(--fg-2)]">
        <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[var(--accent)]"/> Multi-session</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[var(--accent)]"/> Persistent history</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[var(--accent)]"/> No auth</span>
      </div>
    </div>
  );
}

function QRPairing({ qr, status }: { qr: string | null; status: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
      <div className="eyebrow mb-3">Pair your phone</div>
      <h2 className="text-xl font-semibold tracking-tight mb-6">Scan this QR with WhatsApp</h2>
      {qr ? (
        <div className="relative">
          <div className="absolute -inset-3 rounded-2xl bg-gradient-to-br from-[var(--accent)]/20 to-transparent blur-lg" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR" className="relative size-64 rounded-lg bg-white p-4 ring-2 ring-[var(--accent)]/30" />
        </div>
      ) : (
        <div className="size-64 rounded-lg border-2 border-dashed border-[var(--fg-3)] grid place-items-center bg-[var(--bg-2)]">
          {status === "connected" ? <CheckCircle2 className="size-10 text-[var(--accent)]" /> : <Loader2 className="size-8 animate-spin text-[var(--fg-2)]" />}
        </div>
      )}
      <ol className="mt-8 space-y-1 text-sm text-[var(--fg-1)] max-w-sm text-left">
        <li><span className="font-mono text-[var(--fg-2)] mr-2">01</span> Open WhatsApp on your phone</li>
        <li><span className="font-mono text-[var(--fg-2)] mr-2">02</span> Settings → Linked Devices → Link a Device</li>
        <li><span className="font-mono text-[var(--fg-2)] mr-2">03</span> Point the camera at the code above</li>
      </ol>
    </div>
  );
}

function SkeletonBubbles() {
  const layout = [
    { side: "left",  w: "w-48" },
    { side: "right", w: "w-64" },
    { side: "left",  w: "w-32" },
    { side: "right", w: "w-40" },
    { side: "left",  w: "w-56" },
  ] as const;
  return (
    <>
      {layout.map((b, i) => (
        <div key={i} className={cn("flex", b.side === "right" ? "justify-end" : "justify-start")}>
          <div className={cn("h-9 rounded-lg bg-[var(--bg-4)]/60 animate-pulse", b.w)} />
        </div>
      ))}
    </>
  );
}

function MediaIcon({ type }: { type: string }) {
  const Icon = type === "image" || type === "sticker" ? ImageIcon
    : type === "video" ? Video
    : type === "audio" || type === "ptt" ? Mic
    : type === "document" ? FileText
    : type === "location" || type === "live_location" ? MapPin
    : type === "vcard" || type === "multi_vcard" ? UserIcon
    : Paperclip;
  return <Icon className="size-3.5 opacity-60 shrink-0" />;
}

function MessageBubble({ m, sessionId }: { m: WAChatMessage; sessionId: string }) {
  const outgoing = m.fromMe;
  const downloadUrl = m.hasMedia ? (m.fileUrl || getWAMediaDownloadUrl(sessionId, m.id)) : null;
  const isMedia = ["image", "video", "audio", "ptt", "document", "sticker"].includes(m.type);
  const label = m.type === "image" ? "Photo"
    : m.type === "sticker" ? "Sticker"
    : m.type === "video" ? "Video"
    : m.type === "audio" ? "Audio"
    : m.type === "ptt" ? "Voice note"
    : m.type === "document" ? (m.fileName || "Document")
    : m.type === "location" ? "Location"
    : m.type === "vcard" ? "Contact"
    : null;

  return (
    <div className={cn("flex", outgoing ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[70%] px-3 py-1.5 shadow-sm", outgoing ? "bubble-out" : "bubble-in")}>
        {isMedia && (
          <div className="flex items-center gap-2 py-0.5">
            <MediaIcon type={m.type} />
            <span className="text-[11px] opacity-80">{label}</span>
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={m.fileName || `${m.type}-${m.id}`}
                title="Download"
                className="ml-auto size-6 rounded-full grid place-items-center hover:bg-white/10 transition"
              >
                <Download className="size-3" />
              </a>
            )}
          </div>
        )}
        {m.body && (
          <p className={cn("text-[13.5px] leading-snug whitespace-pre-wrap break-words", isMedia && "mt-0.5")}>
            {m.body}
          </p>
        )}
        {!m.body && !isMedia && <p className="text-xs opacity-60">[{m.type}]</p>}
        <div className="text-[10px] opacity-60 mt-0.5 font-mono text-right">
          {m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
        </div>
      </div>
    </div>
  );
}

function Dialog({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm grid place-items-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-[var(--bg-2)] border border-[var(--line-strong)] rounded-xl p-6 w-[400px] max-w-full shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
