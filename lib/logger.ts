/**
 * Strukturovaný logger pro RoundForge AI.
 *
 * - Development: barevný human-readable výstup do konzole
 * - Production:  JSON strukturovaný výstup (ready pro Loki/Datadog/CloudWatch)
 *
 * Pravidla:
 * - Nikdy nelogovat hesla, tokeny nebo PII
 * - Vždy přidat timestamp, level, service, requestId
 * - Stack trace jen na ERROR level
 */

type LogLevel = "debug" | "info" | "warn" | "error";

interface LogContext {
  requestId?: string;
  userId?:    string;
  [key: string]:  unknown;
}

interface LogEntry {
  timestamp: string;
  level:     LogLevel;
  service:   string;
  message:   string;
  env:       string;
  [key: string]: unknown;
}

// ─── Log level priorita ────────────────────────────────────────

const LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info:  1,
  warn:  2,
  error: 3,
};

const MIN_LEVEL: LogLevel =
  (process.env.LOG_LEVEL as LogLevel | undefined) ??
  (process.env.NODE_ENV === "production" ? "info" : "debug");

// ─── ANSI barvy pro dev output ────────────────────────────────

const COLORS: Record<LogLevel, string> = {
  debug: "\x1b[34m", // modrá
  info:  "\x1b[32m", // zelená
  warn:  "\x1b[33m", // žlutá
  error: "\x1b[31m", // červená
};
const RESET = "\x1b[0m";

// ─── Logger implementace ──────────────────────────────────────

class Logger {
  private readonly service = "roundforge-ai";

  private shouldLog(level: LogLevel): boolean {
    return LEVELS[level] >= LEVELS[MIN_LEVEL];
  }

  private sanitize(context: LogContext): LogContext {
    // Odstraní citlivá pole pokud omylem projdou
    const safe = { ...context };
    const SENSITIVE = ["password", "passwordHash", "token", "secret", "authorization", "cookie"];
    for (const key of SENSITIVE) {
      if (key in safe) safe[key] = "[REDACTED]";
    }
    return safe;
  }

  private log(level: LogLevel, message: string, context?: LogContext): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      service: this.service,
      env: process.env.NODE_ENV ?? "development",
      message,
      ...(context ? this.sanitize(context) : {}),
    };

    if (process.env.NODE_ENV === "production") {
      // JSON výstup pro log aggregátory
      process.stdout.write(JSON.stringify(entry) + "\n");
    } else {
      // Barevný dev výstup
      const color   = COLORS[level];
      const time    = entry.timestamp.slice(11, 23); // HH:MM:SS.mmm
      const ctx     = context
        ? " " + JSON.stringify(this.sanitize(context), null, 0)
        : "";
      const line    = `${color}[${level.toUpperCase().padEnd(5)}]${RESET} ${time} ${message}${ctx}`;

      if (level === "error") {
        process.stderr.write(line + "\n");
      } else {
        process.stdout.write(line + "\n");
      }
    }
  }

  debug(message: string, context?: LogContext): void {
    this.log("debug", message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log("info", message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log("warn", message, context);
  }

  error(message: string, context?: LogContext & { err?: unknown }): void {
    const ctx = { ...context };
    if (ctx.err instanceof Error) {
      ctx.errorMessage = ctx.err.message;
      if (process.env.NODE_ENV !== "production") {
        ctx.stack = ctx.err.stack;
      }
      delete ctx.err;
    }
    this.log("error", message, ctx);
  }
}

// Singleton
const globalForLogger = globalThis as unknown as { rfLogger?: Logger };
export const logger = globalForLogger.rfLogger ?? new Logger();
if (process.env.NODE_ENV !== "production") {
  globalForLogger.rfLogger = logger;
}
