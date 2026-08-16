import { SystemLog } from '../src/types';

class Logger {
  private logs: SystemLog[] = [];
  private maxLogs = 500;
  private listeners: ((log: SystemLog) => void)[] = [];

  public log(
    level: SystemLog['level'],
    category: SystemLog['category'],
    message: string,
    details?: Record<string, unknown>
  ): SystemLog {
    // Sanitize any potential sensitive keys
    const sanitizedDetails = details ? this.sanitize(details) : undefined;

    const entry: SystemLog = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      timestamp: Date.now(),
      level,
      category,
      message,
      details: sanitizedDetails,
    };

    this.logs.unshift(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs.pop();
    }

    // Output to console with timestamp
    const timeStr = new Date(entry.timestamp).toISOString();
    console.log(`[${timeStr}] [${level}] [${category}] ${message}`);

    this.listeners.forEach((fn) => {
      try {
        fn(entry);
      } catch (err) {
        // ignore
      }
    });

    return entry;
  }

  public info(category: SystemLog['category'], message: string, details?: Record<string, unknown>) {
    return this.log('INFO', category, message, details);
  }

  public warn(category: SystemLog['category'], message: string, details?: Record<string, unknown>) {
    return this.log('WARN', category, message, details);
  }

  public error(category: SystemLog['category'], message: string, details?: Record<string, unknown>) {
    return this.log('ERROR', category, message, details);
  }

  public success(category: SystemLog['category'], message: string, details?: Record<string, unknown>) {
    return this.log('SUCCESS', category, message, details);
  }

  public getLogs(limit = 100, category?: string, level?: string): SystemLog[] {
    let list = this.logs;
    if (category) {
      list = list.filter((l) => l.category === category);
    }
    if (level) {
      list = list.filter((l) => l.level === level);
    }
    return list.slice(0, limit);
  }

  public clear() {
    this.logs = [];
  }

  public onLog(listener: (log: SystemLog) => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private sanitize(obj: Record<string, unknown>): Record<string, unknown> {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (
        k.toLowerCase().includes('secret') ||
        k.toLowerCase().includes('key') ||
        k.toLowerCase().includes('token') ||
        k.toLowerCase().includes('password')
      ) {
        clean[k] = '***REDACTED***';
      } else if (typeof v === 'object' && v !== null) {
        clean[k] = this.sanitize(v as Record<string, unknown>);
      } else {
        clean[k] = v;
      }
    }
    return clean;
  }
}

export const logger = new Logger();
