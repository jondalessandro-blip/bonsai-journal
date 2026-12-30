import { useEffect, useState } from "react";
import { useUser } from "@clerk/react";
import { getNotificationStatus } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  NotificationSettingsDialog,
  supportsPushNotifications,
} from "@/components/NotificationSettingsDialog";
import {
  dismissNotificationOffBanner,
  hasDismissedNotificationOffBanner,
  subscribeToNotificationOffDismissal,
} from "@/lib/notificationOffDismissal";

export function NotificationsOffBanner() {
  const { user } = useUser();
  const userId = user?.id;
  const [dismissed, setDismissed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    setDismissed(userId ? hasDismissedNotificationOffBanner(userId) : false);
  }, [userId]);

  useEffect(() => {
    const syncDismissal = () => {
      setDismissed(userId ? hasDismissedNotificationOffBanner(userId) : false);
      setRefreshKey((key) => key + 1);
    };
    return subscribeToNotificationOffDismissal(syncDismissal);
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    setVisible(false);

    if (
      !userId ||
      dismissed ||
      hasDismissedNotificationOffBanner(userId) ||
      !supportsPushNotifications()
    ) {
      return () => {
        cancelled = true;
      };
    }

    void Promise.all([
      getNotificationStatus(),
      navigator.serviceWorker.getRegistration(),
    ])
      .then(([status, registration]) =>
        registration?.pushManager.getSubscription().then((subscription) => ({
          status,
          subscription,
        })) ?? { status, subscription: null },
      )
      .then(({ status, subscription }) => {
        if (!cancelled) {
          setVisible(
            status.wantsNotifications &&
              (Notification.permission !== "granted" || !subscription),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setVisible(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dismissed, refreshKey, userId]);

  function handleDismiss() {
    if (userId) dismissNotificationOffBanner(userId);
    setDismissed(true);
    setVisible(false);
  }

  return (
    <>
      {visible && (
        <section
          aria-label="Notifications are off"
          className="mb-4 flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-3 text-card-foreground shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4"
          data-testid="notifications-off-banner"
        >
          <p className="text-sm font-medium leading-5">
            Notifications are off on this device.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              data-testid="button-turn-notifications-back-on"
              size="sm"
              onClick={() => setSettingsOpen(true)}
            >
              Turn back on
            </Button>
            <Button
              data-testid="button-dismiss-notifications-off"
              size="sm"
              variant="outline"
              onClick={handleDismiss}
            >
              Not now
            </Button>
          </div>
        </section>
      )}
      {userId && (
        <NotificationSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
        />
      )}
    </>
  );
}
