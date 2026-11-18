import { useEffect, useState } from 'react';
import { X, Bell } from 'lucide-react';
import type { NotificationPayload } from '../types/global';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';

function readInitialParam(name: string, fallback: string): string {
  const params = new URLSearchParams(window.location.hash.split('?')[1]);
  return decodeURIComponent(params.get(name) || fallback);
}

export default function NotificationPopup() {
  const { language } = useSettings();
  const [title, setTitle] = useState(() => readInitialParam('title', t(language as Lang, 'notificationTitle')));
  const [body, setBody] = useState(() => readInitialParam('body', ''));
  const [image, setImage] = useState('');

  useEffect(() => {
    let cleanupFn: (() => void) | undefined;
    if (window.electronAPI && window.electronAPI.onNotificationData) {
      cleanupFn = window.electronAPI.onNotificationData((data: NotificationPayload) => {
        if (data.title) setTitle(data.title);
        if (data.body) setBody(data.body);
        if (data.image) setImage(data.image);
      });
      window.electronAPI.requestNotificationData?.();
    }
    return () => {
      if (cleanupFn) cleanupFn();
    };
  }, []);

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100vh', 
      margin: '0',
      boxSizing: 'border-box',
      border: '1px solid var(--accent)',
      backgroundColor: 'var(--bg-main)',
      backdropFilter: 'blur(10px)',
      boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
      overflow: 'hidden',
      padding: '15px',
      borderRadius: '8px'
    }}>
       <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent)', fontWeight: 'bold' }}>
             <Bell size={16} />
             <span style={{ fontSize: '1rem' }}>{title}</span>
          </div>
          <button
            className="win-btn close"
            onClick={() => window.electronAPI?.windowClose()}
            style={{ padding: '4px', margin: '-5px', cursor: 'pointer' }}
            title={t(language as Lang, 'close')}
            aria-label={t(language as Lang, 'close')}
          >
             <X size={14} />
          </button>
       </div>
       <div 
         onClick={() => {
           if (image && window.electronAPI) {
             window.electronAPI.openPaintWithImage(image);
             window.electronAPI.windowClose();
           }
         }}
         style={{ 
           flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-main)', fontSize: '0.9em', lineHeight: '1.4',
           cursor: image ? 'pointer' : 'default'
         }}
       >
          {body}
          {image && (
             <div style={{ marginTop: '10px', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
                <img src={image} alt={t(language as Lang, 'notificationMedia')} style={{ width: '100%', maxHeight: '100px', objectFit: 'cover', display: 'block' }} />
             </div>
          )}
          {image && (
            <div style={{ marginTop: '6px', fontSize: '0.75em', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.7 }}>
              {t(language as Lang, 'notificationClickToOpenEditor')}
            </div>
          )}
       </div>
    </div>
  );
}
