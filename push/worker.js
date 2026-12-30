// Holds one alarm per phone. No workout data: only the push address and when to alert it.
//   GET  /key     public key the app subscribes with
//   POST /rest    { endpoint, delay, seq }  alert this phone in `delay` ms
//   POST /cancel  { endpoint, seq }         forget the pending alert
import { DurableObject } from 'cloudflare:workers';

const MAX_DELAY = 10 * 60 * 1000;
// Only real push services, so this can't be pointed at other sites.
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encode = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

function allowedEndpoint(endpoint, env) {
  let url;
  try { url = new URL(endpoint); } catch (e) { return false; }
  if (env.TEST_HOST && url.hostname === env.TEST_HOST) return true; // local testing only
  return url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname);
}

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST',
      Vary: 'Origin',
    };
    const reply = (status, body) => new Response(body, { status, headers: cors });
    const path = new URL(request.url).pathname;

    if (request.method === 'OPTIONS') return reply(204, null);
    if (request.method === 'GET' && path === '/key') {
      const { publicKey } = await env.REST.get(env.REST.idFromName('keys')).keys();
      return reply(200, publicKey);
    }
    if (request.method !== 'POST' || (path !== '/rest' && path !== '/cancel')) return reply(404, 'Not found');
    if (request.headers.get('Origin') !== env.ORIGIN) return reply(403, 'Forbidden');

    let body;
    try {
      const text = await request.text();
      if (text.length > 2000) return reply(413, 'Too big');
      body = JSON.parse(text);
    } catch (e) {
      return reply(400, 'Bad request');
    }
    const { endpoint, delay, seq } = body || {};
    if (typeof endpoint !== 'string' || !allowedEndpoint(endpoint, env) || !Number.isFinite(seq)) {
      return reply(400, 'Bad request');
    }
    if (path === '/rest' && !(delay > 0 && delay <= MAX_DELAY)) return reply(400, 'Bad delay');

    const phone = env.REST.get(env.REST.idFromName(endpoint));
    await phone.set(endpoint, path === '/rest' ? delay : 0, seq);
    return reply(204, null);
  },
};

export class Rest extends DurableObject {
  // Used by the single 'keys' object: one signing key pair, made on first use.
  async keys() {
    let keys = await this.ctx.storage.get('keys');
    if (!keys) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      keys = {
        publicKey: b64url(await crypto.subtle.exportKey('raw', pair.publicKey)),
        privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
      };
      await this.ctx.storage.put('keys', keys);
    }
    return keys;
  }

  // One object per phone. `seq` stops a late-arriving older request overriding a newer one.
  async set(endpoint, delay, seq) {
    if (seq < ((await this.ctx.storage.get('seq')) || 0)) return;
    await this.ctx.storage.put({ endpoint, seq });
    if (delay) await this.ctx.storage.setAlarm(Date.now() + delay);
    else await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    const endpoint = await this.ctx.storage.get('endpoint');
    if (!endpoint) return;
    const { publicKey, privateKey } = await this.env.REST.get(this.env.REST.idFromName('keys')).keys();

    const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
      aud: new URL(endpoint).origin,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: this.env.ORIGIN,
    })}`;
    const key = await crypto.subtle.importKey('jwk', privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));

    // No message body: the app's service worker supplies the wording.
    // Short TTL: a rest alert that arrives minutes late is worse than none.
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${unsigned}.${b64url(signature)}, k=${publicKey}`,
        TTL: '60',
        Urgency: 'high',
      },
    });
    if (!res.ok) console.log('push failed', res.status, await res.text());
  }
}
