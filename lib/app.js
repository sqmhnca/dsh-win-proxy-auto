/**
 * Proxy-client auto start helpers (FlClash and friends, Windows).
 *
 * The plugin keeps a single source of truth for the proxy address; before it
 * switches settings on in auto mode it makes sure something is listening on
 * that address. When the port is down it launches the configured client (or
 * the FlClash shortcut in the Start Menu) and waits for the port to open.
 */

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { probePort } from './netprobe.js';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '0.0.0.0']);

/** Parse a configured server (`host:port` or a full URL) into a loopback port, if any. */
export function loopbackPortOf(server) {
  const value = String(server ?? '').trim();
  if (!value) return undefined;
  let host;
  let port;
  try {
    let candidate = value;
    if (value.includes('=')) {
      const parts = value.split(';').map((part) => part.trim()).filter(Boolean);
      const picked = parts.find((part) => part.toLowerCase().startsWith('http=')) ?? parts[0] ?? '';
      candidate = picked.slice(picked.indexOf('=') + 1).trim();
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `http://${candidate}`;
    } else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
      candidate = `http://${candidate}`;
    }
    const parsed = new URL(candidate);
    host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
  } catch {
    return undefined;
  }
  if (!host || !LOOPBACK_HOSTS.has(host)) return undefined;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return undefined;
  return { host, port };
}

function execFileText(file, args, timeoutMs = 8000) {
  return new Promise((resolve) => {
    try {
      execFile(
        file,
        args,
        { timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024 },
        (error, stdout) => {
          if (error) resolve('');
          else resolve(String(stdout ?? '').trim());
        },
      );
    } catch {
      resolve('');
    }
  });
}

function listShortcuts(dir, depth = 2, found = []) {
  if (depth < 0 || found.length >= 20) return found;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (found.length >= 20) break;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listShortcuts(full, depth - 1, found);
    } else if (entry.isFile() && /\.lnk$/i.test(entry.name) && /flclash|clash|mihomo/i.test(entry.name)) {
      found.push(full);
    }
  }
  return found;
}

function shortcutDirs() {
  if (process.platform !== 'win32') return [];
  const dirs = [];
  if (process.env.ProgramData) {
    dirs.push(path.join(process.env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
  }
  if (process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
  }
  return dirs;
}

async function resolveShortcut(lnk) {
  const script =
    "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $s=(New-Object -ComObject WScript.Shell).CreateShortcut('" +
    String(lnk).replace(/'/g, "''") +
    "'); if($s.TargetPath){Write-Output $s.TargetPath}";
  const target = await execFileText('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    script,
  ]);
  if (target && fs.existsSync(target)) return target;
  return undefined;
}

async function findConfiguredApp(config) {
  const configured = String(config.proxyAppPath ?? '').trim();
  if (configured && fs.existsSync(configured)) return configured;
  if (process.platform !== 'win32') return undefined;

  for (const dir of shortcutDirs()) {
    for (const lnk of listShortcuts(dir)) {
      const target = await resolveShortcut(lnk);
      if (target) return target;
    }
  }

  const fallbacks = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', config.appImage),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, config.appImage),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, config.appImage),
    process.env['ProgramFiles(x86)'] &&
      path.join(process.env['ProgramFiles(x86)'], config.appImage),
  ].filter(Boolean);
  for (const candidate of fallbacks) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

/** Is the proxy client process already running? */
export async function isAppRunning(config) {
  if (process.platform !== 'win32') return false;
  const image = String(config.appImage ?? 'FlClash.exe').trim() || 'FlClash.exe';
  const output = await execFileText('tasklist.exe', ['/FI', `IMAGENAME eq ${image}`, '/NH']);
  return output.toLowerCase().includes(image.toLowerCase());
}

/**
 * Launch the proxy client when it is not running yet.
 * @returns { started: boolean, running: boolean, exe?: string, reason?: string }
 */
export async function startProxyApp(config) {
  if (await isAppRunning(config)) return { started: false, running: true, reason: 'already-running' };
  const exe = await findConfiguredApp(config);
  if (!exe) return { started: false, running: false, reason: 'not-found' };
  try {
    const child = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
    return { started: true, running: true, exe };
  } catch (error) {
    return { started: false, running: false, exe, reason: String(error?.message ?? error) };
  }
}

/** Wait until `port` accepts local connections, or the timeout/signal ends the wait. */
export async function waitForPort(port, timeoutMs, intervalMs, signal) {
  const started = Date.now();
  const deadline = started + Math.max(1000, timeoutMs);
  const step = Math.max(100, intervalMs);
  for (;;) {
    if (signal?.aborted) return false;
    if (await probePort(port)) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, step));
  }
}

export { probePort };
