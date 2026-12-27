import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import {
  Package,
  CheckCircle,
  DownloadCloud,
  Trash2,
  RefreshCw,
  Monitor,
  ArrowUpCircle,
  Store,
} from 'lucide-react';
import { useModal } from '../../contexts/ModalContext';
import { CURRENT_VERSION } from '../../utils/whatsNew';
import type {
  DlcCatalogItem,
  DlcCatalogResult,
  DisplayInfo,
  PluginManifest,
  WallpaperStatus,
} from '../../types/global';

function compareSemver(a?: string, b?: string): number {
  const normalize = (v?: string) =>
    (v || '0.0.0')
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((part) => {
        const n = parseInt(part, 10);
        return Number.isNaN(n) ? 0 : n;
      });
  const pa = normalize(a);
  const pb = normalize(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

interface SettingsDLCTabProps {
  onPluginsChange?: () => void;
}

const SettingsDLCTab: React.FC<SettingsDLCTabProps> = ({ onPluginsChange }) => {
  const { activeTools, extendedMode, updateSettings, language, wallpaperAutoRestore, wallpaperDisplayId } = useSettings();
  const lang = language as Lang;
  const [subTab, setSubTab] = useState<'builtin' | 'github'>('builtin');
  const modal = useModal();
  const activeToolsRef = useRef(activeTools);
  const wallpaperDisplayIdRef = useRef(wallpaperDisplayId);

  // GitHub DLC Store state
  const [catalog, setCatalog] = useState<DlcCatalogItem[]>([]);
  const [plugins, setPlugins] = useState<PluginManifest[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [busyRemoteIds, setBusyRemoteIds] = useState<Set<string>>(() => new Set());
  const [remoteActionError, setRemoteActionError] = useState<string | null>(null);
  const [settingWallpaper, setSettingWallpaper] = useState(false);

  // Live Wallpaper control state (only active when extendedMode && activeTools.wallpaper)
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [selectedDisplayId, setSelectedDisplayId] = useState<number | undefined>(undefined);
  const [wallpaperStatus, setWallpaperStatus] = useState<WallpaperStatus | null>(null);
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);

  useEffect(() => {
    activeToolsRef.current = activeTools;
  }, [activeTools]);

  useEffect(() => {
    wallpaperDisplayIdRef.current = wallpaperDisplayId;
  }, [wallpaperDisplayId]);

  const loadStoreData = useCallback(async () => {
    if (!window.electronAPI?.fetchDlcCatalog && !window.electronAPI?.getPlugins) return;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [catalogRes, pluginsRes] = await Promise.all([
        window.electronAPI?.fetchDlcCatalog
          ? window.electronAPI.fetchDlcCatalog()
          : Promise.resolve({ success: true, items: [], error: undefined } as DlcCatalogResult),
        window.electronAPI?.getPlugins ? window.electronAPI.getPlugins() : Promise.resolve([]),
      ]);
      setPlugins(Array.isArray(pluginsRes) ? pluginsRes : []);
      if (catalogRes.success || catalogRes.error === 'HTTP 404') {
        setCatalog(Array.isArray(catalogRes.items) ? catalogRes.items : []);
      } else {
        setCatalog([]);
        setCatalogError(catalogRes.error || t(lang, 'dlcCatalogError'));
      }
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : t(lang, 'dlcCatalogError'));
    } finally {
      setCatalogLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    const unsub = window.electronAPI?.onPluginsChanged?.(() => {
      void window.electronAPI?.getPlugins?.().then((list) => {
        if (Array.isArray(list)) setPlugins(list);
      }).catch(() => {});
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    if (!(extendedMode && activeTools.wallpaper)) return;
    let cancelled = false;

    window.electronAPI?.getDisplays?.().then((list) => {
      if (cancelled || !Array.isArray(list)) return;
      setDisplays(list);
      const preferredId = wallpaperDisplayIdRef.current;
      const preferred =
        (preferredId != null ? list.find(d => d.id === preferredId) : undefined) ??
        list.find(d => d.isPrimary) ??
        list[0];
      if (preferred) {
        setSelectedDisplayId(prev => prev ?? preferred.id);
      }
    }).catch(() => {
      // Ignore display query failures outside Electron
    });

    window.electronAPI?.getWallpaperStatus?.().then((status) => {
      if (!cancelled && status) {
        setWallpaperStatus(status);
      }
    }).catch(() => {});

    const unsub = window.electronAPI?.onWallpaperStatusChanged?.((status) => {
      if (!cancelled) {
        setWallpaperStatus(status);
      }
    });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [extendedMode, activeTools.wallpaper]);

  const updateCount = useMemo(() => {
    return catalog.reduce((count, item) => {
      const installed = plugins.find(p => p.id === item.id);
      if (installed && installed.version && compareSemver(item.version, installed.version) > 0) {
        return count + 1;
      }
      return count;
    }, 0);
  }, [catalog, plugins]);

  const dlcs = [
    {
      id: 'periodicTable',
      name: t(lang, 'dlc_periodicTable_name'),
      desc: t(lang, 'dlc_periodicTable_desc'),
      isInstalled: activeTools.periodicTable
    },
    {
      id: 'desmos',
      name: t(lang, 'dlc_desmos_name'),
      desc: t(lang, 'dlc_desmos_desc'),
      isInstalled: activeTools.desmos
    },
    {
      id: 'formulas',
      name: t(lang, 'dlc_formulas_name'),
      desc: t(lang, 'dlc_formulas_desc'),
      isInstalled: activeTools.formulas
    },
    {
      id: 'integrals',
      name: t(lang, 'dlc_integrals_name'),
      desc: t(lang, 'dlc_integrals_desc'),
      isInstalled: activeTools.integrals
    },
    {
      id: 'converter',
      name: t(lang, 'dlc_converter_name'),
      desc: t(lang, 'dlc_converter_desc'),
      isInstalled: activeTools.converter
    },
    {
      id: 'worldClock',
      name: t(lang, 'dlc_worldClock_name'),
      desc: t(lang, 'dlc_worldClock_desc'),
      isInstalled: activeTools.worldClock
    },
    {
      id: 'devTools',
      name: t(lang, 'dlc_devTools_name'),
      desc: t(lang, 'dlc_devTools_desc'),
      isInstalled: activeTools.devTools
    },
    {
      id: 'autoclicker',
      name: t(lang, 'dlc_autoclicker_name') || 'AutoClicker',
      desc: t(lang, 'dlc_autoclicker_desc'),
      isInstalled: activeTools.autoclicker
    },
    {
      id: 'humanTyper',
      name: 'Human Typer',
      desc: t(lang, 'dlcDescHumanTyper'),
      isInstalled: activeTools.humanTyper
    },
    {
      id: 'superHumanizer',
      name: 'Super Humanizer',
      desc: t(lang, 'dlcDescSuperHumanizer'),
      isInstalled: activeTools.superHumanizer
    },
    {
      id: 'creatorStudio',
      name: 'TesseraDesk Creator Studio',
      desc: t(lang, 'dlcDescCreatorStudio'),
      isInstalled: activeTools.creatorStudio
    },
    {
      id: 'videoToGif',
      name: t(lang, 'dlc_videoToGif_name'),
      desc: t(lang, 'dlc_videoToGif_desc'),
      isInstalled: activeTools.videoToGif
    }
  ];

  if (extendedMode) {
    dlcs.push({
      id: 'numismatics',
      name: t(lang, 'dlc_numismatics_name'),
      desc: t(lang, 'dlc_numismatics_desc'),
      isInstalled: activeTools.numismatics
    });
    dlcs.push({
      id: 'wallpaper',
      name: t(lang, 'dlc_wallpaper_name'),
      desc: t(lang, 'dlc_wallpaper_desc'),
      isInstalled: activeTools.wallpaper
    });
  }

  const installDlc = (id: string) => {
    updateSettings({ activeTools: { ...activeToolsRef.current, [id]: true } });
  };

  const handleRemoveDlc = async (dlcId: keyof typeof activeTools) => {
    if (await modal.confirm(t(lang, 'confirmRemoveDlc'))) {
      updateSettings({ activeTools: { ...activeToolsRef.current, [dlcId]: false } });
    }
  };

  const handleInstallRemote = async (item: DlcCatalogItem) => {
    if (!window.electronAPI?.installDlcFromUrl || busyRemoteIds.has(item.id)) return;
    setBusyRemoteIds(prev => new Set(prev).add(item.id));
    setRemoteActionError(null);
    try {
      const res = await window.electronAPI.installDlcFromUrl(item.downloadUrl, item.sha256);
      if (!res.success) {
        setRemoteActionError(res.error || 'Installation failed');
      } else {
        onPluginsChange?.();
        if (window.electronAPI?.getPlugins) {
          const updated = await window.electronAPI.getPlugins();
          setPlugins(Array.isArray(updated) ? updated : []);
        }
      }
    } catch (err) {
      setRemoteActionError(err instanceof Error ? err.message : 'Installation failed');
    } finally {
      setBusyRemoteIds(prev => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleUninstallPlugin = async (plugin: PluginManifest) => {
    if (!window.electronAPI?.uninstallPlugin || busyRemoteIds.has(plugin.id)) return;
    setBusyRemoteIds(prev => new Set(prev).add(plugin.id));
    try {
      if (!(await modal.confirm(t(lang, 'confirmRemoveDlc')))) return;
      setRemoteActionError(null);
      const res = await window.electronAPI.uninstallPlugin(plugin.folderName);
      if (!res.success) {
        setRemoteActionError(res.error || 'Uninstall failed');
      } else {
        onPluginsChange?.();
        if (window.electronAPI?.getPlugins) {
          const updated = await window.electronAPI.getPlugins();
          setPlugins(Array.isArray(updated) ? updated : []);
        }
      }
    } catch (err) {
      setRemoteActionError(err instanceof Error ? err.message : 'Uninstall failed');
    } finally {
      setBusyRemoteIds(prev => {
        const next = new Set(prev);
        next.delete(plugin.id);
        return next;
      });
    }
  };

  const handleSetWallpaper = async () => {
    if (!window.electronAPI?.setWallpaperTarget || settingWallpaper) return;
    setSettingWallpaper(true);
    setWallpaperError(null);
    try {
      updateSettings({ wallpaperDisplayId: selectedDisplayId ?? null });
      await window.electronAPI.setWallpaperEnabled?.(true);
      const res = await window.electronAPI.setWallpaperTarget(
        'wallpaper',
        selectedDisplayId,
        true,
      );
      if (!res.success) {
        setWallpaperError(res.error || t(lang, 'wallpaperUnsupported'));
      }
    } catch (err) {
      setWallpaperError(err instanceof Error ? err.message : t(lang, 'wallpaperUnsupported'));
    } finally {
      setSettingWallpaper(false);
    }
  };

  const handleClearWallpaper = async () => {
    setWallpaperError(null);
    await window.electronAPI?.clearWallpaper?.();
  };

  return (
    <div className="settings-section" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '10px' }}>
        <button
          type="button"
          className={`action-btn ${subTab === 'builtin' ? 'active' : ''}`}
          onClick={() => setSubTab('builtin')}
          style={{ padding: '6px 12px', fontSize: '0.88em', display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Package size={15} />
          <span>{t(lang, 'dlcTabBuiltin')}</span>
        </button>
        <button
          type="button"
          className={`action-btn ${subTab === 'github' ? 'active' : ''}`}
          onClick={() => setSubTab('github')}
          style={{ padding: '6px 12px', fontSize: '0.88em', display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Store size={15} />
          <span>{t(lang, 'dlcTabGithub')}</span>
          {updateCount > 0 && (
            <span
              data-testid="dlc-update-badge"
              style={{
                background: 'var(--accent)',
                color: 'var(--on-accent)',
                borderRadius: '999px',
                padding: '1px 6px',
                fontSize: '0.75em',
                fontWeight: 'bold',
                lineHeight: 1.3,
              }}
            >
              {updateCount}
            </span>
          )}
        </button>
      </div>

      {subTab === 'builtin' ? (
        <>
          <p style={{ marginTop: 0, fontSize: '0.9em', color: 'var(--text-secondary)' }}>{t(lang, 'dlcInfo')}</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {dlcs.map(item => (
              <div key={item.id} style={{
                background: 'var(--bg-card)',
                padding: '15px',
                borderRadius: '8px',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Package size={20} color="var(--accent)" />
                  <div style={{ fontWeight: 'bold', fontSize: '1.05em' }}>{item.name}</div>
                </div>
                <p style={{ margin: 0, fontSize: '0.85em', color: 'var(--text-muted)', lineHeight: 1.4 }}>{item.desc}</p>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px' }}>
                  <div>
                    {item.isInstalled && (
                      <span style={{ fontSize: '0.85em', color: '#4caf50', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <CheckCircle size={14} /> {t(lang, 'installed')}
                      </span>
                    )}
                  </div>
                  <div>
                    {item.isInstalled ? (
                      <button className="action-btn outline-danger" onClick={() => handleRemoveDlc(item.id as keyof typeof activeTools)} style={{ padding: '4px 10px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Trash2 size={14} /> {t(lang, 'remove')}
                      </button>
                    ) : (
                      <button className="action-btn active" onClick={() => installDlc(item.id)} style={{ padding: '4px 10px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <DownloadCloud size={14} /> {t(lang, 'install')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {extendedMode && activeTools.wallpaper && (
            <div
              data-testid="wallpaper-control-card"
              style={{
                background: 'var(--bg-card)',
                padding: '15px',
                borderRadius: '8px',
                border: '1px solid var(--accent)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 'bold' }}>
                  <Monitor size={18} color="var(--accent)" />
                  <span>{t(lang, 'dlc_wallpaper_name')}</span>
                </div>
                {wallpaperStatus?.active && (
                  <span
                    style={{
                      fontSize: '0.78em',
                      fontWeight: 'bold',
                      color: '#4caf50',
                      background: 'rgba(76, 175, 80, 0.14)',
                      padding: '2px 8px',
                      borderRadius: '999px',
                    }}
                  >
                    {t(lang, 'wallpaperActiveBadge')}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.82em', color: 'var(--text-secondary)' }}>
                  <span>{t(lang, 'wallpaperSelectDisplay')}</span>
                  <select
                    aria-label={t(lang, 'wallpaperSelectDisplay')}
                    value={selectedDisplayId ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value ? Number(e.target.value) : undefined;
                      setSelectedDisplayId(nextId);
                      updateSettings({ wallpaperDisplayId: nextId ?? null });
                    }}
                    style={{
                      background: 'var(--bg-modal)',
                      color: 'var(--text-main)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '6px',
                      padding: '6px 8px',
                    }}
                  >
                    {displays.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label || `Display ${d.id}`}{d.isPrimary ? ' (Primary)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84em', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(wallpaperAutoRestore)}
                    onChange={(e) => updateSettings({ wallpaperAutoRestore: e.target.checked })}
                  />
                  <span>{t(lang, 'wallpaperAutoRestore')}</span>
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="action-btn active"
                    disabled={settingWallpaper}
                    onClick={() => void handleSetWallpaper()}
                    style={{ padding: '5px 12px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Monitor size={14} />
                    <span>{t(lang, 'wallpaperSetBtn')}</span>
                  </button>
                  <button
                    type="button"
                    className="action-btn outline-danger"
                    onClick={() => void handleClearWallpaper()}
                    style={{ padding: '5px 12px', fontSize: '0.85em' }}
                  >
                    {t(lang, 'wallpaperClearBtn')}
                  </button>
                </div>
              </div>

              {wallpaperError && (
                <div style={{ fontSize: '0.82em', color: '#ff5252' }}>{wallpaperError}</div>
              )}
            </div>
          )}
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.9em', color: 'var(--text-secondary)' }}>
              {t(lang, 'dlcTabGithub')}
            </span>
            <button
              type="button"
              className="action-btn"
              onClick={() => void loadStoreData()}
              disabled={catalogLoading}
              style={{ padding: '5px 10px', fontSize: '0.84em', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <RefreshCw size={14} />
              <span>{t(lang, 'dlcRefreshCatalog')}</span>
            </button>
          </div>

          {remoteActionError && (
            <div style={{ fontSize: '0.85em', color: '#ff5252' }}>{remoteActionError}</div>
          )}

          {catalogLoading ? (
            <div style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>{t(lang, 'dlcCatalogLoading')}</div>
          ) : catalogError ? (
            <div style={{ fontSize: '0.9em', color: '#ff5252' }}>{catalogError}</div>
          ) : catalog.length === 0 ? (
            <div style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>{t(lang, 'dlcNoRemoteDlcs')}</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {catalog.map((item) => {
                const installedPlugin = plugins.find(p => p.id === item.id);
                const hasUpdate = Boolean(
                  installedPlugin &&
                  installedPlugin.version &&
                  compareSemver(item.version, installedPlugin.version) > 0,
                );
                const displayName = lang === 'ru' && item.nameRu ? item.nameRu : item.name;
                const displayDesc = lang === 'ru' && item.descriptionRu ? item.descriptionRu : item.description;
                const isBusy = busyRemoteIds.has(item.id);
                const isIncompatible = Boolean(
                  item.minAppVersion && compareSemver(item.minAppVersion, CURRENT_VERSION) > 0,
                );

                return (
                  <div
                    key={item.id}
                    style={{
                      background: 'var(--bg-card)',
                      padding: '15px',
                      borderRadius: '8px',
                      border: '1px solid var(--glass-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Package size={20} color="var(--accent)" />
                        <div style={{ fontWeight: 'bold', fontSize: '1.05em' }}>{displayName}</div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {hasUpdate ? (
                          <span
                            style={{
                              fontSize: '0.78em',
                              fontWeight: 'bold',
                              color: 'var(--accent)',
                              background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <ArrowUpCircle size={12} />
                            {t(lang, 'dlcUpdateAvailable')} v{item.version}
                          </span>
                        ) : installedPlugin ? (
                          <span
                            style={{
                              fontSize: '0.78em',
                              fontWeight: 'bold',
                              color: '#4caf50',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <CheckCircle size={12} />
                            {t(lang, 'dlcInstalledVersion')} v{installedPlugin.version || item.version}
                          </span>
                        ) : item.minAppVersion ? (
                          <span style={{ fontSize: '0.78em', color: 'var(--text-muted)' }}>
                            {t(lang, 'dlcRequiresApp')} {item.minAppVersion}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <p style={{ margin: 0, fontSize: '0.85em', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                      {displayDesc}
                    </p>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                      <span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>
                        v{item.version}
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {hasUpdate ? (
                          <>
                            <button
                              type="button"
                              className="action-btn active"
                              disabled={isBusy}
                              onClick={() => void handleInstallRemote(item)}
                              style={{ padding: '4px 10px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '5px' }}
                            >
                              {isBusy ? (
                                <span className="spinner" style={{ width: '12px', height: '12px', border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                              ) : (
                                <ArrowUpCircle size={14} />
                              )}
                              {t(lang, 'dlcUpdateBtn')}
                            </button>
                            {installedPlugin && (
                              <button
                                type="button"
                                className="action-btn outline-danger"
                                disabled={isBusy}
                                onClick={() => void handleUninstallPlugin(installedPlugin)}
                                style={{ padding: '4px 10px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '5px' }}
                              >
                                <Trash2 size={14} /> {t(lang, 'remove')}
                              </button>
                            )}
                          </>
                        ) : installedPlugin ? (
                          <button
                            type="button"
                            className="action-btn outline-danger"
                            disabled={isBusy}
                            onClick={() => void handleUninstallPlugin(installedPlugin)}
                            style={{ padding: '4px 10px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            {isBusy ? (
                              <span className="spinner" style={{ width: '12px', height: '12px', border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                            ) : (
                              <Trash2 size={14} />
                            )}
                            {t(lang, 'remove')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="action-btn active"
                            disabled={isBusy || isIncompatible}
                            title={isIncompatible ? `${t(lang, 'dlcRequiresApp')} ${item.minAppVersion}` : undefined}
                            onClick={() => void handleInstallRemote(item)}
                            style={{ padding: '4px 10px', fontSize: '0.85em', display: 'flex', alignItems: 'center', gap: '5px' }}
                          >
                            {isBusy ? (
                              <span className="spinner" style={{ width: '12px', height: '12px', border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                            ) : (
                              <DownloadCloud size={14} />
                            )}
                            {t(lang, 'dlcInstallFromGithub')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SettingsDLCTab;
