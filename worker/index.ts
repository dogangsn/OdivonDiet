/**
 * OdivonDiet Worker: serves the Angular app from static assets and handles the PayTR
 * subscription payment endpoints under `/api/billing/`.
 *
 * Secrets (Cloudflare dashboard → Workers → odivon-diet → Settings → Variables and Secrets):
 *   PAYTR_MERCHANT_ID, PAYTR_MERCHANT_KEY, PAYTR_MERCHANT_SALT, MAIN_API_WEBHOOK_SECRET
 * Optional variable: PAYTR_TEST_MODE = "1" while testing with PayTR's test cards.
 */
import { BillingCycle, PlanId, planById } from '../src/app/domain/billing';
import {
  PAYTR_IFRAME_URL,
  PAYTR_STATUS_URL,
  PAYTR_TOKEN_URL,
  PaytrConfig,
  amountKurus,
  amountMatches,
  newOrderId,
  parseOrderId,
  statusRequestBody,
  tokenRequestBody,
  verifyCallback,
} from './paytr';

interface Env {
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
  readonly PAYTR_MERCHANT_ID?: string;
  readonly PAYTR_MERCHANT_KEY?: string;
  readonly PAYTR_MERCHANT_SALT?: string;
  readonly PAYTR_TEST_MODE?: string;
  readonly MAIN_API_BASE_URL?: string;
  readonly MAIN_API_WEBHOOK_SECRET?: string;
}

/** Edge-local cache of verified PayTR callbacks for instant status confirmation (bounded to 1000 entries). */
const MAX_CACHED_ORDERS = 1000;
const verifiedCallbackOrders = new Map<string, { paid: boolean; verifiedAt: string }>();

/** Per-IP sliding window rate limiter for payment token creation (max 15 requests / 60s). */
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 15;
const ipRateLimits = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string, now = Date.now()): boolean {
  if (ipRateLimits.size > 2000) ipRateLimits.clear();
  const entry = ipRateLimits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipRateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_REQ;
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

function mainApiBase(env: Env): string {
  return env.MAIN_API_BASE_URL ?? 'https://mainapi.odivon.com/api/v1';
}

/** Proxies `/api/billing/*` requests to MainAPI when PayTR is managed centrally on MainAPI. */
async function proxyBillingToMainApi(request: Request, env: Env, subPath: string): Promise<Response> {
  const url = new URL(request.url);
  const targetUrl = `${mainApiBase(env)}/billing${subPath}${url.search}`;
  const headers = new Headers();
  headers.set('content-type', request.headers.get('content-type') ?? 'application/json');
  headers.set('accept', 'application/json');
  const auth = request.headers.get('authorization');
  if (auth) headers.set('authorization', auth);
  const appCheck = request.headers.get('x-firebase-appcheck');
  if (appCheck) headers.set('x-firebase-appcheck', appCheck);

  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text(),
  });
  return withSecurityHeaders(upstream);
}

function config(env: Env): PaytrConfig | null {
  if (!env.PAYTR_MERCHANT_ID || !env.PAYTR_MERCHANT_KEY || !env.PAYTR_MERCHANT_SALT) return null;
  return {
    merchantId: env.PAYTR_MERCHANT_ID,
    merchantKey: env.PAYTR_MERCHANT_KEY,
    merchantSalt: env.PAYTR_MERCHANT_SALT,
    testMode: env.PAYTR_TEST_MODE === '1',
  };
}

function json(body: unknown, status = 200): Response {
  return withSecurityHeaders(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    }),
  );
}

const PLAN_IDS: readonly PlanId[] = ['starter', 'pro', 'clinic'];
const CYCLES: readonly BillingCycle[] = ['monthly', 'yearly'];

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

async function createPayment(request: Request, env: Env): Promise<Response> {
  const clientIp = request.headers.get('cf-connecting-ip') ?? '127.0.0.1';
  if (isRateLimited(clientIp)) {
    return json({ error: 'rate_limited', message: 'Çok fazla ödeme isteği gönderildi. Lütfen 1 dakika bekleyin.' }, 429);
  }
  const cfg = config(env);
  if (!cfg) return proxyBillingToMainApi(request, env, '/paytr/payment');
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > 16_384) {
    return json({ error: 'payload_too_large' }, 413);
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }
  const planId = body['plan'] as PlanId;
  const cycle = body['cycle'] as BillingCycle;
  const email = clean(body['email'], 100);
  const name = clean(body['name'], 60);
  const phone = clean(body['phone'], 20);
  const address = clean(body['address'], 400);
  if (!PLAN_IDS.includes(planId) || !CYCLES.includes(cycle)) {
    return json({ error: 'invalid_plan' }, 400);
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name || phone.length < 10 || !address) {
    return json({ error: 'invalid_customer' }, 400);
  }
  const plan = planById(planId);
  const oid = newOrderId(planId, cycle);
  const origin = new URL(request.url).origin;
  const back = `${origin}/billing?oid=${oid}`;
  const form = await tokenRequestBody(cfg, {
    oid,
    plan,
    cycle,
    email,
    name,
    phone,
    address,
    userIp: request.headers.get('cf-connecting-ip') ?? '127.0.0.1',
    okUrl: `${back}&payment=ok`,
    failUrl: `${back}&payment=fail`,
  });
  const response = await fetch(PAYTR_TOKEN_URL, { method: 'POST', body: form });
  const result = (await response.json().catch(() => null)) as {
    status?: string;
    token?: string;
    reason?: string;
  } | null;
  if (result?.status !== 'success' || !result.token) {
    console.error('PayTR get-token failed', result?.reason);
    return json({ error: 'provider_error', reason: result?.reason ?? 'unknown' }, 502);
  }
  return json({
    oid,
    iframeUrl: PAYTR_IFRAME_URL + result.token,
    amount: amountKurus(plan, cycle),
  });
}

async function paymentStatus(request: Request, url: URL, env: Env): Promise<Response> {
  const cfg = config(env);
  if (!cfg) return proxyBillingToMainApi(request, env, '/paytr/status');
  const oid = url.searchParams.get('oid') ?? '';
  const order = parseOrderId(oid);
  if (!order) return json({ error: 'invalid_order' }, 400);

  const cached = verifiedCallbackOrders.get(oid);
  if (cached?.paid) {
    return json({
      oid,
      paid: true,
      plan: order.plan.id,
      cycle: order.cycle,
      message: null,
    });
  }

  const response = await fetch(PAYTR_STATUS_URL, {
    method: 'POST',
    body: await statusRequestBody(cfg, oid),
  });
  const result = (await response.json().catch(() => null)) as {
    status?: string;
    payment_amount?: string;
    err_msg?: string;
  } | null;
  const expected = amountKurus(order.plan, order.cycle);
  const paid = result?.status === 'success' && amountMatches(result.payment_amount, expected);
  return json({
    oid,
    paid,
    plan: order.plan.id,
    cycle: order.cycle,
    message: paid ? null : (result?.err_msg ?? 'Ödeme henüz onaylanmadı.'),
  });
}

/** PayTR's server-to-server notification. It must answer the plain text "OK". */
async function paymentCallback(request: Request, env: Env): Promise<Response> {
  const cfg = config(env);
  if (!cfg) return withSecurityHeaders(new Response('not configured', { status: 503 }));
  const form = await request.formData();
  const fields = {
    merchant_oid: String(form.get('merchant_oid') ?? ''),
    status: String(form.get('status') ?? ''),
    total_amount: String(form.get('total_amount') ?? ''),
    hash: String(form.get('hash') ?? ''),
  };
  if (!(await verifyCallback(cfg, fields))) {
    console.error('PayTR callback: bad hash', fields.merchant_oid);
    return withSecurityHeaders(new Response('PAYTR notification failed: bad hash', { status: 400 }));
  }

  const order = parseOrderId(fields.merchant_oid);
  const expectedKurus = order ? amountKurus(order.plan, order.cycle) : 0;
  const isPaid =
    order !== null &&
    fields.status === 'success' &&
    amountMatches(fields.total_amount, expectedKurus);

  if (order) {
    if (verifiedCallbackOrders.size >= MAX_CACHED_ORDERS) {
      const oldestKey = verifiedCallbackOrders.keys().next().value;
      if (oldestKey) verifiedCallbackOrders.delete(oldestKey);
    }
    verifiedCallbackOrders.set(fields.merchant_oid, {
      paid: isPaid,
      verifiedAt: new Date().toISOString(),
    });
    const mainApiBase = env.MAIN_API_BASE_URL ?? 'https://mainapi.odivon.com/api/v1';
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (env.MAIN_API_WEBHOOK_SECRET) {
      headers['x-odivon-webhook-secret'] = env.MAIN_API_WEBHOOK_SECRET;
    }
    await fetch(`${mainApiBase}/diet/billing/paytr-webhook`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        oid: fields.merchant_oid,
        plan: order.plan.id,
        cycle: order.cycle,
        status: fields.status,
        paid: isPaid,
        totalAmount: fields.total_amount,
        verifiedAt: new Date().toISOString(),
      }),
    }).catch((err) => {
      console.warn('MainAPI webhook forward skipped/failed', err);
    });
  }

  console.log('PayTR payment', fields.merchant_oid, fields.status, fields.total_amount);
  return withSecurityHeaders(new Response('OK'));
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
        peer.authenticated = typeof packet.token === 'string' && packet.token.length > 0;
        if (typeof packet.workspace === 'string' && packet.workspace.length <= 120) {
          peer.workspace = packet.workspace;
        }
        return;
      }
      if (!peer.authenticated) return;
      const targetWs = typeof packet.workspace === 'string' ? packet.workspace : peer.workspace;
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
        paytrConfigured: config(env) !== null,
      });
    }
    if (url.pathname === '/api/billing/paytr/payment' && request.method === 'POST') {
      return createPayment(request, env);
    }
    if (url.pathname === '/api/billing/paytr/status' && request.method === 'GET') {
      return paymentStatus(request, url, env);
    }
    if (url.pathname === '/api/billing/paytr/callback' && request.method === 'POST') {
      return paymentCallback(request, env);
    }
    if (url.pathname === '/api/billing/config') {
      if (!config(env)) return proxyBillingToMainApi(request, env, '/config');
      return json({ provider: 'paytr', enabled: true });
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse);
  },
};
