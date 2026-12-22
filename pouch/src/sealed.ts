// BayLeaf Sealed, the encrypting client: the only module that touches the
// Tinfoil SDK. Plaintext leaves Pouch only through sealedFetch, as EHBP
// ciphertext to an enclave whose attestation verified; arch.mjs fails the
// build if any other module imports tinfoil or reaches into its client
// (README "Architecture"). The shell holds the client as an opaque handle: it
// may wait for it (ready) and show its verification document, nothing more.
import { RouterHTTPClient, attestationRelay, routerAttestationRelay } from 'tinfoil';
import { SEALED } from './bayleaf-api.ts';
import type { Attestation, SealedHandle } from './trust.ts';

// pi-ai appends chat/completions here. The SDK and both V3 relays take
// the proxy mount instead, without /v1/.
export const BASE_URL = SEALED + '/v1/';

// Don't follow a relay redirect, even to another origin permitted by the CSP.
const relayFetch: typeof fetch = (input, init) => fetch(input, { ...init, redirect: 'error' });
interface SealedClient extends SealedHandle { secureClient: { fetch: typeof fetch } }
function hasTransport(client: SealedHandle): client is SealedClient {
  return 'secureClient' in client && typeof client.secureClient === 'object' && client.secureClient !== null
    && 'fetch' in client.secureClient && typeof client.secureClient.fetch === 'function';
}

// One client per credential: a BayLeaf key, or 'campus' for Campus Pass.
// cacheSecret scopes Tinfoil's prompt cache to this device.
export function createSealedClient({ bearerToken, cacheSecret }: { bearerToken: string; cacheSecret: string }): SealedHandle {
  const router = RouterHTTPClient.create({
    transport: { kind: 'ehbp', proxyURL: SEALED, fetch: relayFetch },
    fetchAttestation: attestationRelay(SEALED, { fetch: relayFetch }),
    fetchRouterAttestation: routerAttestationRelay(SEALED, { fetch: relayFetch }),
    userCacheSecret: cacheSecret,
  });
  const client: SealedClient = {
    async ready() { await router; },
    async getVerificationDocument(signal): Promise<Attestation> {
      const report = await (await router).ensureVerified({ signal });
      const facts = report.verifiedFacts;
      if (!facts) throw new Error('Enclave attestation is not verified; refusing to send.');
      return {
        securityVerified: true, enclaveHost: report.metadata.host, verifiedAt: report.metadata.verifiedAt.toISOString(),
        configRepo: facts.configRepo, configDigest: facts.config?.digest,
        releaseTag: facts.codeTag, releaseDigest: facts.codeDigest,
        steps: report.steps.map(({ layer, status, message }) => ({ layer, status, message })),
      };
    },
    secureClient: {
      async fetch(input, init) {
        // Replace pi-ai's placeholder. Neither attestation relay gets a bearer.
        const headers = new Headers(init?.headers);
        headers.set('authorization', `Bearer ${bearerToken}`);
        return (await router).fetch(input, { ...init, headers });
      },
    },
  };
  return client;
}

// Resolve per request so sign-in/out takes effect at once. Only this module
// can reach the encrypting fetch behind the shell's opaque handle.
export function sealedFetch(getClient: () => Promise<SealedHandle | null>, onRequest?: () => void): typeof fetch {
  return async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const client = await getClient();
    if (!client) throw new Error('Not connected to BayLeaf Sealed: sign in (or use campus access) and wait for verification.');
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.href !== BASE_URL + 'chat/completions') throw new Error(`Refusing to send to ${url.origin}${url.pathname}`);
    const doc = await client.getVerificationDocument(init.signal ?? undefined);
    if (doc?.securityVerified !== true || !hasTransport(client)) throw new Error('Enclave attestation is not verified; refusing to send.');
    if (client !== await getClient()) throw new Error('Sealed connection changed; refusing to send.');
    // Counted as it leaves (one request from the allowance), for the tray's live spend.
    if (init.signal?.aborted) throw new DOMException('Stopped before sending.', 'AbortError');
    onRequest?.();
    return client.secureClient.fetch(input, init);
  };
}
