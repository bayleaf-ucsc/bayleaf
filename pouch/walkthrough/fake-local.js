// Walkthrough-only replacement for local/host.ts. Keep the real provider,
// tool parser and filesystem, but never download weights or require WebGPU.
import lock from '../models.lock.json';
const model = lock.models.find((m) => m.id === 'lfm3-1.7b-q4f16');
export const LOCAL = { ...model, bytes: model.files.reduce((sum, f) => sum + f.bytes, 0),
  runtime: { dir: 'runtime/transformers/', manifest: 'manifest.json', sha256: 'walkthrough', bytes: 0 } };
export const deviceSupport = () => ({ ok: true });
export const support = async () => deviceSupport();
export function setSource() {}
export const localWorker = {
  loaded: () => true,
  start: async () => ({ loaded: true }),
  dispose: async () => {},
  async generate(req, { onDelta } = {}) {
    const text = window.localScript?.shift();
    if (!text) throw new Error('No scripted local response left');
    onDelta?.(text);
    return { text, input_tokens: 900, output_tokens: 60 };
  },
};
