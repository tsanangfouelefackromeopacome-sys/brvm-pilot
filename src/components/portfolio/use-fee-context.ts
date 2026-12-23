"use client";

import { useCallback, useEffect, useState } from "react";
import { getFeeContextAction, type FeeContext } from "@/server/actions/fees";

/**
 * Tarifs de courtage de l'utilisateur, grilles officielles des SGI et taux déduits de ses
 * opérations : chargés une fois à l'ouverture du formulaire, puis gardés en mémoire pour la
 * session (rechargés après l'enregistrement d'un tarif).
 */
let cache: Promise<FeeContext | null> | null = null;

function load(force = false) {
  if (!cache || force) {
    cache = getFeeContextAction()
      .then((r) => (r.ok && r.data ? r.data : null))
      .catch(() => null);
    cache.then((v) => {
      if (!v) cache = null;
    });
  }
  return cache;
}

export function useFeeContext() {
  const [ctx, setCtx] = useState<FeeContext | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((v) => alive && setCtx(v));
    return () => {
      alive = false;
    };
  }, []);
  const reload = useCallback(() => {
    load(true).then(setCtx);
  }, []);
  return { ctx, reload };
}
