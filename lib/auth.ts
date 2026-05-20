import { getWaApiUrl } from "./api";

const TOKEN_KEY = "wa_auth_token";
const REMEMBER_KEY = "wa_remember_me";

export type MeUser = {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: "admin" | "user";
  isDisabled?: boolean;
};

/** Auth and the WhatsApp API share one backend. */
export function getApiUrl(): string {
  return getWaApiUrl();
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string, remember = true): void {
  if (typeof window === "undefined") return;
  if (remember) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(REMEMBER_KEY, "1");
    sessionStorage.removeItem(TOKEN_KEY);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REMEMBER_KEY);
  }
}

export function removeToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REMEMBER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

export function logout(): void {
  removeToken();
  if (typeof window !== "undefined") window.location.href = "/login";
}

export async function fetchMe(): Promise<MeUser | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(`${getApiUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.user ?? null;
  } catch {
    return null;
  }
}
