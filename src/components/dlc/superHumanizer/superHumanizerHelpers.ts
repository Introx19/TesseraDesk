export const MAX_SAFE_WORDS = 3000;
export const SH_VERSION = '1.0.0';
export const EULA_KEY = 'sh_eula_accepted';

export type SuperHumanizerLang = 'ru' | 'en';

export interface ResponseStatusMeta {
  usedModel?: string;
  usedWebSearch?: boolean;
  fallbackUsed?: boolean;
}

export const STYLES_LIST = [
  { name: 'Stealth', key: 'shStyleStealth' as const },
  { name: 'Casual', key: 'shStyleCasual' as const },
  { name: 'Professional', key: 'shProfessional' as const },
  { name: 'Academic', key: 'shStyleAcademic' as const },
  { name: 'Gen Z Slang', key: 'shGenZSlang' as const },
  { name: 'Storyteller', key: 'shStoryteller' as const },
];

export const wordCount = (str: string): number => (str.trim() ? str.trim().split(/\s+/).length : 0);
