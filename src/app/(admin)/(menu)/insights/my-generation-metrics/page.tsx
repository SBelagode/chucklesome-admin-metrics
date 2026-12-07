'use client';

import { useEffect, useState } from 'react';
import type { MyGenerationMetricsResult } from '@/app/actions/my-generation-metrics';
import {
  MetricsDashboard,
  MetricsDashboardLoading,
} from '@/components/generation-metrics/metrics-dashboard';
import { loadMyGenerationMetrics } from '@/components/generation-metrics/load-my-generation-metrics';

// Insights → Admin Generation Metrics. Like Overview, an authenticated server action supplies the
// data and this client page renders it inside the admin menu's Insights tab.
export default function MyGenerationMetricsPage() {
  const [result, setResult] = useState<MyGenerationMetricsResult | null>(null);

  useEffect(() => {
    let mounted = true;
    void loadMyGenerationMetrics().then(next => {
      if (mounted) setResult(next);
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (!result) return <MetricsDashboardLoading />;
  return <MetricsDashboard {...result} />;
}
