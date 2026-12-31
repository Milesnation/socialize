import React from "react";
import { connection } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import {
  loadBootstrapData,
  loadCachedPublicBootstrap,
} from "@/lib/queries/bootstrap";
import { BootstrapHydrator } from "@/components/providers/bootstrap-hydrator";

/**
 * Streams fresh SSR bootstrap data inside <Suspense> without blocking the
 * static App Shell. Signed-in visitors receive their personalized state
 * directly (no public -> cached -> fresh flicker); anonymous visitors receive
 * the cached public bootstrap immediately.
 */
export async function ServerBootstrapStream() {
  await connection();
  const payload = await (async () => {
    try {
      const viewer = await getSessionUser();
      return viewer
        ? await loadBootstrapData(viewer.id)
        : await loadCachedPublicBootstrap();
    } catch {
      return null;
    }
  })();

  return <BootstrapHydrator data={payload} />;
}
