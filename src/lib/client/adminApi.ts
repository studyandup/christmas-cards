import type { ApiResponse } from "@/lib/types";
import type { AdminStats, DeliveryDay, LetterWithOpenStats, SongCount } from "@/lib/letter/repository";
import type { ClickEvent, ClickRanking } from "@/lib/analytics/clickRepository";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error("网络连接失败，请检查网络后重试");
  }
  let body: ApiResponse<T> | null = null;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok || !body?.success || body.data === undefined) {
    throw new Error(body?.error ?? `请求失败 (${res.status})`);
  }
  return body.data;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export interface AdminSession {
  configured: boolean;
  loggedIn: boolean;
}

export interface AdminLetterPage {
  letters: LetterWithOpenStats[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminClickPage {
  events: ClickEvent[];
  total: number;
  page: number;
  pageSize: number;
  ranking: ClickRanking[];
  summary: { count: number; firstAt: string | null; lastAt: string | null } | null;
}

export const adminApi = {
  session(): Promise<AdminSession> {
    return call("/api/admin/login");
  },
  login(key: string): Promise<{ loggedIn: boolean }> {
    return call("/api/admin/login", json({ key }));
  },
  logout(): Promise<{ loggedIn: boolean }> {
    return call("/api/admin/logout", json({}));
  },
  overview(): Promise<AdminStats> {
    return call("/api/admin/overview");
  },
  letters(q: string, status: string, page: number): Promise<AdminLetterPage> {
    const params = new URLSearchParams({ q, status, page: String(page), pageSize: "20" });
    return call(`/api/admin/letters?${params}`);
  },
  letter(id: string): Promise<{ letter: LetterWithOpenStats }> {
    return call(`/api/admin/letters/${encodeURIComponent(id)}`);
  },
  recall(id: string): Promise<{ id: string; recalledAt: string }> {
    return call(`/api/admin/letters/${encodeURIComponent(id)}/recall`, json({}));
  },
  deleteLetter(id: string): Promise<{ deleted: boolean }> {
    return call(`/api/admin/letters/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  calendar(): Promise<{ days: DeliveryDay[] }> {
    return call("/api/admin/calendar");
  },
  songs(): Promise<{ songs: SongCount[] }> {
    return call("/api/admin/songs");
  },
  clicks(visitor: string, page: number): Promise<AdminClickPage> {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (visitor) params.set("visitor", visitor);
    return call(`/api/admin/clicks?${params}`);
  },
};
