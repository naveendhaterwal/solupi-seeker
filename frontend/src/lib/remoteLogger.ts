import { Platform } from 'react-native';
import { getApiUrl, loadApiUrl } from '@/lib/apiUrl';

export type LogLevel = 'info' | 'warn' | 'error' | 'action';

export type RemoteLogPayload = {
  level: LogLevel;
  category: string;
  message: string;
  data?: any;
  timestamp: string;
  platform: string;
};

/**
 * The real console, captured once per JS runtime. The logger prints through these so its own
 * output never re-enters the hooks below (that loop froze the app), and a fast refresh that
 * creates a new logger never wraps console twice.
 */
const g = globalThis as { __solupiConsole?: { error: typeof console.error; warn: typeof console.warn; log: typeof console.log } };
g.__solupiConsole ??= { error: console.error, warn: console.warn, log: console.log };
const raw = g.__solupiConsole;

class RemoteLogger {
  private queue: RemoteLogPayload[] = [];
  private isFlushing = false;
  private installed = false;

  constructor() {
    // Flush periodically
    setInterval(() => {
      this.flush();
    }, 2000);
  }

  public log(level: LogLevel, category: string, message: string, data?: any) {
    const payload: RemoteLogPayload = {
      level,
      category,
      message,
      data: data ? this.sanitize(data) : undefined,
      timestamp: new Date().toISOString(),
      platform: `${Platform.OS} (${Platform.Version})`,
    };

    // Print locally in dev (skip re-printing intercepted console calls)
    if (__DEV__ && category !== 'ConsoleWarn' && category !== 'ConsoleError') {
      const tag = `[${level.toUpperCase()}][${category}]`;
      if (level === 'error') raw.error(tag, message, data ?? '');
      else if (level === 'warn') raw.warn(tag, message, data ?? '');
      else raw.log(tag, message, data ?? '');
    }

    this.queue.push(payload);
    // Flush immediately for errors and user actions
    if (level === 'error' || level === 'action') {
      this.flush();
    }
  }

  public info(category: string, message: string, data?: any) {
    this.log('info', category, message, data);
  }

  public action(category: string, actionName: string, data?: any) {
    this.log('action', category, actionName, data);
  }

  public warn(category: string, message: string, data?: any) {
    this.log('warn', category, message, data);
  }

  public error(category: string, error: unknown, context?: any) {
    let msg = 'Unknown error';
    let stack: string | undefined;

    if (error instanceof Error) {
      msg = error.message;
      stack = error.stack;
    } else if (typeof error === 'string') {
      msg = error;
    } else if (error && typeof error === 'object') {
      try {
        msg = JSON.stringify(error);
      } catch {
        msg = String(error);
      }
    }

    this.log('error', category, msg, {
      stack,
      context,
    });
  }

  public async flush() {
    if (this.queue.length === 0 || this.isFlushing) return;
    this.isFlushing = true;

    const batch = [...this.queue];
    this.queue = [];

    try {
      await loadApiUrl(); // the first batch can fire before the root layout has read the saved server
      const url = `${getApiUrl()}/api/logs`;
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
    } catch {
      // Re-queue on failure (keep max 100)
      this.queue = [...batch.slice(-50), ...this.queue].slice(-100);
    } finally {
      this.isFlushing = false;
    }
  }

  private sanitize(val: any): any {
    try {
      if (typeof val === 'function') return '[Function]';
      if (val instanceof Error) {
        return { message: val.message, stack: val.stack, name: val.name };
      }
      return JSON.parse(JSON.stringify(val));
    } catch {
      return String(val);
    }
  }

  public installGlobalLogger() {
    if (this.installed || (globalThis as { __solupiHooked?: boolean }).__solupiHooked) return;
    this.installed = true;
    (globalThis as { __solupiHooked?: boolean }).__solupiHooked = true;

    // Hook console.error with re-entrancy protection
    let inError = false;
    console.error = (...args: any[]) => {
      if (inError) {
        raw.error(...args);
        return;
      }
      inError = true;
      try {
        raw.error(...args);
        const msg = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
        this.log('error', 'ConsoleError', msg);
      } catch {
        // ignore
      } finally {
        inError = false;
      }
    };

    // Hook console.warn with re-entrancy protection
    let inWarn = false;
    console.warn = (...args: any[]) => {
      if (inWarn) {
        raw.warn(...args);
        return;
      }
      inWarn = true;
      try {
        raw.warn(...args);
        const msg = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
        this.log('warn', 'ConsoleWarn', msg);
      } catch {
        // ignore
      } finally {
        inWarn = false;
      }
    };

    // React Native global unhandled error handler
    const globalAny = global as any;
    if (globalAny.ErrorUtils && typeof globalAny.ErrorUtils.setGlobalHandler === 'function') {
      const defaultHandler = globalAny.ErrorUtils.getGlobalHandler?.() || globalAny.ErrorUtils._globalHandler;
      globalAny.ErrorUtils.setGlobalHandler((error: Error, isFatal?: boolean) => {
        this.error('GlobalUnhandled', error, { isFatal });
        if (defaultHandler) {
          defaultHandler(error, isFatal);
        }
      });
    }

    this.action('AppLifecycle', 'Remote logger attached to SolUPI client', { apiUrl: getApiUrl() });
  }
}

export const logger = new RemoteLogger();
