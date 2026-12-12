import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  applyChanges,
  chunkChanges,
  diffData,
  missingOnServer,
  RemoteWorkspaceSync,
  SyncData,
  unwrap,
} from './remote-sync';

const keys = { items: (r: Record<string, unknown>) => String(r['id']) };

describe('remote-sync helpers', () => {
  it('finds changed, added and removed records', () => {
    const base = { items: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }, { id: 'c', v: 1 }] };
    const next = { items: [{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'd', v: 1 }] };
    expect(diffData(base, next, keys)).toEqual({ items: { upsert: [{ id: 'b', v: 2 }, { id: 'd', v: 1 }], delete: ['c'] } });
    expect(diffData(base, base, keys)).toEqual({});
    expect(applyChanges(base, diffData(base, next, keys), keys)).toEqual(next);
  });

  it('sends only unknown records on the first sync and splits big syncs', () => {
    const remote = { items: [{ id: 'a', v: 9 }] };
    const local = { items: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] };
    expect(missingOnServer(remote, local, keys)).toEqual({ items: { upsert: [{ id: 'b', v: 1 }], delete: [] } });
    const many = { items: { upsert: Array.from({ length: 5 }, (_, i) => ({ id: `x${i}` })), delete: ['y'] } };
    const chunks = chunkChanges(many, 1000, 2);
    expect(chunks).toHaveLength(3);
    expect(chunks.flatMap((c) => [...c['items'].upsert.map((u) => u['id']), ...c['items'].delete])).toEqual([
      'x0', 'x1', 'x2', 'x3', 'x4', 'y',
    ]);
    expect(unwrap({ success: true, data: { a: 1 } })).toEqual({ a: 1 });
  });
});

describe('RemoteWorkspaceSync', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  it('moves local records to the server once, then sends only edits', async () => {
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    let data: SyncData = { items: [{ id: 'local', v: 1 }] };
    const sync = new RemoteWorkspaceSync<SyncData>({
      http,
      part: 'test',
      keys,
      readUrl: () => '/api/ws',
      writeUrl: '/api/ws/changes',
      fromServer: (remote) => ({ items: (remote['items'] as unknown[]) ?? [] }),
      current: () => data,
      hydrate: (next) => (data = next),
    });

    sync.start('clinic@test');
    backend.expectOne('/api/ws').flush({ success: true, data: { items: [{ id: 'server', v: 1 }] } });
    await Promise.resolve();
    await new Promise((r) => setTimeout(r));
    expect(data['items']).toEqual([{ id: 'server', v: 1 }, { id: 'local', v: 1 }]);
    const first = backend.expectOne('/api/ws/changes');
    expect(first.request.body).toEqual({ items: { upsert: [{ id: 'local', v: 1 }], delete: [] } });
    first.flush({ success: true, data: { applied: 1, rejected: [] } });
    await new Promise((r) => setTimeout(r));

    data = { items: [{ id: 'server', v: 2 }, { id: 'local', v: 1 }] };
    const pushed = sync.push();
    await Promise.resolve();
    const second = backend.expectOne('/api/ws/changes');
    expect(second.request.body).toEqual({ items: { upsert: [{ id: 'server', v: 2 }], delete: [] } });
    second.flush({ success: true, data: { applied: 1, rejected: [] } });
    await pushed;

    // A later read: the server state wins for records not edited here.
    void sync.pull();
    backend.expectOne('/api/ws').flush({ success: true, data: { items: [{ id: 'server', v: 2 }, { id: 'mobile', v: 1 }] } });
    await new Promise((r) => setTimeout(r));
    expect(data['items']).toEqual([{ id: 'server', v: 2 }, { id: 'mobile', v: 1 }]);
    backend.verify();
  });
});
