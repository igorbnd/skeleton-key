// Minimal local stand-ins for the Cloudflare Workers runtime types, so the kit needs no SDK dependency.

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface ScheduledEvent {
  readonly cron: string;
  readonly scheduledTime: number;
}
