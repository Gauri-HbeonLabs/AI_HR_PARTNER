import { useSyncExternalStore } from "react";

export type Actor = {
  id: string;
  name: string;
  role: string;
  initials: string;
  disabled?: boolean;
};

const SEED_ACTORS: Actor[] = [
  { id: "u-priya", name: "Priya Nair", role: "Chief People Officer", initials: "PN" },
  { id: "u-aarav", name: "Aarav Mehta", role: "Lead Engineer · Manager", initials: "AM" },
  { id: "u-meera", name: "Meera Shah", role: "HR Business Partner", initials: "MS" },
  { id: "u-vikram", name: "Vikram Singh", role: "Production Lead", initials: "VS" },
  { id: "u-system", name: "AI CEO", role: "Autonomous agent", initials: "AI" },
];

const ACTORS_KEY = "oncloud:actors:v1";
const CURRENT_KEY = "oncloud:current-actor:v1";

function loadActors(): Actor[] {
  if (typeof window === "undefined") return SEED_ACTORS;
  try {
    const raw = window.localStorage.getItem(ACTORS_KEY);
    if (!raw) return SEED_ACTORS;
    const parsed = JSON.parse(raw) as Actor[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_ACTORS;
  } catch {
    return SEED_ACTORS;
  }
}

function loadCurrent(list: Actor[]): Actor {
  const enabled = list.filter((a) => !a.disabled);
  const fallback = enabled[0] ?? list[0];
  if (typeof window === "undefined") return fallback;
  try {
    const id = window.localStorage.getItem(CURRENT_KEY);
    const found = list.find((a) => a.id === id);
    if (found && !found.disabled) return found;
    return fallback;
  } catch {
    return fallback;
  }
}

let actors: Actor[] = loadActors();
let current: Actor = loadCurrent(actors);
const listeners = new Set<() => void>();

function persist() {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACTORS_KEY, JSON.stringify(actors));
      window.localStorage.setItem(CURRENT_KEY, current.id);
    } catch { /* ignore */ }
  }
}

function emit() {
  persist();
  for (const l of listeners) l();
}

function ensureCurrentValid() {
  const found = actors.find((a) => a.id === current.id);
  if (!found || found.disabled) {
    current = actors.find((a) => !a.disabled) ?? actors[0];
  } else {
    current = found;
  }
}

export const ACTORS = SEED_ACTORS; // legacy export (seed); prefer useActors()

export function getActors(): Actor[] {
  return actors;
}

export function getEnabledActors(): Actor[] {
  return actors.filter((a) => !a.disabled);
}

export function getCurrentActor(): Actor {
  return current;
}

export function setCurrentActor(id: string) {
  const next = actors.find((a) => a.id === id);
  if (!next || next.disabled || next.id === current.id) return;
  current = next;
  emit();
}

function makeId(name: string): string {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "actor";
  let id = `u-${base}`;
  let i = 2;
  while (actors.some((a) => a.id === id)) {
    id = `u-${base}-${i++}`;
  }
  return id;
}

export function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "··";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function addActor(input: { name: string; role: string; initials?: string }): Actor {
  const name = input.name.trim();
  const role = input.role.trim();
  const initials = (input.initials?.trim() || deriveInitials(name)).slice(0, 3).toUpperCase();
  const actor: Actor = { id: makeId(name), name, role, initials };
  actors = [...actors, actor];
  emit();
  return actor;
}

export function updateActor(id: string, patch: Partial<Omit<Actor, "id">>) {
  actors = actors.map((a) => {
    if (a.id !== id) return a;
    const next = { ...a, ...patch };
    if (patch.name && !patch.initials) {
      next.initials = deriveInitials(patch.name);
    }
    if (next.initials) next.initials = next.initials.slice(0, 3).toUpperCase();
    return next;
  });
  ensureCurrentValid();
  emit();
}

export function setActorDisabled(id: string, disabled: boolean) {
  actors = actors.map((a) => (a.id === id ? { ...a, disabled } : a));
  ensureCurrentValid();
  emit();
}

export function actorLabel(a: Actor = current): string {
  return `${a.name} · ${a.role}`;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useCurrentActor(): Actor {
  return useSyncExternalStore(subscribe, () => current, () => SEED_ACTORS[0]);
}

export function useActors(): Actor[] {
  return useSyncExternalStore(subscribe, () => actors, () => SEED_ACTORS);
}

let enabledCache: Actor[] = actors.filter((a) => !a.disabled);
let enabledCacheSource: Actor[] = actors;
function getEnabledSnapshot(): Actor[] {
  if (enabledCacheSource !== actors) {
    enabledCacheSource = actors;
    enabledCache = actors.filter((a) => !a.disabled);
  }
  return enabledCache;
}

export function useEnabledActors(): Actor[] {
  return useSyncExternalStore(subscribe, getEnabledSnapshot, () => SEED_ACTORS);
}
