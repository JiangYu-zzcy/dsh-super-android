/** Optional native-multimodal delivery: attach a screenshot as an image block when the routed model accepts images. */
import { spawn } from 'node:child_process';
import { resolveAdbPath } from './adb.js';

export const IMAGE_REF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  description: 'Durable attachment reference for the screenshot delivered as an image block (only when the routed model accepts image input).',
  properties: {
    attachmentId: { type: 'string', required: true },
    mediaType: { type: 'string', required: true },
    bytes: { type: 'number', required: true },
    width: { type: 'number', required: true },
    height: { type: 'number', required: true },
    name: { type: 'string' },
  },
};

export function resolveVision(ctx) {
  const get = typeof ctx?.get === 'function' ? ctx.get.bind(ctx) : undefined;
  if (!get) return { get attachments() { return undefined; }, get llm() { return undefined; } };
  return {
    get attachments() {
      try { const a = get('attachments'); return a && (typeof a.saveImages === 'function' || typeof a.saveImage === 'function') ? a : undefined; } catch { return undefined; }
    },
    get llm() {
      try { const l = get('llm'); return l && typeof l.resolveModelInfo === 'function' ? l : undefined; } catch { return undefined; }
    },
  };
}

export async function imageInputActive(vision, exec) {
  try {
    if (!vision?.llm || !vision?.attachments) return false;
    const routed = exec?.agent?.session?.requestHeader?.()?.config;
    const provider = routed?.provider ?? exec?.agent?.options?.provider;
    const model = routed?.model ?? exec?.agent?.options?.model;
    if (!provider || !model) return false;
    const info = await vision.llm.resolveModelInfo(provider, model, exec.signal);
    return Array.isArray(info?.inputModalities) && info.inputModalities.includes('image');
  } catch { return false; }
}

export async function savePngAttachment(vision, png, name) {
  try {
    const attachments = vision?.attachments;
    if (!attachments) return undefined;
    const input = { data: png, mediaType: 'image/png', name };
    const ref = typeof attachments.saveImages === 'function' ? (await attachments.saveImages([input]))?.[0] : await attachments.saveImage?.(input);
    if (!ref || typeof ref.attachmentId !== 'string') return undefined;
    return { attachmentId: ref.attachmentId, mediaType: ref.mediaType, bytes: ref.bytes, width: ref.width, height: ref.height, ...(ref.name ? { name: ref.name } : {}) };
  } catch { return undefined; }
}

/** Capture a PNG over adb without decoding it as text. */
export function captureScreenshotPng(adbPath, serial, signal, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const child = spawn(adbPath, ['-s', serial, 'exec-out', 'screencap', '-p'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let size = 0;
    let stderr = '';
    let settled = false;
    const finish = (err) => {
      if (settled) return; settled = true; clearTimeout(timer);
      if (err) reject(err);
      else resolve(Buffer.concat(chunks));
    };
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} finish(new Error('screencap timed out')); }, timeoutMs);
    if (signal) signal.addEventListener('abort', () => { try { child.kill('SIGKILL'); } catch {} finish(new Error('aborted')); }, { once: true });
    child.stdout.on('data', (d) => { if (size < 30_000_000) { chunks.push(d); size += d.length; } });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', (e) => finish(e));
    child.on('close', (code) => {
      const buf = Buffer.concat(chunks);
      if (code !== 0 || buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50) finish(new Error('screencap failed: ' + (stderr || ('exit ' + code)).trim().slice(0, 200)));
      else finish();
    });
  });
}

export function renderWithImage(_args, value) {
  const blocks = [{ type: 'text', text: value.text }];
  if (value.image && typeof value.image.attachmentId === 'string') blocks.push({ type: 'image', attachment: value.image });
  return blocks;
}

export function defaultAdb() { return resolveAdbPath(); }

