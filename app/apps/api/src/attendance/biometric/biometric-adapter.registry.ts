import { Injectable } from "@nestjs/common";
import type { BiometricVendorAdapter } from "./biometric-adapter";
import { GenericAdapter } from "./generic.adapter";
import { HikvisionAdapter } from "./hikvision.adapter";

export const SUPPORTED_BIOMETRIC_VENDORS = ["Hikvision", "Generic"] as const;

@Injectable()
export class BiometricAdapterRegistry {
  private readonly adapters: Map<string, BiometricVendorAdapter>;

  constructor(hikvision: HikvisionAdapter, generic: GenericAdapter) {
    this.adapters = new Map([hikvision, generic].map((a) => [a.vendor, a]));
  }

  get(vendor: string): BiometricVendorAdapter | undefined {
    return this.adapters.get(vendor);
  }
}
