/**
 * Route DSH's own outbound Node fetch through the proxy while the switch is on.
 *
 * DSH installs a process-wide undici dispatcher once at launch from the
 * proxy environment variables, so toggling Windows settings does not move
 * web_search / web_fetch / MCP traffic. The launcher's helper
 * `@deepseek-ai/dsh-http-proxy` exposes `installProxyFromEnvironment`, which
 * layers a policy over the current dispatcher and returns a disposer that
 * restores the previous one. We use that layer for the lifetime of "on".
 */

import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

let dispose;
let loading;

/**
 * The Host process of Desktop does not export DSH_INSTALL_DIR; its argv names
 * the CLI package directory (`.../app.asar/dsh`) instead. Try every anchor
 * Electron can offer.
 */
function installCandidates() {
  const candidates = [];
  const push = (value) => {
    if (typeof value === 'string' && value.trim() && !candidates.includes(value)) {
      candidates.push(value);
    }
  };
  push(process.env.DSH_INSTALL_DIR);
  push(process.argv[2]);
  if (process.resourcesPath) {
    push(path.join(process.resourcesPath, 'app.asar', 'dsh'));
  }
  return candidates;
}

async function loadHelper() {
  if (!loading) {
    loading = (async () => {
      const require = createRequire(import.meta.url);
      for (const installDir of installCandidates()) {
        try {
          const resolved = require.resolve('@deepseek-ai/dsh-http-proxy', {
            paths: [installDir],
          });
          return await import(pathToFileURL(resolved).href);
        } catch {
          // try the next anchor
        }
      }
      return undefined;
    })();
  }
  return loading;
}

/**
 * Install a layered host proxy policy.
 * @returns {{ ok: boolean, already?: boolean, error?: string }}
 */
export async function enableHostProxy(proxyUrl, noProxy) {
  if (dispose) return { ok: true, already: true };
  const helper = await loadHelper();
  if (!helper || typeof helper.installProxyFromEnvironment !== 'function') {
    return {
      ok: false,
      error: '当前 DSH 未提供 @deepseek-ai/dsh-http-proxy，无法为 DSH 自身请求接管代理',
    };
  }
  try {
    const values = {
      http_proxy: proxyUrl,
      https_proxy: proxyUrl,
      no_proxy: noProxy,
    };
    // installProxyFromEnvironment expects an EnvLookup: get(name) -> { value } | undefined
    const env = {
      get(name) {
        const value = values[name];
        return value === undefined ? undefined : { value };
      },
    };
    const installed = await helper.installProxyFromEnvironment(env, () => {});
    if (typeof installed === 'function') {
      dispose = installed;
      return { ok: true };
    }
    return { ok: false, error: 'installProxyFromEnvironment 没有返回清理函数' };
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) };
  }
}

export async function disableHostProxy() {
  if (!dispose) return false;
  const current = dispose;
  dispose = undefined;
  try {
    await current();
  } catch {
    // restoring the previous dispatcher is best effort
  }
  return true;
}

export function hostProxyActive() {
  return Boolean(dispose);
}
