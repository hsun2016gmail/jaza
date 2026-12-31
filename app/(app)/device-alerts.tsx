import { Alerts } from "@/app/hq/alerts";
import { pushPublicKey } from "@/lib/push";
import { removeDevice, saveDevice, testAlert } from "./device-actions";

/** تفعيل إشعارات الجهاز لأي مستخدم. ما يظهر شي إذا الإشعارات غير مجهزة. */
export async function DeviceAlerts({ what, page }: { what: string; page: string }) {
  const key = await pushPublicKey();
  return key && (
    <div className="mt-4">
      <Alerts publicKey={key} what={what} page={page} actions={{ save: saveDevice, remove: removeDevice, test: testAlert }} />
    </div>
  );
}
