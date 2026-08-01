import axios from 'axios';

export interface TracelyticsConfig {
  dsn: string;
  endpoint?: string;
  environment?: string;
  release?: string;
  enabled?: boolean;
}

export interface CaptureOptions {
  user?: { id?: string; email?: string; name?: string };
  request?: { url?: string; method?: string; ip?: string };
  tags?: Record<string, string>;
  extra?: Record<string, any>;
}

export class Tracelytics {
  private static instance: Tracelytics;
  private config: Required<TracelyticsConfig>;

  private constructor(config: TracelyticsConfig) {
    this.config = {
      dsn: config.dsn,
      endpoint: config.endpoint || 'http://localhost:8080/api/v1/store',
      environment: config.environment || process.env.NODE_ENV || 'production',
      release: config.release || '1.0.0',
      enabled: config.enabled ?? true,
    };
  }

  public static init(config: TracelyticsConfig): Tracelytics {
    if (!Tracelytics.instance) {
      Tracelytics.instance = new Tracelytics(config);
      Tracelytics.instance.setupGlobalHandlers();
    }
    return Tracelytics.instance;
  }

  public static getInstance(): Tracelytics {
    if (!Tracelytics.instance) {
      throw new Error('Tracelytics SDK has not been initialized. Call Tracelytics.init({ dsn: "..." }) first.');
    }
    return Tracelytics.instance;
  }

  private setupGlobalHandlers(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('error', (event) => {
        this.captureException(event.error || new Error(event.message));
      });

      window.addEventListener('unhandledrejection', (event) => {
        const error = event.reason instanceof Error ? event.reason : new Error(String(event.reason));
        this.captureException(error);
      });
    }
  }

  public async captureException(error: Error | any, options: CaptureOptions = {}): Promise<string | null> {
    if (!this.config.enabled || !this.config.dsn) return null;

    try {
      const errObj = error instanceof Error ? error : new Error(String(error));
      const stack = errObj.stack || '';

      const frames = stack.split('\n').slice(1).map((line) => {
        const match = line.match(/at\s+(?:(.+?)\s+\()?(.+?):(\d+):(\d+)\)?/);
        return {
          function: match?.[1] || '{anonymous}',
          file: match?.[2] ? match[2].split('/').pop() : 'unknown',
          abs_path: match?.[2] || '',
          line: match?.[3] ? parseInt(match[3], 10) : 0,
        };
      });

      const payload = {
        title: `${errObj.name || 'Error'}: ${errObj.message}`,
        culprit: frames.length > 0 ? `${frames[0].file}:${frames[0].line}` : 'index.js:1',
        severity: 'critical',
        type: 'error',
        environment: this.config.environment,
        release: this.config.release,
        timestamp: new Date().toISOString(),
        stacktrace: { frames },
        user_context: options.user || {},
        request_context: options.request || {},
        tags: { platform: 'nextjs', ...(options.tags || {}) },
      };

      const response = await axios.post(this.config.endpoint, payload, {
        headers: {
          'Authorization': `Bearer ${this.config.dsn}`,
          'Content-Type': 'application/json',
          'X-Tracelytics-SDK': 'tracelytics-next/1.0.0',
        },
        timeout: 3000,
      });

      return response.data?.data?.event_id || null;
    } catch (e) {
      console.warn('[Tracelytics SDK Exception Report Failed]', e);
      return null;
    }
  }
}
