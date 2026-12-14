/**
 * OdivonDiet Worker: serves the Angular app from static assets, plus the realtime socket and
 * health check under `/api/`. Package payments (PayTR) run on MainAPI's central Odivon billing
 * (`/payments/*`, `/diet/saas-billing/*`); no payment secrets are needed here.
 */
interface Env {
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
}

const SECURITY_HEADERS: Record<string, string> = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), microphone=(), geolocation=()',
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'content-security-policy':
    "default-src 'self'; script-src 'self' https://apis.google.com https://www.gstatic.com https://www.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' wss: ws: https://mainapi.odivon.com https://*.googleapis.com https://*.firebaseio.com; frame-src 'self' https://www.paytr.com https://*.firebaseapp.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://www.paytr.com; object-src 'none'",
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function json(body: unknown, status = 200): Response {
  return withSecurityHeaders(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    }),
  );
}

/** Edge-local connected WebSocket peers grouped by workspace for real-time message relay. */
interface PeerSocket {
  ws: WebSocket;
  workspace: string;
  authenticated: boolean;
}
const activeSockets = new Set<PeerSocket>();

function isTrustedSocketOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const reqOrigin = new URL(request.url).origin;
  return (
    origin === reqOrigin ||
    origin === 'https://diet.odivon.com' ||
    origin.startsWith('http://localhost:')
  );
}

function isValidSocketToken(token: unknown, workspace: string): boolean {
  if (typeof token !== 'string' || !token) return false;
  if (token === 'demo-session') {
    return workspace === 'sample';
  }
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized)) as { exp?: number; sub?: string };
    if (typeof payload.sub !== 'string' || !payload.sub) return false;
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

function handleRealtimeSocket(request: Request): Response {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return json({ error: 'upgrade_required' }, 426);
  }
  // Cross-Site WebSocket Hijacking (CSWSH) protection
  if (!isTrustedSocketOrigin(request)) {
    return json({ error: 'forbidden_origin' }, 403);
  }
  const WebSocketPairCtor = (
    globalThis as unknown as { WebSocketPair?: new () => { 0: WebSocket; 1: WebSocket } }
  ).WebSocketPair;
  if (!WebSocketPairCtor) {
    return json({ error: 'websocket_unsupported' }, 501);
  }
  const pair = new WebSocketPairCtor();
  const client = pair[0];
  const server = pair[1] as WebSocket & { accept?: () => void };
  server.accept?.();

  const peer: PeerSocket = { ws: server, workspace: 'sample', authenticated: false };
  activeSockets.add(peer);

  server.addEventListener('message', (event: MessageEvent) => {
    if (typeof event.data !== 'string' || event.data.length > 32_768) return;
    try {
      const packet = JSON.parse(event.data) as {
        type?: string;
        workspace?: string;
        token?: string;
        at?: number;
      };
      if (!packet || typeof packet.type !== 'string') return;
      if (packet.type === 'ping') {
        server.send(JSON.stringify({ type: 'pong', at: packet.at ?? Date.now() }));
        return;
      }
      if (packet.type === 'auth') {
        const ws =
          typeof packet.workspace === 'string' && packet.workspace.length <= 120
            ? packet.workspace
            : 'sample';
        if (isValidSocketToken(packet.token, ws)) {
          peer.authenticated = true;
          peer.workspace = ws;
        } else {
          peer.authenticated = false;
        }
        return;
      }
      if (!peer.authenticated) return;
      const targetWs = peer.workspace;
      for (const other of activeSockets) {
        if (other !== peer && other.authenticated && other.workspace === targetWs) {
          try {
            other.ws.send(event.data);
          } catch {
            activeSockets.delete(other);
          }
        }
      }
    } catch {
      // Ignore malformed JSON frames
    }
  });

  const cleanup = () => activeSockets.delete(peer);
  server.addEventListener('close', cleanup);
  server.addEventListener('error', cleanup);

  return new Response(null, {
    status: 101,
    ...( { webSocket: client } as unknown as ResponseInit ),
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/realtime/ws') {
      return handleRealtimeSocket(request);
    }
    if (url.pathname === '/api/health') {
      return json({
        status: 'ok',
        service: 'odivon-diet-worker',
      });
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse);
  },
};
