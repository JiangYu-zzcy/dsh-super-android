/**
 * DSH 超级 Android 操作助手 — Host plugin entry.
 * Registers eight model-facing tools and the panel HTTP routes (native right-sidebar client lives in client.js).
 */
import { AndroidHub } from './src/hub.js';
import { createTools } from './src/tools.js';
import { mountRoutes } from './src/routes.js';
import { resolveVision } from './src/vision.js';
import { ConfigStore } from './src/config.js';

export const name = 'dsh-super-android';
export const inject = ['tools'];

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} [config]
 */
export function apply(ctx, config = {}) {
  const log = (msg) => { try { ctx.logger?.info?.('[dsh-super-android] ' + msg); } catch {} };
  const store = new ConfigStore({ log });
  if (config && typeof config === 'object' && Object.keys(config).length > 0) { try { store.update(config); } catch {} }
  const hub = new AndroidHub({ store, log });
  const vision = resolveVision(ctx);
  const tools = createTools(hub, vision);
  for (const tool of tools) {
    ctx.effect(() => ctx.tools.register(tool), 'dsh-super-android:' + tool.name);
  }
  ctx.inject(['webServer'], (webCtx) => {
    const disposeRoutes = mountRoutes(webCtx.webServer, hub);
    log('panel routes mounted at /_dsh/dsh-super-android');
    return disposeRoutes;
  });
  ctx.effect(() => () => hub.dispose(), 'dsh-super-android:hub');
}