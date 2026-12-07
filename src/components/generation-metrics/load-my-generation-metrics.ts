import {
  fetchMyGenerationMetrics,
  type MyGenerationMetricsResult,
} from '@/app/actions/my-generation-metrics';

export const LOAD_FAILED_MESSAGE = 'We couldn’t load the metrics right now. Please try again.';

// Calls the server action and turns a failed request (e.g. network error) into the dashboard's
// usual error message instead of leaving the page loading forever.
export async function loadMyGenerationMetrics(
  load: () => Promise<MyGenerationMetricsResult> = fetchMyGenerationMetrics,
): Promise<MyGenerationMetricsResult> {
  try {
    return await load();
  } catch (error) {
    console.error('Error loading generation metrics:', error);
    return { metrics: null, error: LOAD_FAILED_MESSAGE };
  }
}
