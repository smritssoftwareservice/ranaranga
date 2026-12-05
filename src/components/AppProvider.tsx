"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SessionUser } from "@/types/domain";

interface AppContextValue {
  user: SessionUser | null;
  loadingUser: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  switchDemoRole: (role: SessionUser["role"]) => Promise<void>;
  savedIds: string[];
  toggleSave: (propertyId: string) => Promise<void>;
  compareIds: string[];
  toggleCompare: (propertyId: string) => void;
  clearCompare: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { user: SessionUser | null };
        setUser(data.user);
        if (data.user) {
          const savedRes = await fetch("/api/saved");
          if (savedRes.ok) {
            const sData = (await savedRes.json()) as { saved: Array<{ id: string }> };
            setSavedIds(sData.saved.map((p) => p.id));
          }
        } else {
          setSavedIds([]);
        }
      }
    } catch {
      // ignore network error on mount
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    try {
      const stored = localStorage.getItem("qe_compare_ids");
      if (stored) setCompareIds(JSON.parse(stored));
    } catch {
      // ignore
    }
  }, [refreshUser]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setSavedIds([]);
  }, []);

  const switchDemoRole = useCallback(
    async (role: SessionUser["role"]) => {
      const res = await fetch("/api/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        await refreshUser();
      }
    },
    [refreshUser]
  );

  const toggleSave = useCallback(
    async (propertyId: string) => {
      if (!user) {
        window.location.href = `/auth?next=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      const isSaved = savedIds.includes(propertyId);
      setSavedIds((prev) =>
        isSaved ? prev.filter((id) => id !== propertyId) : [...prev, propertyId]
      );
      await fetch(isSaved ? `/api/saved?propertyId=${propertyId}` : "/api/saved", {
        method: isSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: isSaved ? undefined : JSON.stringify({ propertyId }),
      });
    },
    [user, savedIds]
  );

  const toggleCompare = useCallback((propertyId: string) => {
    setCompareIds((prev) => {
      const next = prev.includes(propertyId)
        ? prev.filter((id) => id !== propertyId)
        : prev.length >= 4
        ? [...prev.slice(1), propertyId]
        : [...prev, propertyId];
      try {
        localStorage.setItem("qe_compare_ids", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    try {
      localStorage.removeItem("qe_compare_ids");
    } catch {
      // ignore
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        loadingUser,
        refreshUser,
        logout,
        switchDemoRole,
        savedIds,
        toggleSave,
        compareIds,
        toggleCompare,
        clearCompare,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
