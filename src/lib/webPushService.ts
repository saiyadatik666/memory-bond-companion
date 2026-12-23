/**
 * Memory Bond — Web Push Registration Helper (Client-Safe, No Secrets)
 *
 * Uses only the public VAPID key (`VITE_VAPID_PUBLIC_KEY`) when configured.
 * Reports honest status so the UI never pretends background push is active
 * when VAPID keys or browser permissions are missing.
 */

import { savePushSubscriptionToCloud } from "./supabaseSyncService";

export type WebPushStatus =
  | "subscribed"
  | "missing_vapid_key"
  | "permission_denied"
  | "unsupported"
  | "cloud_save_failed"
  | "error";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerWebPushForReminders(): Promise<{
  status: WebPushStatus;
  message: string;
}> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return {
      status: "unsupported",
      message: "This browser does not support Web Push notifications while closed.",
    };
  }

  const vapidPublicKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined;
  if (!vapidPublicKey || !vapidPublicKey.trim()) {
    return {
      status: "missing_vapid_key",
      message: "Background Web Push requires VITE_VAPID_PUBLIC_KEY and a server scheduler. In-app alerts remain active while open.",
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        status: "permission_denied",
        message: "Notification permission was denied in browser settings.",
      };
    }

    const registration = await navigator.serviceWorker.register("/sw.js");
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey.trim()) as BufferSource,
    });

    const json = subscription.toJSON();
    const timezone = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      } catch {
        return "UTC";
      }
    })();

    const saved = await savePushSubscriptionToCloud({
      endpoint: subscription.endpoint,
      p256dh: json.keys?.p256dh || "",
      authKey: json.keys?.auth || "",
      timezone,
      userAgent: navigator.userAgent,
    });

    if (!saved.persisted) {
      return {
        status: "cloud_save_failed",
        message: saved.error || "Push subscription created locally, but could not save to cloud.",
      };
    }

    return {
      status: "subscribed",
      message: "Subscribed to scheduled push notifications on this device.",
    };
  } catch (err: unknown) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Failed to register Web Push.",
    };
  }
}
