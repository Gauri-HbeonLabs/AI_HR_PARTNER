import { useSyncExternalStore } from "react";
import type { UIMessage } from "ai";

export type ChatThread = {
  id: string;
  title: string;
  actorId: string;
  updatedAt: number;
  messages: UIMessage[];
};

const KEY = "oncloud:chat-threads:v1";

function load(): ChatThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatThread[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let threads: ChatThread[] = load();
const listeners = new Set<() => void>();

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(threads));
  } catch { /* ignore */ }
}

function emit() {
  persist();
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

function makeId() {
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function listThreads(): ChatThread[] {
  return threads;
}

export function getThread(id: string): ChatThread | undefined {
  return threads.find((t) => t.id === id);
}

export function createThread(actorId: string): ChatThread {
  const t: ChatThread = {
    id: makeId(),
    title: "New chat",
    actorId,
    updatedAt: Date.now(),
    messages: [],
  };
  threads = [t, ...threads];
  emit();
  return t;
}

export function deleteThread(id: string) {
  threads = threads.filter((t) => t.id !== id);
  emit();
}

export function renameThread(id: string, title: string) {
  threads = threads.map((t) => (t.id === id ? { ...t, title } : t));
  emit();
}

export function saveThreadMessages(id: string, messages: UIMessage[]) {
  let changed = false;
  threads = threads.map((t) => {
    if (t.id !== id) return t;
    changed = true;
    let title = t.title;
    if ((title === "New chat" || !title) && messages.length > 0) {
      const firstUser = messages.find((m) => m.role === "user");
      if (firstUser) {
        const text = firstUser.parts
          .map((p) => (p.type === "text" ? p.text : ""))
          .join(" ")
          .trim();
        if (text) title = text.slice(0, 60);
      }
    }
    return { ...t, title, messages, updatedAt: Date.now() };
  });
  if (changed) emit();
}

export function useThreads(): ChatThread[] {
  return useSyncExternalStore(subscribe, () => threads, () => []);
}
