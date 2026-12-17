import { getInstallId } from "@/lib/install";
import { getDeviceInfo, getWifi } from "@/lib/native";

export interface PunchContext {
  installId: string;
  deviceModel?: string;
  osVersion?: string;
  wifiBssid?: string;
  wifiSsid?: string;
}

/** Per-install id + device model/OS + (when permitted) the connected Wi-Fi — sent with every punch so HR can corroborate it. */
export async function getPunchContext(): Promise<PunchContext> {
  const [installId, device, wifi] = await Promise.all([getInstallId(), getDeviceInfo(), getWifi()]);
  return { installId, deviceModel: device.deviceModel, osVersion: device.osVersion, wifiBssid: wifi.bssid, wifiSsid: wifi.ssid };
}
