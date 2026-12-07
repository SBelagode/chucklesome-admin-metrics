"use server";

import { createClient } from "@/utils/supabase/server";
import type { ProfileAdminFlag } from "@/types/profile";
import {
  normalizeGenerationMetrics,
  normalizeLatencyMetrics,
  type GenerationMetrics,
  type LatencyMetrics,
} from "@/utils/generation-metrics";

// The props MetricsDashboard takes. Plain data, so it can cross the server-action boundary.
export type MyGenerationMetricsResult = {
  metrics: GenerationMetrics | null;
  error?: string;
  latency?: LatencyMetrics | null;
  latencyError?: string;
};

// Same wording as the admin layout and middleware. Not exported: a "use server" file may only
// export async functions.
const ACCESS_DENIED_MESSAGE = "Access denied. Superadmin privileges required.";

// The signed-in user's own metrics, from public.get_my_generation_metrics() (migration 034) and
// public.get_my_generation_quality_metrics() (migration 035, latency). Both use auth.uid() from
// this user's JWT and take no arguments, so they cannot be asked about anyone else. No privileged
// key is involved. Moved from Funnybone's src/app/metrics/page.tsx; the queries, error handling
// and messages are unchanged.
export async function fetchMyGenerationMetrics(): Promise<MyGenerationMetricsResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous || user.app_metadata?.provider === "anonymous") {
    return { metrics: null, error: ACCESS_DENIED_MESSAGE };
  }

  // A server action is its own endpoint, so it repeats the admin layout's superadmin check
  // instead of relying on the page around it.
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_superadmin")
    .eq("id", user.id)
    .single<ProfileAdminFlag>();
  if (!profile?.is_superadmin) {
    return { metrics: null, error: ACCESS_DENIED_MESSAGE };
  }

  const [{ data, error }, quality] = await Promise.all([
    supabase.rpc("get_my_generation_metrics"),
    supabase.rpc("get_my_generation_quality_metrics"),
  ]);
  if (error) {
    // Log the code only; PGRST202 means migration 034 has not been applied.
    console.error("Error loading generation metrics:", error.code);
    return {
      metrics: null,
      error:
        error.code === "PGRST202"
          ? "Metrics are not set up yet. Apply database migration 034, then reload this page."
          : "We couldn’t load the metrics right now. Please try again.",
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  // Latency is optional: without 035 the original metrics are shown with a short note.
  if (quality.error) console.error("Error loading generation latency:", quality.error.code);
  const latencyError = !quality.error
    ? undefined
    : quality.error.code === "PGRST202"
      ? "Generation time is not set up yet. Apply database migration 035 to see it."
      : "We couldn’t load the generation time right now.";
  const qualityRow = Array.isArray(quality.data) ? quality.data[0] : quality.data;
  return {
    metrics: normalizeGenerationMetrics(row),
    latency: quality.error ? null : normalizeLatencyMetrics(qualityRow),
    latencyError,
  };
}
