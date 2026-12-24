/**
 * Config resolution for the Proxy Switch plugin.
 *
 * Everything here is plain JSON that can be set in the bundle row's `config:`
 * in cordis.patch.yml, so users retune it without touching code.
 */

export const TARGET_IDS = ['system', 'git', 'npm', 'pip'];

const DEFAULT_BYPASS = [
  'localhost',
  '127.*',
  '10.*',
  '172.16.*',
  '172.17.*',
  '172.18.*',
  '172.19.*',
  '172.20.*',
  '172.21.*',
  '172.22.*',
  '172.23.*',
  '172.24.*',
  '172.25.*',
  '172.26.*',
  '172.27.*',
  '172.28.*',
  '172.29.*',
  '172.30.*',
  '172.31.*',
  '192.168.*',
  '<local>',
].join(';');

/**
 * `bypass` deliberately defaults to empty: an existing ProxyOverride list is
 * often hand-tuned (mirrors, internal services), so enabling the proxy must not
 * clobber it. Set `bypass` explicitly to overwrite it; DEFAULT_BYPASS above is
 * exported as a ready-made value for that.
 */
const DEFAULTS = {
  proxyServer: '127.0.0.1:7890',
  bypass: '',
  targets: TARGET_IDS,
  probePorts: [7890, 7897, 10808, 10809, 1080, 8080, 8888, 33210],
  // ---- auto mode ---------------------------------------------------------
  // When on, the plugin turns the proxy on before a network-needing tool and
  // off again when that tool finishes.
  autoEnable: true,
  autoOff: true,
  // Start the proxy client when the proxy port is not listening.
  autoStart: true,
  proxyAppPath: '',
  // Process image name used to tell whether the client is already running.
  // Empty means: derive it from proxyAppPath or the Start Menu shortcut target.
  appImage: '',
  // Tool names that always need the proxy.
  autoTools: ['web_search', 'web_fetch', 'auto_cite', 'sci_draw'],
  // Regexes (strings) matched against tool names.
  autoPatterns: [
    '^search_',
    '^get_semantic_',
    '^get_pubmed_',
    '^download_',
    '^read_(by_doi|semantic_paper|arxiv_paper|biorxiv_paper|medrxiv_paper)$',
    '^mcp',
  ],
  // Shell tools whose command is inspected with networkCommandPattern.
  shellTools: ['pwsh', 'bash', 'powershell', 'cmd'],
  networkCommandPattern:
    '\\bgit\\s+(clone|fetch|pull|push|ls-remote|submodule|remote|archive)\\b' +
    '|\\b(npm|pnpm|yarn|bun)\\s+(install|add|i|ci|update|upgrade|view|info|create|dlx|exec|publish|login)\\b' +
    '|\\b(pip|pip3|poetry|conda)\\s+(install|add|update|search|download)\\b' +
    '|\\buv\\s+pip\\s+(install|compile|sync)\\b' +
    '|\\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\\b' +
    '|\\b(ssh|scp|sftp|rsync|gh|glab)\\b' +
    '|\\b(winget|choco|scoop)\\s+(install|upgrade)\\b' +
    '|\\bdocker\\s+(pull|push|login|search)\\b' +
    '|\\b(go|cargo)\\s+(get|install|search|update)\\b',
  startTimeoutMs: 45000,
  pollIntervalMs: 400,
  // Also route DSH's own Node fetch through the proxy while it is on
  // (installed as the process-wide undici dispatcher).
  coverHost: true,
  noProxy:
    'localhost,127.0.0.1,::1,0.0.0.0,qianwenaiapi.com,deepseek.com',
};

export { DEFAULT_BYPASS };

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function targetList(value) {
  if (!Array.isArray(value)) return undefined;
  const picked = [...new Set(value.filter((item) => TARGET_IDS.includes(item)))];
  return picked.length ? picked : undefined;
}

function portList(value) {
  if (!Array.isArray(value)) return undefined;
  const picked = [...new Set(value.filter((item) => Number.isInteger(item) && item > 0 && item < 65536))];
  return picked.length ? picked : undefined;
}

function boolOf(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function stringList(value) {
  if (!Array.isArray(value)) return undefined;
  const picked = value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  return picked;
}

function patternList(value) {
  const picked = stringList(value);
  if (!picked) return undefined;
  const valid = [];
  for (const item of picked) {
    try {
      // eslint-disable-next-line no-new
      new RegExp(item);
      valid.push(item);
    } catch {
      // ignore malformed patterns instead of failing activation
    }
  }
  return valid;
}

function positiveInt(value, fallback) {
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function resolveConfig(raw) {
  const config = raw && typeof raw === 'object' ? raw : {};
  return {
    proxyServer: nonEmptyString(config.proxyServer) ?? DEFAULTS.proxyServer,
    bypass: typeof config.bypass === 'string' ? config.bypass : DEFAULTS.bypass,
    targets: targetList(config.targets) ?? [...DEFAULTS.targets],
    probePorts: portList(config.probePorts) ?? [...DEFAULTS.probePorts],
    autoEnable: boolOf(config.autoEnable, DEFAULTS.autoEnable),
    autoOff: boolOf(config.autoOff, DEFAULTS.autoOff),
    autoStart: boolOf(config.autoStart, DEFAULTS.autoStart),
    proxyAppPath: nonEmptyString(config.proxyAppPath) ?? DEFAULTS.proxyAppPath,
    appImage: nonEmptyString(config.appImage) ?? DEFAULTS.appImage,
    autoTools: stringList(config.autoTools) ?? [...DEFAULTS.autoTools],
    autoPatterns: patternList(config.autoPatterns) ?? [...DEFAULTS.autoPatterns],
    shellTools: stringList(config.shellTools) ?? [...DEFAULTS.shellTools],
    networkCommandPattern:
      nonEmptyString(config.networkCommandPattern) ?? DEFAULTS.networkCommandPattern,
    startTimeoutMs: positiveInt(config.startTimeoutMs, DEFAULTS.startTimeoutMs),
    pollIntervalMs: positiveInt(config.pollIntervalMs, DEFAULTS.pollIntervalMs),
    coverHost: boolOf(config.coverHost, DEFAULTS.coverHost),
    noProxy: nonEmptyString(config.noProxy) ?? DEFAULTS.noProxy,
  };
}

/**
 * The value git / npm / pip receive. Accepts `host:port`, a full URL, or a
 * WinINET ProxyServer string such as `http=127.0.0.1:7890;https=127.0.0.1:7890`
 * (the http endpoint wins; this keeps one config for both kinds of target).
 */
export function proxyUrlOf(server) {
  const value = String(server ?? '').trim();
  if (!value) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value.replace(/\/+$/, '');
  if (value.includes('=')) {
    const parts = value.split(';').map((part) => part.trim()).filter(Boolean);
    const http = parts.find((part) => part.toLowerCase().startsWith('http='));
    const picked = http ?? parts[0] ?? '';
    const endpoint = picked.slice(picked.indexOf('=') + 1).trim();
    if (!endpoint) return '';
    return /^[a-z][a-z0-9+.-]*:\/\//i.test(endpoint) ? endpoint : `http://${endpoint}`;
  }
  return `http://${value}`;
}

/** The value written verbatim to the WinINET `ProxyServer` registry value. */
export function registryServerOf(server) {
  return String(server ?? '').trim();
}
