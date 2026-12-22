import { useState, useEffect, useRef, useMemo } from 'react';
import { Package, Plus, Trash2, CheckCircle, AlertTriangle, Code, ShieldCheck, ShieldAlert, Download, Send, RefreshCw, Search, X, Copy, Check } from 'lucide-react';
import '../../index.css';
import { t, type Lang } from '../../i18n/texts';
import { useSettings } from '../../contexts/SettingsContext';
import { useModal } from '../../contexts/ModalContext';
import { pluginFileUrl } from '../../utils/pluginUrl';
import type { PluginManifest } from '../../types/global';
import InfoButton from '../InfoButton';

const MANIFEST_TEMPLATE = `{
  "id": "my-cool-widget",
  "name": "Cool Widget",
  "version": "1.0.0",
  "author": "Your Name",
  "description": "Short description",
  "main": "index.js",
  "icon": "icon.png"
}`;

interface CreatorStudioProps {
  onPluginsChange?: () => void;
}

export default function CreatorStudio({ onPluginsChange }: CreatorStudioProps = {}) {
  const { language } = useSettings();
  const modal = useModal();
  const tr = (key: Parameters<typeof t>[1]) => t(language as Lang, key);

  const [activeTab, setActiveTab] = useState<'plugins' | 'dev'>('plugins');
  const [plugins, setPlugins] = useState<PluginManifest[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<{type: 'success' | 'error', msg: string} | null>(null);
  const [showContactInput, setShowContactInput] = useState(false);
  const [contactText, setContactText] = useState('');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const onPluginsChangeRef = useRef(onPluginsChange);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    onPluginsChangeRef.current = onPluginsChange;
  }, [onPluginsChange]);

  const loadPlugins = async () => {
    setIsRefreshing(true);
    try {
      const list = await window.electronAPI.getPlugins();
      setPlugins(list);
      onPluginsChangeRef.current?.();
    } catch (err) {
      console.error(err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const filteredPlugins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return plugins;
    return plugins.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      (p.author || '').toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    );
  }, [plugins, searchQuery]);

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(MANIFEST_TEMPLATE);
      setCopiedTemplate(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedTemplate(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  useEffect(() => {
    let cancelled = false;
    window.electronAPI.getPlugins()
      .then((list) => {
        if (!cancelled) {
          setPlugins(list);
          onPluginsChangeRef.current?.();
        }
      })
      .catch((err) => {
        console.error(err);
      });
    const unsub = window.electronAPI?.onPluginsChanged?.(() => {
      if (!cancelled) {
        void loadPlugins();
      }
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  const handleInstall = async () => {
    if (isInstalling) return;
    setIsInstalling(true);
    try {
      setError(null);
      const filePath = await window.electronAPI.selectFile([{ name: tr('csZipFilter'), extensions: ['zip'] }]);
      if (filePath) {
        const res = await window.electronAPI.installPlugin(filePath);
        if (res.success) {
          await loadPlugins();
        } else {
          setError(res.error || tr('csInstallFailed'));
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsInstalling(false);
    }
  };

  const handleUninstall = async (folderName: string) => {
    if (await modal.confirm(tr('dlcUninstallConfirm'))) {
      const res = await window.electronAPI.uninstallPlugin(folderName);
      if (res.success) {
        await loadPlugins();
      }
    }
  };

  const downloadDocs = () => {
    const docsText = `TesseraDesk Plugin (DLC) Development Guide

1. ARCHIVE STRUCTURE
A plugin is installed from a .zip archive. The root of the archive (NOT inside a subfolder) MUST contain:
- manifest.json (required)
- index.js (required, must be an ES Module)
- style.css (optional, automatically injected)
- icon.png (optional, used in the library UI)

2. MANIFEST.JSON
{
  "id": "my-cool-widget",         // Unique ID (lowercase letters and dashes only)
  "name": "Cool Widget",          // Display name in the library
  "version": "1.0.0",             // Plugin version
  "author": "Your Name",          // Developer name
  "description": "Description",   // Short description of the plugin
  "main": "index.js",             // Entry point script
  "icon": "icon.png"              // Icon filename (if included)
}

3. WIDGET SCRIPT (index.js) & API
CRITICAL RULES FOR AI AND DEVELOPERS:
- PLUGIN SANDBOX: The plugin runs in an isolated iframe. You CANNOT access \`window\`, \`localStorage\`, or the host DOM.
- NO HOST REACT: You must bundle React/React-DOM into your plugin if you use it (via Vite). The host app no longer provides React globally.
- MODULE FORMAT: You must use standard ES Module syntax and export a \`mount\` function.
- NO NODE.JS: Do NOT use Node.js modules (fs, path).

CONTEXT API TYPE DEFINITION:
type PluginContext = {
  theme: 'light' | 'dark';
  language: 'ru' | 'en';
  writeTextToClipboard: (text: string) => Promise<boolean>;
  readTextFromClipboard: () => Promise<string>;
  openExternal: (url: string) => Promise<boolean>;
};

// Example src/main.tsx (Needs to be built with Vite):
import { createRoot } from 'react-dom/client';
import React, { useState } from 'react';

function MyWidget({ context }) {
  const [count, setCount] = useState(0);

  return (
    <div className={\`p-4 h-full \${context.theme === 'dark' ? 'text-white' : 'text-black'}\`}>
      <h2 className="text-xl font-bold mb-2">My Widget</h2>
      <p className="mb-4">Language: {context.language}</p>
      <button onClick={() => setCount(c => c + 1)} className="px-4 py-2 bg-blue-500 text-white rounded mb-2">Count: {count}</button><br/>
      <button onClick={() => context.writeTextToClipboard('Text!')} className="px-4 py-2 bg-gray-600 text-white rounded">Copy Text</button>
    </div>
  );
}

export function mount(container, context) {
  const root = createRoot(container);
  root.render(<MyWidget context={context} />);
  return () => root.unmount();
}

export function onContextUpdate(newContext) {
  // Called when theme, language, or fullscreen changes in TesseraDesk
}

4. STYLING (style.css & Tailwind)
- Tailwind CSS is NOT pre-injected into the plugin sandbox iframe. Bundle your own CSS (e.g. via Vite) or put custom styles in 'style.css' at the archive root, which is automatically injected.

5. VERIFICATION & CERTIFICATION
By default, plugins are considered "Unverified". To remove the warning screen:
1. Ensure your plugin works perfectly.
2. Zip your plugin files.
3. Use the "Send for Verification" button in the Creator Studio or contact the developers.
4. After security audit, you will receive a signed 'signature' hash to add to your manifest.json.
`;
    const blob = new Blob([docsText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'TesseraDesk_Plugin_Docs.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendForVerification = async () => {
    try {
      setWebhookStatus(null);
      const filePath = await window.electronAPI.selectFile([{ name: tr('csZipFilter'), extensions: ['zip'] }]);
      if (filePath) {
        const verifyRes = await window.electronAPI.verifyPluginZip(filePath);
        if (!verifyRes.valid) {
          setWebhookStatus({ type: 'error', msg: verifyRes.error || tr('csInvalidZip') });
          return;
        }
        setSelectedFile(filePath);
        setShowContactInput(true);
      }
    } catch (e: unknown) {
      setWebhookStatus({ type: 'error', msg: e instanceof Error ? e.message : String(e) });
    }
  };

  const confirmSend = async () => {
    if (!selectedFile || isSending) return;
    if (!contactText.trim()) {
      setWebhookStatus({ type: 'error', msg: tr('dlcContactEmptyError') });
      return;
    }

    setIsSending(true);
    try {
      // PROXY URL: Замените 'tesseradesk-backend' на название вашего проекта в Vercel, если оно будет другим
      const PROXY_URL = 'https://tesseradesk-backend.vercel.app/api/plugin-submit';
      setWebhookStatus({ type: 'success', msg: tr('webhookSending') });

      const res = await window.electronAPI.sendWebhook(PROXY_URL, selectedFile, contactText);

      if (res.success) {
        setWebhookStatus({ type: 'success', msg: tr('webhookSuccess') });
        setShowContactInput(false);
        setContactText('');
        setSelectedFile(null);
      } else {
        setWebhookStatus({ type: 'error', msg: tr('webhookError') + (res.error || `HTTP ${res.status} ${res.text}`) });
      }
    } catch (e: unknown) {
      setWebhookStatus({ type: 'error', msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setIsSending(false);
    }
  };

  const selectedFileName = selectedFile ? selectedFile.split(/[\\/]/).pop() || selectedFile : '';

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', color: 'var(--text-main)', padding: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Package size={20} style={{ color: 'var(--accent)' }} />
          <h2 style={{ margin: 0, fontSize: '1.2em', fontWeight: 700 }}>{tr('csTitle')}</h2>
          <InfoButton text={tr('csInfo')} />
        </div>
        {activeTab === 'plugins' && (
          <button
            type="button"
            onClick={loadPlugins}
            disabled={isRefreshing}
            className="action-btn outline"
            style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85em' }}
            title={tr('csRefresh')}
          >
            <RefreshCw size={14} className={isRefreshing ? 'spin' : undefined} />
            <span>{tr('csRefresh')}</span>
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('plugins')}
          className={`action-btn ${activeTab === 'plugins' ? 'active' : 'outline'}`}
          style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 auto', justifyContent: 'center' }}
        >
          <Package size={18}/> {tr('dlcMyPlugins')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('dev')}
          className={`action-btn ${activeTab === 'dev' ? 'active' : 'outline'}`}
          style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 auto', justifyContent: 'center' }}
        >
          <Code size={18}/> {tr('dlcDevTab')}
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
        {error && (
          <div style={{ padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--status-danger-bg)', color: 'var(--status-danger)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '5px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={18} /> {error}
            </span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex', padding: '2px' }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {activeTab === 'plugins' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <button
              type="button"
              onClick={handleInstall}
              disabled={isInstalling}
              className="action-btn outline"
              style={{ width: '100%', padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', borderStyle: 'dashed', borderWidth: '2px', borderRadius: '8px', opacity: isInstalling ? 0.6 : 1 }}
            >
              <Plus size={24} />
              <span style={{ fontWeight: 500 }}>{isInstalling ? tr('csInstalling') : tr('dlcInstallBtn')}</span>
            </button>

            {plugins.length > 0 && (
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  className="task-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('csSearchPlaceholder')}
                  aria-label={tr('csSearchPlaceholder')}
                  style={{
                    width: '100%',
                    paddingLeft: '34px',
                    paddingRight: searchQuery ? '32px' : '12px',
                    background: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: 'var(--radius-md)'
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}

            {filteredPlugins.map(p => (
              <div key={p.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '15px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px', minWidth: 0 }}>
                  {p.icon && /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(String(p.icon)) ? (
                    <img src={pluginFileUrl(p.absolutePath, p.icon)} style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }} alt="icon"/>
                  ) : (
                    <div style={{ width: '48px', height: '48px', borderRadius: '8px', background: 'rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--text-muted)' }}>
                      <Package size={24} />
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontWeight: 'bold', fontSize: '1.1em', display: 'flex', alignItems: 'center', gap: '8px', margin: '0 0 4px 0', flexWrap: 'wrap' }}>
                      <span>{p.name}</span>
                      <span style={{ fontSize: '0.68em', padding: '2px 7px', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '6px', color: 'var(--text-muted)', fontFamily: 'monospace', fontWeight: 'normal' }}>
                        {p.id}
                      </span>
                      {p.isVerified ? (
                        <span style={{ fontSize: '0.7em', padding: '2px 8px', background: 'var(--status-success-bg)', color: 'var(--status-success)', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'normal' }} title={tr('dlcVerifiedBadge')}>
                          <ShieldCheck size={12}/> {tr('csVerifiedShort')}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.7em', padding: '2px 8px', background: 'var(--status-warning-bg)', color: 'var(--status-warning)', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'normal' }} title={tr('dlcUnverifiedBadge')}>
                          <ShieldAlert size={12}/> {tr('csUnverifiedShort')}
                        </span>
                      )}
                    </h3>
                    <p style={{ fontSize: '0.85em', color: 'var(--text-muted)', margin: '0' }}>v{p.version} | {tr('csByAuthor')} {p.author}</p>
                    <p style={{ fontSize: '0.9em', marginTop: '4px', marginBottom: '0' }}>{p.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleUninstall(p.folderName)}
                  className="icon-btn"
                  style={{ color: 'var(--status-danger)', borderColor: 'transparent', background: 'transparent', flexShrink: 0 }}
                  title={tr('dlcDeleteTitle')}
                  aria-label={tr('dlcDeleteTitle')}
                >
                  <Trash2 size={20} />
                </button>
              </div>
            ))}

            {plugins.length > 0 && filteredPlugins.length === 0 && (
              <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)' }}>
                {tr('csNoMatches')}
              </div>
            )}

            {plugins.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
                <Package size={48} style={{ margin: '0 auto 15px auto', opacity: 0.2 }}/>
                <p>{tr('dlcEmptyState')}</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'dev' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {webhookStatus && (
              <div style={{ padding: '15px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: webhookStatus.type === 'error' ? 'var(--status-danger-bg)' : 'var(--status-success-bg)', color: webhookStatus.type === 'error' ? 'var(--status-danger)' : 'var(--status-success)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {webhookStatus.type === 'error' ? <AlertTriangle size={20} /> : <CheckCircle size={20} />}
                  {webhookStatus.msg}
                </span>
                <button
                  type="button"
                  onClick={() => setWebhookStatus(null)}
                  aria-label="Dismiss status"
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex', padding: '2px' }}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '20px' }}>
              <h2 style={{ fontSize: '1.2em', fontWeight: 'bold', margin: '0 0 15px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Code style={{ color: 'var(--accent)' }} /> {tr('dlcDocsTitle')}
              </h2>
              <p style={{ margin: '0 0 20px 0', opacity: 0.8, fontSize: '0.95em', lineHeight: '1.5' }}>
                {tr('dlcDocsDesc')}
              </p>

              {showContactInput ? (
                <div style={{ background: 'var(--bg-card)', border: '1px solid var(--accent)', borderRadius: '8px', padding: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {selectedFileName && (
                    <div style={{ fontSize: '0.82em', color: 'var(--text-muted)' }}>
                      {tr('csSelectedFile')} <strong style={{ color: 'var(--text-main)' }}>{selectedFileName}</strong>
                    </div>
                  )}
                  <p style={{ margin: 0, fontWeight: 'bold' }}>{tr('dlcContactPrompt')}</p>
                  <input
                    type="text"
                    className="task-input"
                    placeholder={tr('dlcContactPlaceholder')}
                    value={contactText}
                    onChange={e => setContactText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        confirmSend();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setShowContactInput(false);
                      }
                    }}
                    autoFocus
                  />
                  <div style={{ display: 'flex', gap: '10px', marginTop: '5px' }}>
                    <button type="button" className="action-btn outline" style={{ flex: 1 }} onClick={() => setShowContactInput(false)}>{tr('dlcCancelBtn')}</button>
                    <button type="button" className="action-btn active" style={{ flex: 1 }} disabled={isSending} onClick={confirmSend}>
                      {isSending ? tr('csSending') : tr('dlcSendFileBtn')}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <style>{`
                    .cs-doc-btn, .cs-verify-btn {
                      width: 100%;
                      padding: 12px 16px;
                      border-radius: 10px;
                      display: flex;
                      align-items: center;
                      justify-content: center;
                      gap: 8px;
                      font-weight: 600;
                      cursor: pointer;
                      background: transparent;
                      transition: background 0.18s ease, color 0.18s ease, transform 0.1s ease;
                    }
                    .cs-doc-btn {
                      border: 1px solid var(--accent);
                      color: var(--accent);
                    }
                    .cs-doc-btn:hover {
                      background: var(--accent);
                      color: #000;
                    }
                    .cs-verify-btn {
                      border: 1px solid var(--status-success);
                      color: var(--status-success);
                    }
                    .cs-verify-btn:hover:not(:disabled) {
                      background: var(--status-success);
                      color: #000;
                    }
                  `}</style>
                  <button
                    type="button"
                    onClick={downloadDocs}
                    className="cs-doc-btn"
                  >
                    <Download size={18}/> {tr('dlcDownloadDocs')}
                  </button>

                  <button
                    type="button"
                    onClick={sendForVerification}
                    disabled={isSending}
                    className="cs-verify-btn"
                    style={{ opacity: isSending ? 0.6 : 1, cursor: isSending ? 'default' : 'pointer' }}
                  >
                    <Send size={18}/> {isSending ? tr('csSending') : tr('dlcSendVerify')}
                  </button>
                </div>
              )}
            </div>

            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '10px' }}>
                <h3 style={{ fontSize: '1.05em', fontWeight: 'bold', margin: 0 }}>{tr('csTemplateTitle')}</h3>
                <button
                  type="button"
                  onClick={handleCopyTemplate}
                  className="action-btn outline"
                  style={{ padding: '5px 10px', fontSize: '0.82em', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  {copiedTemplate ? <Check size={14} style={{ color: 'var(--status-success)' }} /> : <Copy size={14} />}
                  <span>{copiedTemplate ? tr('csCopied') : tr('csCopyTemplate')}</span>
                </button>
              </div>
              <pre style={{
                margin: 0,
                padding: '12px',
                borderRadius: '8px',
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-main)',
                fontSize: '0.82em',
                fontFamily: 'monospace',
                overflowX: 'auto'
              }}>
                {MANIFEST_TEMPLATE}
              </pre>
            </div>

            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '20px' }}>
              <h2 style={{ fontSize: '1.2em', fontWeight: 'bold', margin: '0 0 15px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CheckCircle style={{ color: 'var(--status-success)' }} /> {tr('dlcVerifiedTitle')}
              </h2>
              <p style={{ margin: '0 0 15px 0', opacity: 0.8, fontSize: '0.9em', lineHeight: '1.5' }}>
                {tr('dlcVerifiedDesc')}
              </p>
              <ol style={{ paddingLeft: '20px', margin: '0 0 15px 0', opacity: 0.8, fontSize: '0.9em', lineHeight: '1.5', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <li>{tr('dlcVerifiedStep1')}</li>
                <li>{tr('dlcVerifiedStep2')}</li>
                <li>{tr('dlcVerifiedStep3')}</li>
                <li>{tr('dlcVerifiedStep4')}</li>
                <li>{tr('dlcVerifiedStep5')}</li>
                <li>{tr('dlcVerifiedStep6')}</li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
