import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  deleteNotificationSubscription,
  getNotificationPublicKey,
  getNotificationStatus,
  saveNotificationSubscription,
  sendTestNotification,
} from "@workspace/api-client-react";
import { NotificationsOffBanner } from "@/components/NotificationsOffBanner";
import { NotificationSettingsDialog } from "@/components/NotificationSettingsDialog";
import { notificationOffDismissalKey } from "@/lib/notificationOffDismissal";

const clerkState = vi.hoisted(() => ({ userId: "test-user" as string | null }));

vi.mock("@clerk/react", () => ({
  useUser: () => ({
    user: clerkState.userId ? { id: clerkState.userId } : null,
  }),
}));

vi.mock("@workspace/api-client-react", () => ({
  deleteNotificationSubscription: vi.fn(),
  getNotificationPublicKey: vi.fn(),
  getNotificationStatus: vi.fn(),
  saveNotificationSubscription: vi.fn(),
  sendTestNotification: vi.fn(),
}));

const mockedStatus = vi.mocked(getNotificationStatus);
const mockedDelete = vi.mocked(deleteNotificationSubscription);
const mockedGetKey = vi.mocked(getNotificationPublicKey);
const mockedSave = vi.mocked(saveNotificationSubscription);
const mockedTest = vi.mocked(sendTestNotification);

function makeSubscription() {
  return {
    endpoint: "https://push.example.test/device",
    toJSON: () => ({
      endpoint: "https://push.example.test/device",
      keys: { p256dh: "device-public-key", auth: "device-auth-key" },
    }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  } as unknown as PushSubscription;
}

let currentSubscription: PushSubscription | null;
let getSubscription: ReturnType<typeof vi.fn>;
let subscribe: ReturnType<typeof vi.fn>;
let requestPermission: ReturnType<typeof vi.fn>;
let serviceWorkerDescriptor: PropertyDescriptor | undefined;

function renderBannerAndDialog(open = false) {
  return render(
    <>
      <NotificationsOffBanner />
      <NotificationSettingsDialog open={open} onOpenChange={vi.fn()} />
    </>,
  );
}

describe("NotificationsOffBanner", () => {
  beforeEach(() => {
    localStorage.clear();
    clerkState.userId = "test-user";
    currentSubscription = null;
    getSubscription = vi.fn(async () => currentSubscription);
    subscribe = vi.fn(async () => {
      currentSubscription = makeSubscription();
      return currentSubscription;
    });
    requestPermission = vi.fn(async () => "granted");

    const registration = { pushManager: { getSubscription, subscribe } };
    serviceWorkerDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      "serviceWorker",
    );
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => registration),
        ready: Promise.resolve(registration),
      },
    });
    vi.stubGlobal("Notification", {
      permission: "granted",
      requestPermission,
    });
    vi.stubGlobal("PushManager", class PushManager {});

    mockedStatus.mockResolvedValue({ wantsNotifications: true });
    mockedDelete.mockResolvedValue({ success: true });
    mockedGetKey.mockResolvedValue({ publicKey: "AQIDBA" });
    mockedSave.mockResolvedValue({ success: true });
    mockedTest.mockResolvedValue({ sent: 1, removed: 0 });
  });

  afterEach(() => {
    cleanup();
    if (serviceWorkerDescriptor) {
      Object.defineProperty(navigator, "serviceWorker", serviceWorkerDescriptor);
    } else {
      Reflect.deleteProperty(navigator, "serviceWorker");
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("shows when notifications are wanted but this device has no subscription", async () => {
    render(<NotificationsOffBanner />);

    expect(await screen.findByTestId("notifications-off-banner"))
      .toHaveTextContent("Notifications are off on this device.");
    expect(mockedStatus).toHaveBeenCalledOnce();
  });

  it("stays hidden when the user is signed out", () => {
    clerkState.userId = null;
    render(<NotificationsOffBanner />);

    expect(screen.queryByTestId("notifications-off-banner")).toBeNull();
    expect(mockedStatus).not.toHaveBeenCalled();
  });

  it("stays hidden when this device has a subscription", async () => {
    currentSubscription = makeSubscription();
    render(<NotificationsOffBanner />);

    await waitFor(() =>
      expect(screen.queryByTestId("notifications-off-banner")).toBeNull(),
    );
  });

  it("shows when a subscription exists but browser permission is not granted", async () => {
    currentSubscription = makeSubscription();
    vi.stubGlobal("Notification", {
      permission: "default",
      requestPermission,
    });
    render(<NotificationsOffBanner />);

    expect(await screen.findByTestId("notifications-off-banner")).toBeInTheDocument();
  });

  it("stays hidden when notifications are not wanted", async () => {
    mockedStatus.mockResolvedValue({ wantsNotifications: false });
    render(<NotificationsOffBanner />);

    await waitFor(() =>
      expect(screen.queryByTestId("notifications-off-banner")).toBeNull(),
    );
  });

  it("stays hidden when push notifications are unsupported", async () => {
    vi.stubGlobal("Notification", undefined);
    render(<NotificationsOffBanner />);

    expect(screen.queryByTestId("notifications-off-banner")).toBeNull();
    expect(mockedStatus).not.toHaveBeenCalled();
  });

  it("stays hidden when the notification status check fails", async () => {
    mockedStatus.mockRejectedValue(new Error("Status unavailable"));
    render(<NotificationsOffBanner />);

    await waitFor(() =>
      expect(mockedStatus).toHaveBeenCalledOnce(),
    );
    expect(screen.queryByTestId("notifications-off-banner")).toBeNull();
  });

  it("hides and remembers the choice after Not now", async () => {
    render(<NotificationsOffBanner />);
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));

    expect(screen.queryByTestId("notifications-off-banner")).toBeNull();
    expect(localStorage.getItem(notificationOffDismissalKey("test-user")))
      .toBe("true");
  });

  it("keeps the banner hidden after the user deliberately turns notifications off", async () => {
    currentSubscription = makeSubscription();
    renderBannerAndDialog(true);
    const toggle = await screen.findByRole("switch");
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(currentSubscription?.unsubscribe).toHaveBeenCalledOnce();
      expect(localStorage.getItem(notificationOffDismissalKey("test-user")))
        .toBe("true");
    });
    expect(screen.queryByTestId("notifications-off-banner")).toBeNull();
  });

  it("opens settings and removes the banner once notifications are turned on", async () => {
    render(<NotificationsOffBanner />);
    fireEvent.click(await screen.findByRole("button", { name: "Turn back on" }));

    const toggle = await screen.findByRole("switch");
    fireEvent.click(toggle);

    await waitFor(() => expect(mockedSave).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.queryByTestId("notifications-off-banner")).toBeNull(),
    );
    expect(
      await screen.findByRole("button", { name: "Send test notification" }),
    ).toBeInTheDocument();
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(subscribe).toHaveBeenCalledOnce();
  });
});
