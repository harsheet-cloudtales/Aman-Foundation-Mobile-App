import { useEffect, useState } from "react";
import { api } from "./api";
import { errorMessage } from "./format";

const cache = new Map<string, any>();

export function clearSurveyTemplateCache(key?: string | null) {
  if (key) cache.delete(key);
  else cache.clear();
}

/**
 * Loads an admin-editable survey template from /api/survey-templates/:key and
 * caches it for the session, mirroring the web app's useSurveyTemplate hook.
 */
export function useSurveyTemplate(key?: "ENGAGEMENT" | "POST_FELLOWSHIP" | string | null): {
  template: any | null;
  loading: boolean;
  error: string | null;
} {
  const [template, setTemplate] = useState<any>(() =>
    key ? cache.get(key) || null : null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return;
    if (cache.has(key)) {
      setTemplate(cache.get(key));
      setError(null);
      return;
    }

    let cancelled = false;
    api
      .get<{ success: boolean; data?: any; error?: string }>(`/api/survey-templates/${key}`)
      .then((json) => {
        if (cancelled) return;
        if (json.success && json.data) {
          cache.set(key, json.data);
          setTemplate(json.data);
          setError(null);
        } else {
          setError(json.error || "Failed to load survey template");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Failed to load survey template"));
      });

    return () => {
      cancelled = true;
    };
  }, [key]);

  return { template, loading: !template && !error, error };
}

export default useSurveyTemplate;
