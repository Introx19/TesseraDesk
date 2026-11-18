import { Check, RefreshCw, XCircle } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import { getErrorMessage } from './devtoolsHelpers';

interface PortKillerTabProps {
  language: Lang;
  portInput: string;
  setPortInput: (val: string) => void;
  portStatus: { success: boolean; msg: string } | null;
  setPortStatus: (val: { success: boolean; msg: string } | null) => void;
}

export default function PortKillerTab({
  language,
  portInput,
  setPortInput,
  portStatus,
  setPortStatus,
}: PortKillerTabProps) {
  const killPort = async () => {
    const trimmed = portInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setPortStatus({ success: false, msg: t(language, 'dtPortInvalid') });
      return;
    }
    const p = Number(trimmed);
    if (!Number.isInteger(p) || p < 1 || p > 65535) {
      setPortStatus({ success: false, msg: t(language, 'dtPortInvalid') });
      return;
    }
    if (!window.electronAPI?.killPort) return;
    setPortStatus(null);
    try {
      const res = await window.electronAPI.killPort(p);
      setPortStatus({ success: res.success, msg: res.message });
    } catch (e: unknown) {
      setPortStatus({ success: false, msg: getErrorMessage(e) });
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: '400px' }}>
        <RefreshCw size={48} color="var(--accent)" style={{ marginBottom: '15px' }} />
        <h3>{t(language, 'devTools_portsTitle')}</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9em', marginBottom: '20px' }}>
          {t(language, 'dtPortDesc')}
        </p>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
          <input
            type="number"
            min={1}
            max={65535}
            className="task-input"
            placeholder="3000"
            value={portInput}
            onChange={(e) => setPortInput(e.target.value)}
            style={{ width: '120px', textAlign: 'center', fontSize: '1.2em' }}
            onKeyDown={(e) => e.key === 'Enter' && killPort()}
          />
          <button
            className="btn"
            onClick={killPort}
            style={{ background: 'var(--accent)', color: '#000', fontWeight: 'bold' }}
          >
            {t(language, 'devTools_killPort')}
          </button>
        </div>

        {portStatus && (
          <div
            className="selectable"
            style={{
              marginTop: '20px',
              padding: '15px',
              borderRadius: '8px',
              background: portStatus.success ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)',
              color: portStatus.success ? '#4CAF50' : '#F44336',
              border: `1px solid ${portStatus.success ? '#4CAF50' : '#F44336'}`,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              justifyContent: 'center',
            }}
          >
            {portStatus.success ? <Check size={20} /> : <XCircle size={20} />}
            <span>{portStatus.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
