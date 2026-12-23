import { egpToPiasters } from "./money";

export interface ReceiptOcrResult {
  provider: string;
  extractedAmountPiasters: number | null;
  extractedRef: string | null;
  extractedSenderIpa: string | null;
  amountMatchesExpected: boolean;
  rawText?: string;
  error?: string;
}

const PROMPT = `You are parsing an Egyptian InstaPay transfer receipt screenshot.
Extract JSON ONLY with keys:
{
  "amountEgp": number | null,
  "referenceNumber": string | null,
  "senderIpa": string | null,
  "receiverIpa": string | null,
  "status": string | null
}`;

export async function extractReceiptWithOcr(params: {
  provider: string;
  apiKey?: string | null;
  imageBase64: string;
  mimeType: string;
  expectedPayablePiasters: number;
}): Promise<ReceiptOcrResult | null> {
  if (!params.apiKey || params.provider === "NONE") {
    return null;
  }

  try {
    if (params.provider === "OPENAI_VISION") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: PROMPT },
                {
                  type: "image_url",
                  image_url: { url: `data:${params.mimeType};base64,${params.imageBase64}` },
                },
              ],
            },
          ],
        }),
      });
      if (!res.ok) {
        return {
          provider: "OPENAI_VISION",
          extractedAmountPiasters: null,
          extractedRef: null,
          extractedSenderIpa: null,
          amountMatchesExpected: false,
          error: `OpenAI HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content || "{}";
      return parseStructuredJson("OPENAI_VISION", content, params.expectedPayablePiasters);
    }

    if (params.provider === "GEMINI_VISION") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        params.apiKey
      )}`;
      const res = await fetch(url, {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inline_data: { mime_type: params.mimeType, data: params.imageBase64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        }),
      });
      if (!res.ok) {
        return {
          provider: "GEMINI_VISION",
          extractedAmountPiasters: null,
          extractedRef: null,
          extractedSenderIpa: null,
          amountMatchesExpected: false,
          error: `Gemini HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      return parseStructuredJson("GEMINI_VISION", content, params.expectedPayablePiasters);
    }
  } catch (err) {
    return {
      provider: params.provider,
      extractedAmountPiasters: null,
      extractedRef: null,
      extractedSenderIpa: null,
      amountMatchesExpected: false,
      error: err instanceof Error ? err.message : "OCR error",
    };
  }

  return null;
}

function parseStructuredJson(
  provider: string,
  content: string,
  expectedPayablePiasters: number
): ReceiptOcrResult {
  try {
    const parsed = JSON.parse(content) as {
      amountEgp?: number | string | null;
      referenceNumber?: string | null;
      senderIpa?: string | null;
    };
    const numericAmount =
      typeof parsed.amountEgp === "number"
        ? parsed.amountEgp
        : typeof parsed.amountEgp === "string"
        ? Number.parseFloat(parsed.amountEgp.replace(/,/g, ""))
        : null;
    const extractedAmountPiasters =
      numericAmount !== null && Number.isFinite(numericAmount) && numericAmount > 0
        ? egpToPiasters(numericAmount)
        : null;

    return {
      provider,
      extractedAmountPiasters,
      extractedRef: parsed.referenceNumber ?? null,
      extractedSenderIpa: parsed.senderIpa ?? null,
      amountMatchesExpected:
        extractedAmountPiasters !== null && extractedAmountPiasters === expectedPayablePiasters,
      rawText: content,
    };
  } catch {
    return {
      provider,
      extractedAmountPiasters: null,
      extractedRef: null,
      extractedSenderIpa: null,
      amountMatchesExpected: false,
      rawText: content,
    };
  }
}
