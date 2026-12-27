import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { AlertCircle, Loader2 } from 'lucide-react';
import { t, type Lang } from '../../i18n/texts';
import { pluginFileUrl } from '../../utils/pluginUrl';
import { isSafeExternalUrl } from '../../utils/externalUrl';
import type { PluginManifest } from '../../types/global';

interface PluginShellProps {
  plugin?: PluginManifest;
}

const AGREED_PLUGINS_KEY = 'tesseradesk-agreed-unverified-plugins';
const BUG_REPORT_URL = 'https://tesseradesk-backend.vercel.app/api/bug-report';
const PLUGIN_STORAGE_KEY_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const MAX_STORAGE_VALUE_LEN = 16384;
const MAX_STORAGE_KEYS_PER_PLUGIN = 32;
const BUG_REPORT_COOLDOWN_MS = 15000;
const MAX_BUG_REPORT_LEN = 2000;

function countKeysWithPrefix(prefix: string): number {
  let n = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(prefix)) n++;
  }
  return n;
}

function getAgreedPlugins(): Set<string> {
  try {
    const raw = localStorage.getItem(AGREED_PLUGINS_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveAgreedPlugin(id: string) {
  const set = getAgreedPlugins();
  set.add(id);
  localStorage.setItem(AGREED_PLUGINS_KEY, JSON.stringify([...set]));
}

/**
 * Builds the HTML document that runs inside the sandboxed <iframe>.
 * This document is loaded via `srcDoc`, never has access to the host page,
 * and communicates with PluginShell exclusively through postMessage.
 *
 * Plugin contract (see PLUGIN_GUIDE.md):
 *   export function mount(container: HTMLElement, context: PluginContext): (() => void) | void
 * Plugins must bundle their own React/React-DOM (no more "external" build) since
 * they no longer share the host's React instance.
 */
// eslint-disable-next-line react-refresh/only-export-components -- Exported for unit testing CSP header in bootstrap HTML
export function buildPluginBootstrapHtml(scriptUrl: string, cssUrl: string | null): string {
  // scriptUrl / cssUrl are plugin://localhost/... URLs, safe to inline: they are built
  // from an absolute filesystem path resolved by the main process, not from user input.
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' plugin:; style-src 'unsafe-inline' plugin:; img-src data: blob: plugin:; font-src data: plugin:; connect-src 'none';" />
${cssUrl ? `<link rel="stylesheet" href="${cssUrl}" />` : ''}
<style>html,body,#plugin-root{height:100%;margin:0;padding:0;}</style>
</head>
<body>
<div id="plugin-root"></div>
<script type="module">
  let msgId = 0;
  const pending = new Map();

  window.addEventListener('message', (e) => {
    const data = e.data;
    if (!data) return;
    if (data.__tesseraReply && pending.has(data.id)) {
      const entry = pending.get(data.id);
      pending.delete(data.id);
      entry(data.result);
    }
    if (data.__tesseraContext) {
      context.theme = data.context.theme;
      context.language = data.context.language;
      context.isFullscreen = Boolean(data.context.isFullscreen);
      try {
        if (mod && typeof mod.onContextUpdate === 'function') mod.onContextUpdate(context);
        else if (typeof window.onContextUpdate === 'function') window.onContextUpdate(context);
      } catch (err) { console.error('Plugin onContextUpdate error:', err); }
    }
  });

  function callHost(type, payload) {
    return new Promise((resolve) => {
      const id = ++msgId;
      pending.set(id, resolve);
      parent.postMessage({ __tesseraCall: true, id, type, payload }, '*');
    });
  }

  const context = {
    theme: null,
    language: null,
    isFullscreen: false,
    reportBug: (d) => callHost('report-bug', d),
    storage: {
      get: (k) => callHost('storage-get', k),
      set: (k, v) => callHost('storage-set', { key: k, value: v }),
      remove: (k) => callHost('storage-remove', k),
    },
    writeTextToClipboard: (text) => callHost('clipboard-write', text),
    readTextFromClipboard: () => callHost('clipboard-read'),
    openExternal: (url) => callHost('open-external', url),
    saveImageFile: (dataUrl, defaultFilename) => callHost('save-image-file', { dataUrl, defaultFilename }),
  };

  let mod = null;

  (async () => {
    try {
      parent.postMessage({ __tesseraReady: true }, '*');
      // Wait for the host to send the initial theme/language before mounting.
      await new Promise((resolve) => {
        const onInit = (e) => {
          if (e.data && e.data.__tesseraInit) {
            context.theme = e.data.context.theme;
            context.language = e.data.context.language;
            context.isFullscreen = Boolean(e.data.context.isFullscreen);
            window.removeEventListener('message', onInit);
            resolve();
          }
        };
        window.addEventListener('message', onInit);
      });

      mod = await import(${JSON.stringify(scriptUrl)});
      if (typeof mod.mount !== 'function') {
        throw new Error('Plugin does not export a mount(container, context) function.');
      }
      const container = document.getElementById('plugin-root');
      const unmountFn = mod.mount(container, context);
      if (typeof unmountFn === 'function') {
        window.addEventListener('pagehide', () => {
          try { unmountFn(); } catch (err) { console.error('Plugin unmount error:', err); }
        }, { once: true });
      }
      parent.postMessage({ __tesseraMounted: true }, '*');
    } catch (err) {
      parent.postMessage({ __tesseraError: true, message: (err && err.message) || String(err) }, '*');
    }
  })();
</script>
</body>
</html>`;
}

export default function PluginShell({ plugin }: PluginShellProps) {
  const [status, setStatus] = useState<'loading' | 'mounted' | 'error'>('loading');
  const { theme, language } = useSettings();
  const tr = (key: Parameters<typeof t>[1]) => t(language as Lang, key);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const contextRef = useRef({ theme, language, isFullscreen: false });
  const lastBugReportAtRef = useRef(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const unsub = window.electronAPI?.onWindowFullscreen?.((fs) => setIsFullscreen(fs));
    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    contextRef.current = { theme, language, isFullscreen };
  }, [theme, language, isFullscreen]);

  // A plugin is "trusted" if it's verified by signature OR user already agreed to it before
  const pluginId = plugin?.id ?? '';
  const storagePrefix = 'tesseradesk-plugin-storage:' + pluginId + ':';
  const isVerified = plugin?.isVerified === true;
  const wasAgreed = plugin ? getAgreedPlugins().has(plugin.id) : false;
  const [agreedToRisk, setAgreedToRisk] = useState(isVerified || wasAgreed);
  const pluginKey = `${pluginId}:${isVerified}`;
  const [prevPluginKey, setPrevPluginKey] = useState(pluginKey);

  if (pluginKey !== prevPluginKey) {
    setPrevPluginKey(pluginKey);
    setStatus('loading');
    setAgreedToRisk(isVerified || (pluginId ? getAgreedPlugins().has(pluginId) : false));
  }

  const handleAgree = () => {
    if (!plugin) return;
    saveAgreedPlugin(plugin.id);
    setAgreedToRisk(true);
  };

  // Bridge: respond to calls coming from inside the sandboxed iframe.
  useEffect(() => {
    if (!agreedToRisk || !pluginId) return;

    const onMessage = async (event: MessageEvent) => {
      // Only accept messages from this plugin's own iframe, never from anywhere else.
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data) return;

      if (data.__tesseraReady) {
        // Plugin's bootstrap doc has attached its listener; safe to send initial context now.
        iframeRef.current.contentWindow?.postMessage(
          { __tesseraInit: true, context: contextRef.current },
          '*'
        );
        return;
      }

      if (data.__tesseraMounted) {
        setStatus('mounted');
        return;
      }

      if (data.__tesseraError) {
        if (data.message) {
          console.error('Plugin load error:', data.message);
        }
        setStatus('error');
        return;
      }

      if (data.__tesseraCall) {
        let result: string | boolean | null | { ok: boolean; error?: string } = null;
        try {
          switch (data.type) {
            case 'report-bug': {
              const raw = data.payload;
              const desc = typeof raw === 'string' ? raw.trim() : '';
              if (!desc || desc.length > MAX_BUG_REPORT_LEN) {
                result = { ok: false, error: 'Invalid bug description' };
                break;
              }
              if (Date.now() - lastBugReportAtRef.current < BUG_REPORT_COOLDOWN_MS) {
                result = { ok: false, error: 'Please wait before sending another report' };
                break;
              }
              const sanitized = desc.replace(/@(everyone|here)/gi, '@\u200b$1');
              const content = `**🐛 Bug Report (Plugin: ${plugin?.name || pluginId}${plugin?.version ? ' v' + plugin.version : ''})**\n> ${sanitized}`;
              try {
                const res = await fetch(BUG_REPORT_URL, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ content }),
                });
                if (res.ok) {
                  lastBugReportAtRef.current = Date.now();
                  result = { ok: true };
                } else {
                  result = { ok: false, error: 'HTTP ' + res.status };
                }
              } catch {
                result = { ok: false, error: 'Network error' };
              }
              break;
            }
            case 'storage-get': {
              const key = data.payload;
              result = typeof key === 'string' && PLUGIN_STORAGE_KEY_RE.test(key)
                ? localStorage.getItem(storagePrefix + key)
                : null;
              break;
            }
            case 'storage-set': {
              const p = data.payload;
              if (
                !p || typeof p !== 'object' ||
                typeof p.key !== 'string' || !PLUGIN_STORAGE_KEY_RE.test(p.key) ||
                typeof p.value !== 'string' || p.value.length > MAX_STORAGE_VALUE_LEN
              ) {
                result = false;
                break;
              }
              try {
                if (
                  localStorage.getItem(storagePrefix + p.key) === null &&
                  countKeysWithPrefix(storagePrefix) >= MAX_STORAGE_KEYS_PER_PLUGIN
                ) {
                  result = false;
                  break;
                }
                localStorage.setItem(storagePrefix + p.key, p.value);
                result = true;
              } catch {
                result = false;
              }
              break;
            }
            case 'storage-remove': {
              const key = data.payload;
              if (typeof key !== 'string' || !PLUGIN_STORAGE_KEY_RE.test(key)) {
                result = false;
                break;
              }
              localStorage.removeItem(storagePrefix + key);
              result = true;
              break;
            }
            case 'clipboard-write':
              if (typeof data.payload !== 'string') {
                result = false;
                break;
              }
              await navigator.clipboard.writeText(data.payload);
              result = true;
              break;
            case 'clipboard-read':
              if (!isVerified) {
                result = '';
                break;
              }
              result = await navigator.clipboard.readText();
              break;
            case 'open-external':
              if (isSafeExternalUrl(data.payload)) {
                window.electronAPI?.openExternal(data.payload);
                result = true;
              } else {
                result = false;
              }
              break;
            case 'save-image-file': {
              const p = data.payload;
              if (
                !p ||
                typeof p !== 'object' ||
                typeof p.dataUrl !== 'string' ||
                !/^data:image\/(png|jpeg|webp);base64,/i.test(p.dataUrl) ||
                p.dataUrl.length > 15 * 1024 * 1024
              ) {
                result = false;
                break;
              }
              const fmtMatch = /^data:image\/(png|jpeg|webp);base64,/i.exec(p.dataUrl);
              const fmt = (fmtMatch?.[1]?.toLowerCase() || 'png') as 'png' | 'jpeg' | 'webp';
              const safeName = String(p.defaultFilename || `export.${fmt}`)
                .replace(/[^a-zA-Z0-9._-]/g, '_')
                .slice(0, 120);
              const res = await window.electronAPI?.saveImageFile?.(p.dataUrl, safeName, fmt);
              result = Boolean(res?.saved);
              break;
            }
            default:
              result = null;
          }
        } catch {
          result = null;
        }
        iframeRef.current?.contentWindow?.postMessage(
          { __tesseraReply: true, id: data.id, result },
          '*'
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [agreedToRisk, isVerified, pluginId, plugin?.name, plugin?.version, storagePrefix]);

  // Push live theme/language updates into the running plugin.
  useEffect(() => {
    if (status !== 'mounted' || !iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage(
      { __tesseraContext: true, context: { theme, language, isFullscreen } },
      '*'
    );
  }, [theme, language, isFullscreen, status]);

  if (!plugin) {
    return null;
  }

  if (!agreedToRisk) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4 overflow-y-auto">
        <div className="w-16 h-16 bg-red-500/20 text-red-500 rounded-full flex items-center justify-center">
          <AlertCircle size={32} />
        </div>
        <h2 className="text-xl font-bold text-red-500">{tr('dlcUnverifiedWarning')}</h2>
        <p className="text-sm opacity-70">
          {tr('dlcUnverifiedDesc1')} <strong>{plugin.name}</strong> {tr('dlcUnverifiedDesc2')} ({plugin.author || tr('dlcUnknownAuthor')}).{' '}
          {tr('dlcUnverifiedDesc3')}
        </p>
        <p className="text-sm opacity-70">
          {tr('dlcUnverifiedDesc4')}
        </p>
        <button
          onClick={handleAgree}
          className="mt-4 px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors font-medium shadow-lg"
        >
          {tr('dlcUnderstandRisk')}
        </button>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex flex-col items-center justify-center h-full p-4 text-center">
        <AlertCircle size={48} className="text-red-500 mb-4" />
        <p className="text-red-500 font-bold">{tr('dlcLoadError')}{plugin.name}</p>
        <p className="text-sm opacity-50 mt-2">{tr('pluginLoadError')}</p>
      </div>
    );
  }

  const scriptUrl = pluginFileUrl(String(plugin.mainPath));
  const cssUrl = plugin.hasCss ? pluginFileUrl(String(plugin.absolutePath), 'style.css') : null;
  const bootstrapHtml = buildPluginBootstrapHtml(scriptUrl, cssUrl);

  return (
    <div className="h-full w-full overflow-hidden plugin-container relative">
      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center h-full pointer-events-none">
          <Loader2 size={32} className="animate-spin opacity-50 mb-2" />
        </div>
      )}
      <iframe
        ref={iframeRef}
        title={plugin.name}
        srcDoc={bootstrapHtml}
        sandbox="allow-scripts"
        style={{ width: '100%', height: '100%', border: 'none', background: 'transparent' }}
      />
    </div>
  );
}
