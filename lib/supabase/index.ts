"use client";
import { isSupabaseConfigured } from "./client";
import { createDemoBackend } from "./demo-backend";
import { createSupabaseBackend } from "./supabase-backend";
import type { Backend } from "./types";

export * from "./types";
export { isSupabaseConfigured } from "./client";

let instance: Backend | null = null;

/** Returns the active backend: Supabase when configured, otherwise local Demo Mode. */
export function backend(): Backend {
  if (!instance) instance = isSupabaseConfigured ? createSupabaseBackend() : createDemoBackend();
  return instance;
}
