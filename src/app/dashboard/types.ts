import type { Ask } from "@/components/ui";

export interface Payment {
  id: string;
  orderRef: string | null;
  title: string;
  payableEgp: number;
  status: string;
  verificationMethod: string | null;
  customerName: string | null;
  customerPhone: string | null;
  senderIpa: string | null;
  transactionRef: string | null;
  receiptImageName: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface GatewaySettings {
  merchantName: string;
  ipaAddress: string;
  instapayLink: string | null;
  autoApproveOnSmsMatch: boolean;
  autoApproveOnOcrMatch: boolean;
  enableUniqueCents: boolean;
  sessionExpiryMinutes: number;
  smsWebhookSecret: string;
  allowedSmsSenders: string;
  maxAutoApprovePiasters: number | null;
  telegramChatId: string | null;
  telegramBotTokenMasked: string;
  ocrProvider: string;
  ocrApiKeyMasked: string;
}

export interface Overview {
  account: {
    role: "operator" | "merchant";
    hosted: boolean;
    merchantId: string;
    gatewayUrl: string;
    androidAppUrl: string;
    woocommercePluginUrl: string;
  };
  stats: {
    totalVolumeEgp: number;
    paidCount: number;
    underReviewCount: number;
    pendingCount: number;
  };
  settings: GatewaySettings;
  sessions: Payment[];
  smsLogs: Array<{
    id: string;
    sender: string;
    rawMessage: string;
    parsedAmountEgp: number | null;
    parsedRef: string | null;
    matchedSessionId: string | null;
    status: string;
    notes: string | null;
    createdAt: string;
  }>;
  webhooks: Array<{
    id: string;
    event: string;
    targetUrl: string;
    statusCode: number | null;
    delivered: boolean;
    attempts: number;
    nextAttemptAt: string | null;
    createdAt: string;
  }>;
  apiKeys: Array<{
    id: string;
    name: string;
    keyPrefix: string;
    webhookUrl: string | null;
    webhookSecret: string;
    isActive: boolean;
    lastUsedAt: string | null;
  }>;
  devices: Array<{
    id: string;
    name: string;
    online: boolean;
    lastSeenAt: string;
    batteryPercent: number | null;
    queuedMessages: number;
    problem: string | null;
    smsSenders: string;
    appPackages: string;
  }>;
  balances: Array<{ sender: string; balancePiasters: number }>;
  payButtons: Array<{ id: string; title: string; amountEgp: number; isActive: boolean }>;
}

export interface TabProps {
  data: Overview;
  reload: () => Promise<void>;
  notify: (message: string) => void;
  send: <T = Record<string, unknown>>(
    path: string,
    method: string,
    body?: unknown
  ) => Promise<T | null>;
  ask: Ask;
}
