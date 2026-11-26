export const CURRENT_VERSION = '1.9.1';

export const checkWhatsNew = (): boolean => {
  if (import.meta.env.DEV && import.meta.env.MODE !== 'test' && !sessionStorage.getItem('whatsNewDevShown')) {
    sessionStorage.setItem('whatsNewDevShown', '1');
    localStorage.setItem('lastSeenVersion', CURRENT_VERSION);
    return true;
  }
  const lastSeen = localStorage.getItem('lastSeenVersion');
  if (lastSeen !== CURRENT_VERSION) {
    localStorage.setItem('lastSeenVersion', CURRENT_VERSION);
    return true;
  }
  return false;
};
