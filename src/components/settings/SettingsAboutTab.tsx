import React, { useState, useEffect, useRef } from 'react';
import { useSettings, defaultSettings, type SettingsState } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import { useModal } from '../../contexts/ModalContext';
import DonateModal from '../DonateModal';
import RoyalSofaBadge from './RoyalSofaBadge';
import { CURRENT_VERSION } from '../../utils/whatsNew';
import type { UpdateInfo, UpdateProgress } from '../../types/global';

const SettingsAboutTab: React.FC = () => {
  const { extendedMode, activeTools, pinnedTools, updateSettings, language } = useSettings();
  const modal = useModal();
  const secretClicks = useRef(0);
  const lastClickTime = useRef(0);
  const titleFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const [appVersion, setAppVersion] = useState(CURRENT_VERSION);
  const [secretModalOpen, setSecretModalOpen] = useState(false);
  const [secretCode, setSecretCode] = useState('');
  
  useEffect(() => {
    window.electronAPI?.getAppVersion?.().then(v => setAppVersion(v)).catch(() => setAppVersion(CURRENT_VERSION));
    return () => {
      if (titleFlashTimerRef.current) clearTimeout(titleFlashTimerRef.current);
    };
  }, []);
  
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showDonateModal, setShowDonateModal] = useState(false);
  const [showBugModal, setShowBugModal] = useState(false);
  const [bugDescription, setBugDescription] = useState('');
  const [isSendingBug, setIsSendingBug] = useState(false);

  useEffect(() => {
    if (!showAboutModal && !showBugModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showAboutModal) setShowAboutModal(false);
        if (showBugModal) setShowBugModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAboutModal, showBugModal]);

  const [updateMsg, setUpdateMsg] = useState('');
  const [updateError, setUpdateError] = useState('');
  const [downloadProgress, setDownloadProgress] = useState<{percent: number, bytesPerSecond: number} | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (window.electronAPI) {
      const unsub1 = window.electronAPI.onUpdateAvailable(() => {
        setUpdateMsg(t(language as Lang, 'updateFoundClickDownload'));
        setUpdateError('');
        setUpdateAvailable(true);
      });
      const unsub2 = window.electronAPI.onDownloadProgress((progress: UpdateProgress) => {
        setDownloadProgress(progress);
      });
      const unsub3 = window.electronAPI.onUpdateDownloaded(async (info: UpdateInfo) => {
        setUpdateMsg(t(language as Lang, 'updateDownloadedMsg').replace('{version}', info.version ?? ''));
        setDownloadProgress(null);
        setUpdateReady(true);
      });
      const unsub4 = window.electronAPI.onUpdateError((errorStr: string) => {
        setUpdateError(errorStr);
        setUpdateMsg('');
        setDownloadProgress(null);
      });
      return () => {
        unsub1();
        unsub2();
        unsub3();
        unsub4();
      };
    }
  }, [language]);

  const handleCheckUpdates = async () => {
    if (window.electronAPI) {
      setUpdateError('');
      setUpdateMsg(t(language as Lang, 'checkingUpdates'));
      try {
        const res = await window.electronAPI.checkUpdates();
        if (res.status === 'dev') {
          setUpdateMsg(t(language as Lang, 'upToDateApp'));
        } else if (res.status === 'available') {
          setUpdateMsg(t(language as Lang, 'updateVersionAvailable').replace('{version}', res.version ?? ''));
          setUpdateAvailable(true);
        } else if (res.status === 'latest') {
          setUpdateMsg(t(language as Lang, 'upToDateApp'));
        } else {
          setUpdateError(t(language as Lang, 'updateCheckFailed'));
          setUpdateMsg('');
        }
      } catch (err) {
        setUpdateError(err instanceof Error ? err.message : t(language as Lang, 'updateCheckFailed'));
        setUpdateMsg('');
      }
    } else {
       setUpdateMsg(t(language as Lang, 'upToDateApp'));
    }
  };

  const resetAllSettings = async () => {
    if (await modal.confirm(t(language as Lang, 'confirmResetSettings'))) {
      const defaultsWithoutLang: Partial<SettingsState> = { ...defaultSettings };
      delete defaultsWithoutLang.language;
      delete defaultsWithoutLang.superHumanizerLanguage;
      updateSettings(defaultsWithoutLang);
    }
  };

  const exitSecretMode = async () => {
    if (await modal.confirm(t(language as Lang, 'confirmExitSecretMode'))) {
      try {
        await window.electronAPI?.clearWallpaper?.();
        await window.electronAPI?.setWallpaperEnabled?.(false);
      } catch {
        /* continue disabling secret mode */
      }
      updateSettings({
        extendedMode: false,
        wallpaperAutoRestore: false,
        activeTools: {
          ...activeTools,
          numismatics: false,
          wallpaper: false,
        },
        pinnedTools: {
          ...pinnedTools,
          numismatics: false,
        },
      });
    }
  };

  const closeSecretModal = () => {
    setSecretModalOpen(false);
    setSecretCode('');
  };

  const submitSecretCode = () => {
    if (secretCode.trim() === 'CREATE19') {
      updateSettings({ extendedMode: true });
      closeSecretModal();

      modal.confirm({
        title: t(language as Lang, 'secretModeActivatedTitle'),
        message: t(language as Lang, 'secretModeActivatedMsg'),
        hideCancel: true,
        okText: t(language as Lang, 'timerOk')
      });
    } else {
      closeSecretModal();
    }
  };

  return (
    <div className="settings-section">
      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <h2 
          style={{ marginBottom: '5px', border: 'none', padding: 0, cursor: 'pointer', userSelect: 'none' }}
          onClick={(e) => {
            if (extendedMode) return;
            const now = Date.now();
            if (now - lastClickTime.current > 1000) {
              secretClicks.current = 1;
            } else {
              secretClicks.current += 1;
            }
            lastClickTime.current = now;

            if (secretClicks.current >= 7) {
              setSecretModalOpen(true);
              secretClicks.current = 0;
            }
            
            // Small visual feedback
            const target = e.currentTarget;
            target.style.color = 'var(--accent)';
            if (titleFlashTimerRef.current) clearTimeout(titleFlashTimerRef.current);
            titleFlashTimerRef.current = setTimeout(() => {
              titleFlashTimerRef.current = null;
              target.style.color = '';
            }, 100);
          }}
        >
          TesseraDesk
        </h2>
        <div style={{ color: 'var(--text-muted)' }}>{t(language as Lang, 'currentVersion')} {appVersion}</div>
      </div>
      
      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button 
          className="action-btn outline" 
          style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1em' }}
          onClick={() => setShowAboutModal(true)}
        >
          📝 {t(language as Lang, 'aboutUsBtn')}
        </button>
        
        <button 
          className="action-btn outline" 
          style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1em' }}
          onClick={() => setShowBugModal(true)}
        >
          🐛 {t(language as Lang, 'reportBugBtn')}
        </button>
        
        <button 
          className="action-btn active" 
          style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1em', background: 'linear-gradient(45deg, #ff6b6b, #ff8e53)', border: 'none', color: '#fff' }}
          onClick={() => setShowDonateModal(true)}
        >
          ☕ {t(language as Lang, 'donateBtn')}
        </button>
      </div>
      

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px', width: '100%' }}>
        <div style={{ width: '100%', maxWidth: '400px', textAlign: 'center' }}>
          {updateMsg && <div style={{ color: 'var(--accent)', fontSize: '0.95em', marginBottom: 10, fontWeight: 'bold' }}>{updateMsg}</div>}
          {updateError && (
            <div style={{ color: '#ffaaaa', background: 'rgba(255, 50, 50, 0.1)', border: '1px solid #ff4444', padding: '12px', borderRadius: '8px', fontSize: '0.9em', marginBottom: '10px', textAlign: 'left' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '1.2em' }}>⚠️</span> 
                {t(language as Lang, 'updateErrorTitle')}
              </div>
              <div style={{ wordBreak: 'break-word', opacity: 0.9, maxHeight: '80px', overflowY: 'auto', marginBottom: '8px', fontSize: '0.85em', fontFamily: 'monospace' }}>
                {updateError}
              </div>
              <div style={{ fontSize: '0.85em', opacity: 0.9 }}>
                {t(language as Lang, 'updateManualHint')}
              </div>
              <button 
                className="btn outline" 
                style={{ marginTop: '10px', width: '100%', borderColor: '#ff4444', color: '#ffaaaa' }}
                onClick={() => window.electronAPI?.openExternal('https://github.com/Introx19/TesseraDesk/releases/latest')}
              >
                {t(language as Lang, 'downloadFromGithub')}
              </button>
            </div>
          )}
          {downloadProgress && !updateError && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ 
                width: '100%', 
                background: 'rgba(0,0,0,0.3)', 
                border: '2px solid var(--accent)', 
                height: 24, 
                borderRadius: 4, 
                overflow: 'hidden',
                position: 'relative',
                boxShadow: '0 0 10px rgba(0,0,0,0.5)'
              }}>
                <div style={{ 
                  width: `${downloadProgress.percent}%`, 
                  background: 'var(--accent)', 
                  height: '100%',
                  transition: 'width 0.2s ease',
                  backgroundImage: 'linear-gradient(45deg, rgba(255,255,255,.15) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.15) 50%, rgba(255,255,255,.15) 75%, transparent 75%, transparent)',
                  backgroundSize: '1rem 1rem',
                  animation: 'progress-stripes 1s linear infinite'
                }}></div>
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontWeight: 'bold',
                  fontSize: '0.85em',
                  textShadow: '0 1px 2px rgba(0,0,0,0.8)'
                }}>
                  {Math.round(downloadProgress.percent)}%
                </div>
              </div>
              <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', marginTop: 8, fontFamily: 'monospace' }}>
                {(downloadProgress.bytesPerSecond / 1024 / 1024).toFixed(2)} {t(language as Lang, 'unitMbPerSec')}
              </div>
            </div>
          )}
        </div>
        
        <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
          {updateReady ? (
            <button className="action-btn active" onClick={() => window.electronAPI?.installUpdate()}>{t(language as Lang, 'restartAndInstall')}</button>
          ) : updateAvailable && !downloadProgress ? (
            <button className="action-btn active" onClick={() => { window.electronAPI?.downloadUpdate(); setUpdateMsg(t(language as Lang, 'downloadingUpdate')); setUpdateAvailable(false); }}>{t(language as Lang, 'downloadUpdateBtn')}</button>
          ) : (
            <button className="action-btn active" onClick={handleCheckUpdates}>{t(language as Lang, 'checkUpdates')}</button>
          )}
          <button className="action-btn outline" onClick={() => window.dispatchEvent(new Event('trigger-onboarding'))}>{t(language as Lang, 'launchTutorial')}</button>
        </div>
      </div>
      
      <div style={{ marginTop: '30px', borderTop: '1px solid var(--glass-border)', paddingTop: '15px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button className="action-btn outline-danger" onClick={resetAllSettings}>
          {t(language as Lang, 'resetSettingsBtn')}
        </button>
        {extendedMode && (
          <button className="action-btn outline-danger" onClick={() => void exitSecretMode()}>
            {t(language as Lang, 'exitSecretModeBtn')}
          </button>
        )}
      </div>

      {secretModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={closeSecretModal}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              closeSecretModal();
            }
          }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(5px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)', padding: '20px', borderRadius: '12px', border: '1px solid var(--glass-border)',
              width: '300px', display: 'flex', flexDirection: 'column', gap: '15px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
            }}
          >
            <h3 style={{margin: 0}}>{t(language as Lang, 'secretModeTitle')}</h3>
            <p style={{margin: 0, fontSize: '0.9em', color: 'var(--text-muted)'}}>
              {t(language as Lang, 'secretModePrompt')}
            </p>
            <input 
              type="password" 
              autoFocus
              placeholder={t(language as Lang, 'secretCodePlaceholder')} 
              value={secretCode}
              onChange={e => setSecretCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  submitSecretCode();
                }
              }}
              style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-main)', color: 'var(--text-main)', width: '100%', boxSizing: 'border-box' }}
            />
            <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
              <button className="action-btn" onClick={closeSecretModal}>{t(language as Lang, 'cancel')}</button>
              <button className="action-btn primary" onClick={submitSecretCode}>{t(language as Lang, 'timerOk')}</button>
            </div>
          </div>
        </div>
      )}
      
      {showAboutModal && (
        <div className="modal-overlay" onClick={() => setShowAboutModal(false)}>
          <div className="modal-content" style={{ maxWidth: '420px', maxHeight: '85vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{t(language as Lang, 'aboutUsBtn')}</h3>
            <p style={{ color: 'var(--accent)', fontWeight: 'bold' }}>
              {t(language as Lang, 'aboutThanksMsg')}
            </p>
            <p>{t(language as Lang, 'aboutDesc')}</p>
            <p>{t(language as Lang, 'aboutAmateur')}</p>
            <p style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>{t(language as Lang, 'aboutFeedback')}</p>
            
            <h4 style={{ marginTop: '20px', marginBottom: '10px' }}>🏆 {t(language as Lang, 'hallOfFameTitle')}</h4>
            <RoyalSofaBadge name="Introx" role="Creator & Lead Tester" />
            <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-muted)' }}>
              <li>Antigravity - AI Assistant</li>
              <li>Saharo4ek</li>
              <li>Foxtrot</li>
              <li>Seerbee4</li>
              <li>Endri0</li>
            </ul>
            
            <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn outline" onClick={() => setShowAboutModal(false)}>{t(language as Lang, 'close')}</button>
            </div>
          </div>
        </div>
      )}

      {showBugModal && (
        <div className="modal-overlay" onClick={() => setShowBugModal(false)}>
          <div className="modal-content" style={{ maxWidth: '450px' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              🐛 {t(language as Lang, 'reportBugBtn')}
            </h3>
            
            <textarea 
              value={bugDescription}
              onChange={e => setBugDescription(e.target.value)}
              placeholder={t(language as Lang, 'bugReportPlaceholder')}
              style={{ width: '100%', minHeight: '120px', resize: 'vertical', background: 'var(--hover-bg)', border: '1px solid var(--glass-border)', padding: '10px', borderRadius: '8px', color: 'var(--text-main)', marginBottom: '15px' }}
            />
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn outline" onClick={() => setShowBugModal(false)}>{t(language as Lang, 'cancel')}</button>
              <button 
                className="btn primary" 
                disabled={!bugDescription.trim() || isSendingBug}
                onClick={async () => {
                  if (isSendingBug) return;
                  setIsSendingBug(true);
                  const PROXY_URL = "https://tesseradesk-backend.vercel.app/api/bug-report";
                  const sanitized = bugDescription.replace(/@(everyone|here)/gi, '@\u200b$1');
                  try {
                    const res = await fetch(PROXY_URL, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        content: `**🐛 Bug Report (TesseraDesk)**\n> ${sanitized}`
                      })
                    });
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    setBugDescription('');
                    setShowBugModal(false);
                    void modal.confirm({ message: t(language as Lang, 'bugReportSuccess'), hideCancel: true });
                  } catch (e) {
                    const msg = e instanceof Error ? e.message : String(e);
                    void modal.confirm({ message: t(language as Lang, 'webhookError') + msg, hideCancel: true });
                  } finally {
                    setIsSendingBug(false);
                  }
                }}
              >
                {t(language as Lang, 'sendBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {showDonateModal && <DonateModal onClose={() => setShowDonateModal(false)} />}
    </div>
  );
};

export default SettingsAboutTab;
