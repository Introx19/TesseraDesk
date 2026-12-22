import React from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { DownloadCloud, Package, Info } from 'lucide-react';
import { useModal } from '../../contexts/ModalContext';
import { t, type Lang } from '../../i18n/texts';
import { createBackup, parseBackup, applyBackup, MAX_BACKUP_FILE_CHARS, type BackupErrorCode } from '../../utils/backup';
import { saveTextFile } from '../../utils/saveFile';
import { CURRENT_VERSION } from '../../utils/whatsNew';

const PARSE_ERROR_KEYS = {
  too_big: 'backupErrTooBig',
  not_json: 'backupErrNotJson',
  bad_format: 'backupErrFormat',
  empty: 'backupErrEmpty',
} as const satisfies Record<BackupErrorCode, string>;

const SettingsDataTab: React.FC = () => {
  const { language } = useSettings();
  const modal = useModal();
  const tr = (key: Parameters<typeof t>[1]) => t(language as Lang, key);

  const handleExportData = async () => {
    const backup = createBackup(localStorage, CURRENT_VERSION);
    const date = new Date().toISOString().split('T')[0];
    const result = await saveTextFile(`tesseradesk-backup-${date}.json`, JSON.stringify(backup, null, 2));
    // Если пользователь закрыл окно сохранения, ничего не сообщаем
    if (result === 'saved') {
      window.electronAPI?.showNotification(tr('backupNotifyTitle'), tr('backupSavedMsg'));
    }
  };

  const showError = (message: string) => modal.confirm({ message, hideCancel: true });

  const handleImportData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file: File | undefined = input.files?.[0];
      if (!file) return;
      if (file.size > MAX_BACKUP_FILE_CHARS) {
        await showError(tr('backupErrTooBig'));
        return;
      }

      let text: string;
      try {
        text = await file.text();
      } catch {
        await showError(tr('backupErrRead'));
        return;
      }

      // Сначала полностью проверяем файл и только потом спрашиваем подтверждение и пишем
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        await showError(tr(PARSE_ERROR_KEYS[parsed.error]));
        return;
      }

      const itemCount = Object.keys(parsed.data).length;
      const details = [`${tr('backupItemsCount')} ${itemCount}`];
      if (parsed.skipped.length > 0) details.push(`${tr('backupSkippedCount')} ${parsed.skipped.length}`);

      const confirmed = await modal.confirm(`${tr('backupConfirmRestore')}\n\n${details.join('\n')}`);
      if (!confirmed) return;

      const applied = applyBackup(localStorage, parsed.data);
      if (!applied.ok) {
        await showError(tr('backupErrStorage'));
        return;
      }

      await modal.confirm({ message: tr('backupRestoredMsg'), hideCancel: true });
      // Перезапускаем приложение целиком: открытые отдельные окна держат старое состояние
      // и могли бы перезаписать восстановленные данные
      if (window.electronAPI?.relaunchApp) window.electronAPI.relaunchApp();
      else window.location.reload();
    };
    input.click();
  };

  return (
    <div className="settings-section" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
      <p style={{marginTop: 0, fontSize: '0.9em', color: 'var(--text-secondary)'}}>
        {tr('backupDesc')}
      </p>
      <p style={{ margin: 0, fontSize: '0.85em', color: 'var(--text-muted)' }}>
        {tr('backupSecretsNote')}
      </p>

      <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
        <button className="action-btn" onClick={handleExportData} style={{ flex: 1, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <DownloadCloud size={18} /> {tr('backupExportBtn')}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginTop: '10px' }}>
        <button className="action-btn outline" onClick={handleImportData} style={{ flex: 1, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <Package size={18} /> {tr('backupRestoreBtn')}
        </button>
      </div>
      
      <div style={{ marginTop: '30px', padding: '15px', background: 'var(--hover-bg)', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
        <h4 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Info size={16} /> {tr('backupCloudTitle')}
        </h4>
        <p style={{ margin: 0, fontSize: '0.85em', color: 'var(--text-muted)' }}>
          {tr('backupCloudDesc')}
        </p>
      </div>
    </div>
  );
};

export default SettingsDataTab;
