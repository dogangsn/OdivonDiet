import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { loadWorkspacePart, saveWorkspacePart } from './workspace';

/**
 * Keeps a workspace part (diet records, portal records) in step with MainAPI.
 *
 * The store keeps working on its signals as before. This class remembers the last state the
 * server confirmed (`base`, also kept in local storage so edits made offline survive a reload),
 * sends only the records that changed since then (`upsert` / `delete` by key) and, on every
 * read, lays the not-yet-sent local changes over the server's state. Web and mobile therefore
 * read and write the same MainAPI collections.
 */

type Rec = Record<string, unknown>;
/** Collection name → list of records. */
export type SyncData = Record<string, readonly unknown[] | undefined>;
/** Collection name → record key (usually `id`). */
export type SyncKeys = Record<string, (record: Rec) => string>;

export interface CollectionChanges {
  upsert: Rec[];
  delete: string[];
}
export type SyncChanges = Record<string, CollectionChanges>;

const keyOf = (keys: SyncKeys, name: string, record: unknown) => keys[name](record as Rec);

/** Records added, changed or removed between two states, per collection in `keys`. */
export function diffData(base: SyncData, next: SyncData, keys: SyncKeys): SyncChanges {
  const changes: SyncChanges = {};
  for (const name of Object.keys(keys)) {
    const before = new Map<string, string>();
    for (const record of base[name] ?? []) before.set(keyOf(keys, name, record), JSON.stringify(record));
    const upsert: Rec[] = [];
    const seen = new Set<string>();
    for (const record of next[name] ?? []) {
      const key = keyOf(keys, name, record);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (before.get(key) !== JSON.stringify(record)) upsert.push(record as Rec);
    }
    const removed = [...before.keys()].filter((key) => key && !seen.has(key));
    if (upsert.length || removed.length) changes[name] = { upsert, delete: removed };
  }
  return changes;
}

/** First sync of a browser that already has records: send the ones the server does not know. */
export function missingOnServer(remote: SyncData, local: SyncData, keys: SyncKeys): SyncChanges {
  const changes: SyncChanges = {};
  for (const name of Object.keys(keys)) {
    const known = new Set((remote[name] ?? []).map((record) => keyOf(keys, name, record)));
    const upsert = (local[name] ?? []).filter((record) => !known.has(keyOf(keys, name, record))) as Rec[];
    if (upsert.length) changes[name] = { upsert, delete: [] };
  }
  return changes;
}

/** `data` with `changes` applied (records replaced by key, removed ones dropped). */
export function applyChanges<T extends SyncData>(data: T, changes: SyncChanges, keys: SyncKeys): T {
  const out: SyncData = { ...data };
  for (const [name, change] of Object.entries(changes)) {
    if (!keys[name]) continue;
    const removed = new Set(change.delete);
    const replaced = new Map(change.upsert.map((record) => [keyOf(keys, name, record), record]));
    const list = (data[name] ?? [])
      .filter((record) => !removed.has(keyOf(keys, name, record)))
      .map((record) => {
        const key = keyOf(keys, name, record);
        const next = replaced.get(key);
        replaced.delete(key);
        return next ?? record;
      });
    out[name] = [...list, ...replaced.values()];
  }
  return out as T;
}

export function isEmptyChanges(changes: SyncChanges): boolean {
  return Object.values(changes).every((c) => !c.upsert.length && !c.delete.length);
}

/** Splits a change set into requests of at most ~`maxChars` JSON and `maxRecords` records. */
export function chunkChanges(changes: SyncChanges, maxChars = 80_000, maxRecords = 400): SyncChanges[] {
  const chunks: SyncChanges[] = [];
  let current: SyncChanges = {};
  let size = 0;
  let count = 0;
  const flush = () => {
    if (count) chunks.push(current);
    current = {};
    size = 0;
    count = 0;
  };
  const add = (name: string, kind: 'upsert' | 'delete', item: Rec | string) => {
    const itemSize = JSON.stringify(item).length + 1;
    if (count && (size + itemSize > maxChars || count >= maxRecords)) flush();
    const entry = (current[name] ??= { upsert: [], delete: [] });
    if (kind === 'upsert') entry.upsert.push(item as Rec);
    else entry.delete.push(item as string);
    size += itemSize;
    count++;
  };
  for (const [name, change] of Object.entries(changes)) {
    for (const record of change.upsert) add(name, 'upsert', record);
    for (const id of change.delete) add(name, 'delete', id);
  }
  flush();
  return chunks;
}

/** MainAPI wraps responses as `{ success, data }`. */
export function unwrap<T>(response: unknown): T {
  if (response && typeof response === 'object' && 'data' in response && 'success' in response) {
    return (response as { data: T }).data;
  }
  return response as T;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';

export interface RemoteSyncOptions<T extends SyncData> {
  readonly http: HttpClient;
  /** Local storage part name, e.g. `diet`. The confirmed base is kept as `<part>:base`. */
  readonly part: string;
  readonly keys: SyncKeys;
  readonly readUrl: () => string;
  readonly writeUrl: string;
  /** Server response → store data (fills defaults, merges built-in records). */
  readonly fromServer: (remote: Rec) => T;
  /** What the server should see of the store data (e.g. without built-in records). */
  readonly toServer?: (data: T) => SyncData;
  readonly current: () => T;
  /** Replaces the store's data without triggering another push. */
  readonly hydrate: (data: T) => void;
  readonly onStatus?: (status: SyncStatus) => void;
  /** Read responses that only carry part of the data (e.g. portal messages since a time). */
  readonly isPartial?: (remote: Rec) => boolean;
  readonly mergePartial?: (base: T, remote: Rec) => T;
}

export class RemoteWorkspaceSync<T extends SyncData> {
  private workspace: string | null = null;
  private base: SyncData | null = null;
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private pushing = false;
  private pushAgain = false;
  private pulling: Promise<void> | null = null;
  private failures = 0;
  /** Bumped when the workspace changes, so late responses for an old one are dropped. */
  private generation = 0;

  constructor(private readonly options: RemoteSyncOptions<T>) {}

  get active(): boolean {
    return this.workspace !== null;
  }

  /** Starts syncing a workspace (null stops: demo, member or signed-out sessions). */
  start(workspace: string | null): void {
    this.generation++;
    this.workspace = workspace;
    this.base = workspace ? loadWorkspacePart<SyncData>(workspace, `${this.options.part}:base`) : null;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = null;
    this.pushing = false;
    this.pushAgain = false;
    this.pulling = null;
    if (workspace) void this.pull();
  }

  /** The store's data changed locally: send it shortly (edits in a burst go together). */
  schedulePush(delayMs = 800): void {
    if (!this.workspace || !this.base) return;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      void this.push();
    }, delayMs);
  }

  /** Reads the server state and lays unsent local changes over it. */
  pull(): Promise<void> {
    if (!this.workspace) return Promise.resolve();
    if (this.pulling) return this.pulling;
    const generation = this.generation;
    const workspace = this.workspace;
    this.options.onStatus?.('syncing');
    this.pulling = (async () => {
      try {
        const response = await firstValueFrom(this.options.http.get<unknown>(this.options.readUrl()));
        if (generation !== this.generation) return;
        const remote = (unwrap<Rec>(response) ?? {}) as Rec;
        const local = this.serverView(this.options.current());
        let incoming: T;
        if (this.options.isPartial?.(remote) && this.base && this.options.mergePartial) {
          incoming = this.options.mergePartial(this.base as T, remote);
        } else {
          incoming = this.options.fromServer(remote);
        }
        const serverData = this.serverView(incoming);
        // First sync in this browser: keep server records, add the local ones it does not know.
        const pending = this.base
          ? diffData(this.base, local, this.options.keys)
          : missingOnServer(serverData, local, this.options.keys);
        this.setBase(workspace, serverData);
        const merged = isEmptyChanges(pending) ? incoming : applyChanges(incoming, pending, this.options.keys);
        this.options.hydrate(merged);
        this.failures = 0;
        if (isEmptyChanges(pending)) this.options.onStatus?.('synced');
        else await this.push();
      } catch {
        if (generation === this.generation) this.options.onStatus?.('offline');
      } finally {
        if (generation === this.generation) this.pulling = null;
      }
    })();
    return this.pulling;
  }

  /** Sends the records that changed since the last confirmed state. */
  async push(): Promise<void> {
    if (!this.workspace || !this.base) return;
    if (this.pushing) {
      this.pushAgain = true;
      return;
    }
    const generation = this.generation;
    const workspace = this.workspace;
    const changes = diffData(this.base, this.serverView(this.options.current()), this.options.keys);
    if (isEmptyChanges(changes)) {
      this.options.onStatus?.('synced');
      return;
    }
    this.pushing = true;
    this.options.onStatus?.('syncing');
    try {
      for (const chunk of chunkChanges(changes)) {
        await firstValueFrom(this.options.http.post(this.options.writeUrl, chunk));
        if (generation !== this.generation) return;
        // Records the server refused are not retried: the next read brings back its state.
        this.setBase(workspace, applyChanges(this.base!, chunk, this.options.keys));
      }
      this.failures = 0;
      this.options.onStatus?.('synced');
    } catch {
      if (generation !== this.generation) return;
      this.failures++;
      this.options.onStatus?.('offline');
      // Try again later; the changes stay local (and in local storage) meanwhile.
      this.schedulePush(Math.min(5 * 60_000, 5_000 * 2 ** Math.min(this.failures, 6)));
    } finally {
      if (generation === this.generation) {
        this.pushing = false;
        if (this.pushAgain) {
          this.pushAgain = false;
          this.schedulePush(0);
        }
      }
    }
  }

  private serverView(data: T): SyncData {
    return this.options.toServer ? this.options.toServer(data) : data;
  }

  private setBase(workspace: string, data: SyncData): void {
    this.base = data;
    saveWorkspacePart(workspace, `${this.options.part}:base`, data);
  }
}

/** Calls `run` when the tab becomes visible again and every `intervalMs` while it is visible. */
export function onFocusAndInterval(run: () => void, intervalMs: number): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  let last = Date.now();
  const tick = (force = false) => {
    if (document.visibilityState !== 'visible') return;
    if (!force && Date.now() - last < 15_000) return;
    last = Date.now();
    run();
  };
  const onVisible = () => tick();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);
  const timer = setInterval(() => tick(true), intervalMs);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onVisible);
    clearInterval(timer);
  };
}
