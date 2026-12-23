import QRCode from "qrcode";

export async function generateInstaPayQrDataUrl(params: {
  ipaAddress: string;
  instapayLink?: string | null;
}): Promise<string> {
  const target = params.instapayLink?.trim() || params.ipaAddress.trim();
  return QRCode.toDataURL(target, {
    width: 320,
    margin: 2,
    color: {
      dark: "#0B0F17",
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "M",
  });
}
