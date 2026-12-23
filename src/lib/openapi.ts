import { SESSION_STATUSES } from "./api-session";
import { MAX_AMOUNT_EGP } from "./session-input";
import packageJson from "../../package.json";

const text = (maxLength?: number, description?: string) => ({ type: "string", maxLength, description });
const nullable = (type: string, extra = {}) => ({ type: [type, "null"], ...extra });
const json = (schema: object) => ({ "application/json": { schema } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const paymentResponse = (description: string) => ({ description, content: json(ref("Payment")) });

const errors = (...statuses: number[]) =>
  Object.fromEntries(
    [...statuses, 401, 429].map((status) => [
      status,
      { description: ERRORS[status], content: json(ref("Error")) },
    ])
  );
const ERRORS: Record<number, string> = {
  400: "The request is not valid (invalid_request)",
  401: "Missing, wrong or disabled API key (unauthorized)",
  404: "This key has no such payment (not_found)",
  409: "Conflict (idempotency_conflict or already_paid)",
  413: "The request is over 64 KB (too_large)",
  429: "Too many requests; wait the seconds in Retry-After (rate_limited)",
};
const idParameter = { name: "id", in: "path", required: true, schema: text() };

export const openApiDocument = (serverUrl: string) => ({
  openapi: "3.1.0",
  info: {
    title: "InstaPay Gateway by Nexora",
    version: packageJson.version,
    description: `Create InstaPay payments and follow their status. Guide: ${serverUrl}/docs/api`,
    license: { name: "PolyForm Noncommercial 1.0.0", url: "https://polyformproject.org/licenses/noncommercial/1.0.0" },
  },
  servers: [{ url: serverUrl }],
  security: [{ apiKey: [] }],
  paths: {
    "/api/v1/sessions": {
      post: {
        operationId: "createPayment",
        summary: "Create a payment",
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            description: "Repeating the request with the same key returns the same payment.",
            schema: text(100),
          },
        ],
        requestBody: { required: true, content: json(ref("NewPayment")) },
        responses: {
          200: paymentResponse("Already created with this Idempotency-Key"),
          201: paymentResponse("Created"),
          ...errors(400, 409, 413),
        },
      },
      get: {
        operationId: "listPayments",
        summary: "List payments, newest first",
        parameters: [
          { name: "status", in: "query", schema: { type: "string", enum: SESSION_STATUSES } },
          { name: "orderRef", in: "query", schema: text() },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
          { name: "cursor", in: "query", description: "nextCursor of the previous page", schema: text() },
        ],
        responses: {
          200: {
            description: "One page of payments",
            content: json({
              type: "object",
              required: ["data", "nextCursor"],
              properties: { data: { type: "array", items: ref("Payment") }, nextCursor: nullable("string") },
            }),
          },
          ...errors(400),
        },
      },
    },
    "/api/v1/sessions/{id}": {
      get: {
        operationId: "getPayment",
        summary: "Get a payment",
        parameters: [idParameter],
        responses: { 200: paymentResponse("The payment"), ...errors(404) },
      },
    },
    "/api/v1/sessions/{id}/cancel": {
      post: {
        operationId: "cancelPayment",
        summary: "Cancel an unpaid payment",
        parameters: [idParameter],
        responses: { 200: paymentResponse("The cancelled payment"), ...errors(404, 409) },
      },
    },
    "/api/v1/webhook": {
      put: {
        operationId: "setWebhook",
        summary: "Set this key's webhook address",
        requestBody: {
          required: true,
          content: json({
            type: "object",
            required: ["url"],
            properties: { url: { type: "string", format: "uri", maxLength: 500 } },
          }),
        },
        responses: {
          200: {
            description: "Saved",
            content: json({
              type: "object",
              required: ["ok", "merchantName", "webhookSecret"],
              properties: { ok: { type: "boolean" }, merchantName: text(), webhookSecret: text() },
            }),
          },
          ...errors(400),
        },
      },
    },
    "/api/health": {
      get: {
        operationId: "health",
        summary: "Check that the gateway works",
        security: [],
        responses: { 200: { description: "Working" }, 503: { description: "Database unavailable" } },
      },
    },
  },
  webhooks: {
    payment: {
      post: {
        summary: "Sent to your webhook address when a payment changes",
        parameters: [
          {
            name: "X-InstaPay-Signature",
            in: "header",
            required: true,
            description: "t=<unix seconds>,v1=<HMAC-SHA256 of `t.body` with the webhook secret>",
            schema: text(),
          },
        ],
        requestBody: { content: json(ref("Event")) },
        responses: { "2XX": { description: "Received. Any other answer is retried." } },
      },
    },
  },
  components: {
    securitySchemes: { apiKey: { type: "http", scheme: "bearer" } },
    schemas: {
      NewPayment: {
        type: "object",
        required: ["amount", "title"],
        properties: {
          amount: { type: "number", minimum: 0.01, maximum: MAX_AMOUNT_EGP, description: "EGP" },
          title: text(200, "Shown to the customer"),
          description: text(1000),
          orderRef: text(100, "Your order number"),
          customerName: text(),
          customerEmail: text(),
          customerPhone: text(),
          successUrl: { type: "string", format: "uri", maxLength: 2000 },
          cancelUrl: { type: "string", format: "uri", maxLength: 2000 },
          expiryMinutes: { type: "integer", minimum: 5, maximum: 1440 },
          instapayLink: { type: "string", format: "uri", maxLength: 500 },
          metadata: { type: "object", description: "Returned in webhooks. Up to 4,000 characters as JSON" },
        },
      },
      Payment: {
        type: "object",
        required: [
          "id", "status", "orderRef", "title", "amount", "payableAmount", "currency", "checkoutUrl",
          "verificationMethod", "senderIpa", "transactionRef", "metadata", "paidAt", "expiresAt", "createdAt",
        ],
        properties: {
          id: text(),
          status: { type: "string", enum: SESSION_STATUSES },
          orderRef: nullable("string"),
          title: text(),
          amount: { type: "number", description: "Your price in EGP" },
          payableAmount: { type: "number", description: "What the customer transfers, with identifying piasters" },
          currency: { const: "EGP" },
          checkoutUrl: { type: "string", format: "uri", description: "Send the customer here" },
          verificationMethod: nullable("string"),
          senderIpa: nullable("string"),
          transactionRef: nullable("string"),
          metadata: nullable("object"),
          paidAt: nullable("string", { format: "date-time" }),
          expiresAt: { type: "string", format: "date-time" },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Event: {
        type: "object",
        required: ["id", "type", "createdAt", "data"],
        properties: {
          id: text(undefined, "The same for every retry"),
          type: {
            type: "string",
            enum: ["payment.paid", "payment.under_review", "payment.rejected", "payment.expired", "payment.cancelled", "webhook.test"],
          },
          createdAt: { type: "string", format: "date-time" },
          data: { type: "object" },
        },
      },
      Error: {
        type: "object",
        required: ["error", "code"],
        properties: { error: text(undefined, "Readable reason"), code: text(undefined, "Stable value for programs") },
      },
    },
  },
});
