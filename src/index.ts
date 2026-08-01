import { Tracelytics, TracelyticsConfig, CaptureOptions } from './client';

export { Tracelytics, TracelyticsConfig, CaptureOptions };

export function init(config: TracelyticsConfig): Tracelytics {
  return Tracelytics.init(config);
}

export function captureException(error: any, options?: CaptureOptions): Promise<string | null> {
  return Tracelytics.getInstance().captureException(error, options);
}
