export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission || 'default';
}

export async function requestNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return getNotificationPermission();
  }
}

export function sendBrowserNotification(title, body) {
  if (!isNotificationSupported() || getNotificationPermission() !== 'granted') {
    return false;
  }
  try {
    new window.Notification(title, {
      body,
      icon: './icons/icon.svg',
      badge: './icons/icon.svg'
    });
    return true;
  } catch {
    return false;
  }
}

export function formatCurrentHHMM(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
