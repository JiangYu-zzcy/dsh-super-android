/**
 * DSH 超级 Android 操作助手 — Host plugin entry.
 * Registers nine model-facing tools, the bundled agent skill and the panel HTTP routes
 * (native right-sidebar client lives in client.js).
 */
import { AndroidHub } from './src/hub.js';
import { createTools } from './src/tools.js';
import { mountRoutes } from './src/routes.js';
import { resolveVision } from './src/vision.js';
import { ConfigStore } from './src/config.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';


/** Register the bundled android-ui-operator skill so every new conversation sees the batch-first playbook. */
function registerSkill(ctx, log) {
  const skillDir = fileURLToPath(new URL('./skills/android-ui-operator/', import.meta.url));
  const skillPath = join(skillDir, 'SKILL.md');
  let content;
  try { content = readFileSync(skillPath, 'utf8'); } catch (e) { log('skill file missing: ' + String(e && e.message || e)); return; }
  if (typeof ctx.inject !== 'function') return;
  try {
    ctx.inject(['skills'], (skillCtx) => {
      const skills = skillCtx.skills || (typeof skillCtx.get === 'function' ? skillCtx.get('skills', false) : undefined);
      if (!skills || typeof skills.register !== 'function') { log('skills service unavailable; android-ui-operator skill not registered'); return; }
      try {
        const dispose = skills.register({
          name: 'android-ui-operator',
          description: '批量优先地操作 Android 真机：观察一次后用一次 android_do 完成整套步骤，并覆盖手势、recipe 与多会话排队规则。',
          content,
          source: 'bundled',
          provider: 'dsh-super-android',
          path: skillPath,
          resourceBase: { kind: 'directory', path: skillDir },
          invocation: { modelInvocable: true, userInvocable: true },
        });
        log('skill registered: android-ui-operator');
        return dispose;
      } catch (e) { log('skill registration failed: ' + String(e && e.message || e)); }
    });
  } catch (e) { log('skill inject failed: ' + String(e && e.message || e)); }
}

export const name = 'dsh-super-android';
export const inject = ['tools'];

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} [config]
 */
export function apply(ctx, config = {}) {
  const log = (msg) => { try { ctx.logger?.info?.('[dsh-super-android] ' + msg); } catch {} };
  registerSkill(ctx, log);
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