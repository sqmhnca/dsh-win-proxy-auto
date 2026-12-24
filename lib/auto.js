/**
 * Auto mode: before a tool that needs the network runs, make sure the proxy is
 * on (starting the proxy client first when its port is down); when every such call has
 * finished, turn the proxy back off.
 *
 * Hooks live in the DSH tool dispatcher:
 *   - `tools/pre-execute` is a waterfall; we enable, then call `next()`.
 *   - `tools/result` is emitted after each outcome; the last pending call
 *     schedules the disable.
 */

import {
  isAppRunning,
  loopbackPortOf,
  probePort,
  startProxyApp,
  waitForPort,
} from './app.js';
import { hostProxyActive } from './host-policy.js';

const STALE_MS = 10 * 60 * 1000;

export function createAutoController(ctx, config, deps) {
  const { runSwitch, anyEnabled } = deps;
  const autoTools = new Set(config.autoTools);
  const shellTools = new Set(config.shellTools);
  const namePatterns = config.autoPatterns.map((pattern) => new RegExp(pattern));
  let commandPattern;
  try {
    commandPattern = new RegExp(config.networkCommandPattern, 'i');
  } catch {
    commandPattern = /\b(git|npm|pnpm|yarn|pip|curl|wget)\b/i;
  }

  /** callId -> timestamp of auto-enabled calls that have not produced a result yet. */
  const pending = new Map();
  let autoOpened = false;
  let lastError;
  let chain = Promise.resolve();

  function serial(task) {
    const next = chain.then(task, task);
    chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function prune(now = Date.now()) {
    for (const [id, at] of pending) {
      if (now - at > STALE_MS) pending.delete(id);
    }
  }

  function commandTextOf(exec) {
    const args = exec?.arguments;
    if (typeof args === 'string') return args;
    if (args && typeof args === 'object') {
      const parts = [];
      for (const key of ['command', 'commandLine', 'cmd', 'script']) {
        if (typeof args[key] === 'string') parts.push(args[key]);
      }
      return parts.join(' ');
    }
    return '';
  }

  function needsNetwork(exec) {
    const name = String(exec?.name ?? '');
    if (!name) return false;
    if (autoTools.has(name)) return true;
    if (namePatterns.some((pattern) => pattern.test(name))) return true;
    if (shellTools.has(name)) {
      const text = commandTextOf(exec);
      return text ? commandPattern.test(text) : false;
    }
    return false;
  }

  async function autoOn(signal) {
    // Snapshot the previous state before touching anything: starting the proxy
    // client can itself turn the Windows system proxy on, so "already on" must
    // be judged before that side effect.
    const hostBefore = hostProxyActive();
    const before = await anyEnabled(config.targets);
    const port = loopbackPortOf(config.proxyServer);
    if (port) {
      let open = await probePort(port.port);
      if (!open && config.autoStart) {
        if (!(await isAppRunning(config))) {
          const launched = await startProxyApp(config);
          if (!launched.running) {
            lastError = `无法启动代理程序（${config.appImage}）：${launched.reason ?? '未找到'}`;
          }
        }
        if (!signal?.aborted) {
          open = await waitForPort(
            port.port,
            config.startTimeoutMs,
            config.pollIntervalMs,
            signal,
          );
        }
      }
      if (!open) {
        lastError = `代理端口 ${port.port} 未监听`;
        try {
          console.warn(`[dsh-win-proxy-auto] ${lastError}，跳过自动开启代理`);
        } catch {
          // logging is optional
        }
        return;
      }
    }

    await runSwitch({
      action: 'on',
      targets: config.targets,
      server: config.proxyServer,
      bypass: config.bypass,
      config,
    });
    if (!before || !hostBefore) autoOpened = true;
    lastError = undefined;
  }

  async function autoOff() {
    if (!config.autoOff || !autoOpened) return;
    autoOpened = false;
    await runSwitch({
      action: 'off',
      targets: config.targets,
      server: config.proxyServer,
      bypass: config.bypass,
      config,
    });
  }

  function drop(id) {
    if (!pending.delete(id)) return;
    prune();
    if (pending.size === 0) {
      void serial(async () => {
        if (pending.size === 0) await autoOff();
      }).catch(() => undefined);
    }
  }

  function register() {
    const stopPre = ctx.on('tools/pre-execute', async (exec, next) => {
      if (!config.autoEnable || !needsNetwork(exec)) return next();
      const id = String(exec?.callId ?? '');
      prune();
      pending.set(id, Date.now());
      try {
        await serial(() => autoOn(exec?.signal));
      } catch (error) {
        lastError = String(error?.message ?? error);
        try {
          console.warn(`[dsh-win-proxy-auto] 自动开启代理失败：${lastError}`);
        } catch {
          // logging is optional
        }
      }
      let decision;
      try {
        decision = await next();
      } catch (error) {
        drop(id);
        throw error;
      }
      if (decision?.kind !== 'allow' && decision?.kind !== 'ask') drop(id);
      return decision;
    });

    const stopResult = ctx.on('tools/result', (exec) => {
      drop(String(exec?.callId ?? ''));
    });

    return () => {
      try {
        stopPre?.();
      } catch {
        // already disposed
      }
      try {
        stopResult?.();
      } catch {
        // already disposed
      }
    };
  }

  return { register, lastError: () => lastError };
}
