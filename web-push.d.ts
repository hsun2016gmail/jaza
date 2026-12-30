declare module "web-push" {
  type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
  type Keys = { publicKey: string; privateKey: string };
  type Options = { vapidDetails: Keys & { subject: string }; TTL?: number; urgency?: "very-low" | "low" | "normal" | "high"; timeout?: number };
  export function generateVAPIDKeys(): Keys;
  export function sendNotification(to: Subscription, payload: string, options: Options): Promise<unknown>;
}
