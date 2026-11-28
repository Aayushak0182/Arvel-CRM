"use client";

import { createBrowserClient } from "@supabase/ssr";
import { isSupabaseConfigured } from "@/lib/supabase/env";

function createUnconfiguredClient() {
  const emptyResult = { data: null, error: null, count: 0 };
  const listResult = { data: [], error: null, count: 0 };
  const mutationError = {
    data: null,
    error: { message: "Configure Supabase credentials in .env.local first." },
  };

  const makeQuery = (isMutation = false): unknown => {
    const target = Promise.resolve(isMutation ? mutationError : listResult);
    return new Proxy(target, {
      get(t, prop) {
        if (prop === "then" || prop === "catch" || prop === "finally") {
          return (t[prop as keyof typeof t] as (...args: unknown[]) => unknown).bind(t);
        }
        if (prop === "single" || prop === "maybeSingle") {
          return () => Promise.resolve(isMutation ? mutationError : emptyResult);
        }
        return () => makeQuery(isMutation);
      },
    });
  };

  const noopChannel = {
    on: () => noopChannel,
    subscribe: () => noopChannel,
  };

  return {
    from: () => ({
      select: () => makeQuery(false),
      insert: () => makeQuery(true),
      update: () => makeQuery(true),
      upsert: () => makeQuery(true),
      delete: () => makeQuery(true),
    }),
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      signOut: async () => ({ error: null }),
    },
    storage: {
      from: () => ({
        upload: async () => ({
          data: null,
          error: { message: "Configure Supabase credentials in .env.local first." },
        }),
        getPublicUrl: () => ({ data: { publicUrl: "" } }),
      }),
    },
    channel: () => noopChannel,
    removeChannel: () => {},
  } as unknown as ReturnType<typeof createBrowserClient>;
}

export function createClient() {
  if (!isSupabaseConfigured()) {
    return createUnconfiguredClient();
  }

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
