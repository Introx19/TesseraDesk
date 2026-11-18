import { Globe } from 'lucide-react';
import { t } from '../../../i18n/texts';
import type { ResponseStatusMeta, SuperHumanizerLang } from './superHumanizerHelpers';

interface SuperHumanizerStatusBadgesProps {
  meta: ResponseStatusMeta | null;
  activeLang: SuperHumanizerLang;
}

export const SuperHumanizerStatusBadges = ({ meta, activeLang }: SuperHumanizerStatusBadgesProps) => {
  if (!meta || (!meta.usedModel && !meta.fallbackUsed && !meta.usedWebSearch)) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
      {meta.usedModel && (
        <span
          data-testid="used-model-badge"
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--text-muted)',
            background: 'var(--bg-main)',
            border: '1px solid var(--glass-border)',
            borderRadius: '6px',
            padding: '2px 8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          {t(activeLang, 'shUsedModelBadge')} <strong style={{ color: 'var(--text-main)' }}>{meta.usedModel}</strong>
        </span>
      )}
      {meta.fallbackUsed && (
        <span
          data-testid="fallback-used-badge"
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: '#ff9944',
            background: 'rgba(255,153,68,0.12)',
            border: '1px solid rgba(255,153,68,0.3)',
            borderRadius: '6px',
            padding: '2px 8px',
          }}
        >
          {t(activeLang, 'shFallbackUsed')}
        </span>
      )}
      {meta.usedWebSearch && (
        <span
          data-testid="web-search-used-badge"
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--accent)',
            background: 'var(--bg-main)',
            border: '1px solid var(--glass-border)',
            borderRadius: '6px',
            padding: '2px 8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <Globe size={11} /> {t(activeLang, 'shWebSearchUsed')}
        </span>
      )}
    </div>
  );
};
