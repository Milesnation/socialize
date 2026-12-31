"use client";

import { useEffect, useRef } from "react";
import {
  useSocialStore,
  type InitialBootstrapData,
} from "@/components/providers/social-store";

export function BootstrapHydrator({
  data,
}: {
  data: InitialBootstrapData | null;
}) {
  const { hydrateBootstrap } = useSocialStore();
  const appliedRef = useRef(false);

  useEffect(() => {
    if (appliedRef.current) return;
    appliedRef.current = true;
    hydrateBootstrap(data);
  }, [data, hydrateBootstrap]);

  return null;
}
