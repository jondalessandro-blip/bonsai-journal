const dismissalChangedEvent = "bonsai:notification-off-dismissal-changed";

export function notificationOffDismissalKey(userId: string): string {
  return `bonsai:notification-off-dismissed:${userId}`;
}

export function hasDismissedNotificationOffBanner(userId: string): boolean {
  try {
    return localStorage.getItem(notificationOffDismissalKey(userId)) === "true";
  } catch {
    return false;
  }
}

function updateDismissal(userId: string, dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(notificationOffDismissalKey(userId), "true");
    } else {
      localStorage.removeItem(notificationOffDismissalKey(userId));
    }
  } catch {
    // The banner still updates in this session if storage is unavailable.
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(dismissalChangedEvent));
  }
}

export function dismissNotificationOffBanner(userId: string): void {
  updateDismissal(userId, true);
}

export function clearNotificationOffDismissal(userId: string): void {
  updateDismissal(userId, false);
}

export function subscribeToNotificationOffDismissal(
  listener: () => void,
): () => void {
  window.addEventListener(dismissalChangedEvent, listener);
  return () => window.removeEventListener(dismissalChangedEvent, listener);
}
