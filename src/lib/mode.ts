export function isHosted(): boolean {
  return process.env.GATEWAY_MODE === "hosted";
}

export const DEFAULT_MERCHANT_ID = "default";
