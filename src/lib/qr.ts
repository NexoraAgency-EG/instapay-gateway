import QRCode from "qrcode";

/**
 * Generates an SVG QR code string for an InstaPay link or IPA handle.
 * When `instapayLink` (https://ipn.eg/S/...) is configured, encodes that directly;
 * otherwise encodes the IPA address so users can copy/scan cleanly.
 */
export async function generateInstaPayQrDataUrl(params: {
  ipaAddress: string;
  instapayLink?: string | null;
}): Promise<string> {
  const target = params.instapayLink?.trim() || params.ipaAddress.trim();
  return QRCode.toDataURL(target, {
    width: 320,
    margin: 2,
    color: {
      dark: "#1E1B4B",
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "M",
  });
}
