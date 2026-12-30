import assert from "node:assert/strict";
import { test } from "node:test";
import { isPushEndpoint } from "../../lib/push-hosts.ts";

test("الإشعارات تنرسل لخدمات الإشعارات المعروفة فقط", () => {
  for (const ok of ["https://web.push.apple.com/QGk", "https://fcm.googleapis.com/fcm/send/a:b", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) assert.ok(isPushEndpoint(ok), ok);
  for (const bad of ["http://web.push.apple.com/x", "https://web.push.apple.com:8443/x", "https://evil.com/web.push.apple.com", "https://push.apple.com.evil.com/x", "https://a@fcm.googleapis.com/x", "https://xfcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/x", "x", ""]) assert.ok(!isPushEndpoint(bad), bad);
});
