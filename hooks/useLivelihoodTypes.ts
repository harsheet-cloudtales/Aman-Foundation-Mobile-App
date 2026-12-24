import { useCallback, useEffect, useState } from "react";
import { livelihoodApi, type LivelihoodType } from "@/lib/services/livelihood";

let cache: LivelihoodType[] | null = null;
let inflight: Promise<LivelihoodType[]> | null = null;
const listeners = new Set<(types: LivelihoodType[]) => void>();

function publish(types: LivelihoodType[]) {
  cache = types;
  listeners.forEach((listener) => listener(types));
}

async function fetchTypes(force = false): Promise<LivelihoodType[]> {
  if (cache && !force) return cache;
  if (inflight && !force) return inflight;
  inflight = livelihoodApi
    .listTypes()
    .then((types) => {
      publish(types);
      return types;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Clears and reloads the shared type cache (after add/edit/deactivate). */
export async function refreshLivelihoodTypes() {
  const types = await fetchTypes(true);
  return types;
}

export function clearLivelihoodTypesCache() {
  cache = null;
}

export function useLivelihoodTypes() {
  const [types, setTypes] = useState<LivelihoodType[]>(() => cache || []);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const listener = (next: LivelihoodType[]) => setTypes(next);
    listeners.add(listener);
    let cancelled = false;
    if (!cache) {
      setLoading(true);
      fetchTypes()
        .then((next) => {
          if (!cancelled) {
            setTypes(next);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load livelihood types");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setTypes(cache);
      setLoading(false);
    }
    return () => {
      cancelled = true;
      listeners.delete(listener);
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await refreshLivelihoodTypes();
      setTypes(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load livelihood types");
    } finally {
      setLoading(false);
    }
  }, []);

  const getTypeConfig = useCallback(
    (key?: string | null) => (key ? types.find((type) => type.key === key) || null : null),
    [types],
  );

  const getTypesByCategory = useCallback(
    (category: "FARM" | "NON_FARM", options: { includeInactive?: boolean } = {}) =>
      types.filter(
        (type) => type.category === category && (options.includeInactive || type.active),
      ),
    [types],
  );

  return { types, loading, error, refresh, getTypeConfig, getTypesByCategory };
}
