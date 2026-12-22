// Interpolate into esbuild's virtual tinfoil module. Each browser suite supplies
// its own scripted reply through fakeFetch. No network or real credentials.
export const fakeRouter = `
export const attestationRelay = url => url;
export const routerAttestationRelay = url => url;
export const RouterHTTPClient = {
  async create({ transport, fetchAttestation, fetchRouterAttestation, userCacheSecret }) {
    const mount = 'https://api.bayleaf.dev/sealed';
    if (transport.kind !== 'ehbp' || transport.proxyURL !== mount ||
        fetchAttestation !== mount || fetchRouterAttestation !== mount || !userCacheSecret)
      throw new Error('Unexpected Sealed configuration');
    if (!navigator.onLine) throw new TypeError('Failed to fetch');
    return {
      fetch: fakeFetch,
      async ensureVerified() {
        return {
          metadata: { host: 'enclave.example', verifiedAt: new Date(0) },
          verifiedFacts: { configRepo: 'fixture/router', codeTag: 'v0.0.1', codeDigest: 'a'.repeat(64) },
          steps: [{ layer: 'policy', status: 'passed', message: '' }],
        };
      },
    };
  },
};
`;
