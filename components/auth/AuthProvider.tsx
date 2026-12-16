"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { backend, type Session } from "@/lib/supabase";
import { DEFAULT_CONTENT } from "@/lib/content/defaults";
import { DEFAULT_SETTINGS, hintLevelFor, type AdminScenario, type AppSettings, type HintLevel, type Profile } from "@/lib/types";
import { useLab } from "@/lib/store/lab";

interface AuthCtx {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  settings: AppSettings;
  /** Defaults merged with admin CMS overrides (includes disabled entries). */
  content: AdminScenario[];
  hintLevel: HintLevel;
  isAdmin: boolean;
  refreshProfile: () => Promise<Profile | null>;
  refreshContent: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

function mergeContent(db: AdminScenario[]): AdminScenario[] {
  const byKey = new Map<string, AdminScenario>();
  DEFAULT_CONTENT.forEach((d) => byKey.set(d.key, { ...d, id: `default:${d.key}` }));
  db.forEach((r) => byKey.set(r.key, r));
  return [...byKey.values()].sort((a, b) => a.coc - b.coc || a.sort_order - b.sort_order);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [content, setContent] = useState<AdminScenario[]>(() => mergeContent([]));
  const sessionRef = useRef<Session | null>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      return null;
    }
    try {
      const p = await backend().getProfile(s.userId);
      setProfile(p);
      return p;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  const refreshContent = useCallback(async () => {
    if (!sessionRef.current) return;
    try {
      const [st, sc] = await Promise.all([backend().getSettings(), backend().listScenarios()]);
      setSettings(st);
      setContent(mergeContent(sc));
    } catch {
      /* keep defaults */
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const apply = async (s: Session | null) => {
      sessionRef.current = s;
      setSession(s);
      await loadProfile(s);
      if (s) await refreshContent();
      if (alive) setReady(true);
    };
    backend().getSession().then(apply);
    const off = backend().onAuthChange((s) => {
      if (s?.userId !== sessionRef.current?.userId) apply(s);
    });
    return () => {
      alive = false;
      off();
    };
  }, [loadProfile, refreshContent]);

  // ── Persistent lab-state cloud sync ──
  const hydratedFor = useRef<string | null>(null);
  useEffect(() => {
    const uid = session?.userId;
    if (!uid) {
      hydratedFor.current = null;
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unsub: (() => void) | null = null;
    (async () => {
      try {
        const remote = await backend().loadProgress(uid);
        const local = useLab.getState();
        const remoteTs = (remote?.lab_state as { updatedAt?: number } | undefined)?.updatedAt ?? 0;
        if (remote && remoteTs > local.updatedAt) local.hydrateFrom(remote.lab_state as never);
      } catch {
        /* offline: keep local */
      }
      hydratedFor.current = uid;
      unsub = useLab.subscribe(() => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          backend()
            .saveProgress(uid, useLab.getState().snapshot())
            .catch(() => {});
        }, 1500);
      });
    })();
    return () => {
      if (timer) clearTimeout(timer);
      unsub?.();
    };
  }, [session?.userId]);

  const value = useMemo<AuthCtx>(
    () => ({
      ready,
      session,
      profile,
      settings,
      content,
      hintLevel: hintLevelFor(profile?.knowledge_level),
      isAdmin: profile?.role === "admin" && profile.account_status !== "suspended",
      refreshProfile: () => loadProfile(sessionRef.current),
      refreshContent,
      signOut: async () => {
        await backend().signOut();
        sessionRef.current = null;
        setSession(null);
        setProfile(null);
      },
    }),
    [ready, session, profile, settings, content, loadProfile, refreshContent],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
}
