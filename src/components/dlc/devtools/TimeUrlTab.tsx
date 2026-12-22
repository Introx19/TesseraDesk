import { useMemo } from 'react';
import { Check, Copy } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import { parseTimeInput, parseUrlInput } from './devtoolsHelpers';

interface TimeUrlTabProps {
  language: Lang;
  isSm: boolean;
  timeInput: string;
  setTimeInput: (val: string) => void;
  urlInput: string;
  setUrlInput: (val: string) => void;
  copiedKey: string;
  onCopy: (text: string, key?: string) => void;
}

export default function TimeUrlTab({
  language,
  isSm,
  timeInput,
  setTimeInput,
  urlInput,
  setUrlInput,
  copiedKey,
  onCopy,
}: TimeUrlTabProps) {
  const timeOutput = useMemo(() => parseTimeInput(timeInput), [timeInput]);
  const parsedUrl = useMemo(() => parseUrlInput(urlInput), [urlInput]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Unix Timestamp Converter */}
      <div
        style={{
          background: 'var(--bg-card)',
          padding: '16px',
          borderRadius: '8px',
          border: '1px solid var(--glass-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>{t(language, 'dtUnixTitle')}</h3>
          <button
            className="btn"
            onClick={() => setTimeInput(Math.floor(Date.now() / 1000).toString())}
            style={{ fontSize: '0.85em', padding: '4px 10px' }}
          >
            {t(language, 'dtUnixNow')}
          </button>
        </div>

        <input
          className="task-input"
          placeholder={t(language, 'dtUnixPlaceholder')}
          value={timeInput}
          onChange={(e) => setTimeInput(e.target.value)}
          style={{ fontFamily: 'monospace' }}
        />

        {timeOutput && (
          timeOutput.error ? (
            <div
              className="selectable"
              style={{
                color: 'var(--status-danger)',
                fontSize: '0.9em',
                padding: '8px',
                background: 'var(--status-danger-bg)',
                borderRadius: '6px',
              }}
            >
              {timeOutput.error}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: isSm ? '1fr' : '1fr 1fr', gap: '10px' }}>
              {[
                { label: t(language, 'dtLocalTime'), val: timeOutput.local, id: 'time-local' },
                { label: t(language, 'dtUtcIso'), val: timeOutput.iso, id: 'time-iso' },
                { label: t(language, 'dtUnixSec'), val: timeOutput.sec, id: 'time-sec' },
                { label: t(language, 'dtUnixMs'), val: timeOutput.ms, id: 'time-ms' },
              ].map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'var(--bg-main)',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--glass-border)',
                  }}
                >
                  <div
                    style={{
                      minWidth: '85px',
                      fontSize: '0.85em',
                      color: 'var(--text-muted)',
                      fontWeight: 500,
                    }}
                  >
                    {item.label}:
                  </div>
                  <div
                    className="selectable"
                    style={{
                      flex: 1,
                      fontFamily: 'monospace',
                      fontSize: '0.85em',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.val}
                  </div>
                  <button
                    className="icon-btn"
                    onClick={() => onCopy(item.val, item.id)}
                    title={t(language, 'copy')}
                    aria-label={t(language, 'copy')}
                  >
                    {copiedKey === item.id ? <Check size={14} color="var(--accent)" /> : <Copy size={14} />}
                  </button>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* URL Parser */}
      <div
        style={{
          background: 'var(--bg-card)',
          padding: '16px',
          borderRadius: '8px',
          border: '1px solid var(--glass-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>{t(language, 'dtUrlParserTitle')}</h3>
        <input
          className="task-input"
          placeholder={t(language, 'dtUrlPlaceholder')}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          style={{ fontFamily: 'monospace' }}
        />

        {parsedUrl && (
          parsedUrl.error ? (
            <div
              className="selectable"
              style={{
                color: 'var(--status-danger)',
                fontSize: '0.9em',
                padding: '8px',
                background: 'var(--status-danger-bg)',
                borderRadius: '6px',
              }}
            >
              {parsedUrl.error}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: isSm ? '1fr' : '1fr 1fr', gap: '10px' }}>
                {[
                  { label: t(language, 'dtProtocol'), val: parsedUrl.protocol, id: 'url-proto' },
                  { label: t(language, 'dtHost'), val: parsedUrl.host, id: 'url-host' },
                  { label: t(language, 'dtPathname'), val: parsedUrl.pathname, id: 'url-path' },
                  { label: t(language, 'dtHash'), val: parsedUrl.hash || '', id: 'url-hash' },
                ].map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'var(--bg-main)',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                    }}
                  >
                    <div
                      style={{
                        minWidth: '70px',
                        fontSize: '0.85em',
                        color: 'var(--text-muted)',
                        fontWeight: 500,
                      }}
                    >
                      {item.label}:
                    </div>
                    <div
                      className="selectable"
                      style={{
                        flex: 1,
                        fontFamily: 'monospace',
                        fontSize: '0.85em',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.val || '-'}
                    </div>
                    <button
                      className="icon-btn"
                      onClick={() => onCopy(item.val, item.id)}
                      title={t(language, 'copy')}
                      aria-label={t(language, 'copy')}
                    >
                      {copiedKey === item.id ? <Check size={14} color="var(--accent)" /> : <Copy size={14} />}
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <div style={{ fontSize: '0.9em', fontWeight: 600, marginBottom: '6px' }}>
                  {t(language, 'dtSearchParams')} ({parsedUrl.searchParams.length})
                </div>
                {parsedUrl.searchParams.length > 0 ? (
                  <div
                    style={{
                      maxHeight: '200px',
                      overflowY: 'auto',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '6px',
                    }}
                  >
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '0.85em',
                        fontFamily: 'monospace',
                      }}
                    >
                      <thead>
                        <tr
                          style={{
                            background: 'rgba(0,0,0,0.2)',
                            borderBottom: '1px solid var(--glass-border)',
                            textAlign: 'left',
                          }}
                        >
                          <th style={{ padding: '8px 12px' }}>{t(language, 'dtParamKey')}</th>
                          <th style={{ padding: '8px 12px' }}>{t(language, 'dtParamValue')}</th>
                          <th style={{ padding: '8px 12px', width: '40px' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedUrl.searchParams.map((p, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                            <td
                              className="selectable"
                              style={{ padding: '8px 12px', color: 'var(--accent)', fontWeight: 'bold' }}
                            >
                              {p.key}
                            </td>
                            <td className="selectable" style={{ padding: '8px 12px', wordBreak: 'break-all' }}>
                              {p.value}
                            </td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                              <button
                                className="icon-btn"
                                onClick={() => onCopy(p.value, `param-val-${idx}`)}
                                title={t(language, 'copy')}
                                aria-label={t(language, 'copy')}
                              >
                                {copiedKey === `param-val-${idx}` ? (
                                  <Check size={14} color="var(--accent)" />
                                ) : (
                                  <Copy size={14} />
                                )}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.85em', fontStyle: 'italic' }}>
                    {t(language, 'dtNoSearchParams')}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
