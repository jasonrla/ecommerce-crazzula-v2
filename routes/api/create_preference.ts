import { define } from "../../utils.ts";
import process from "node:process";

function getEnv(name: string): string | undefined {
  try {
    if (typeof Deno !== "undefined" && Deno.env?.get) {
      return Deno.env.get(name);
    }
    if (typeof process !== "undefined" && process.env) {
      return process.env[name];
    }
  } catch (_) {
    // ignore
  }
  return undefined;
}

export const handler = define.handlers({
  async POST(ctx) {
    try {
      const body = await ctx.req.json().catch(() => ({}));
      const amount = Number(body?.amount ?? 0) || 0;
      const description = body?.description ?? "Compra";

      const ACCESS_TOKEN = getEnv("MP_ACCESS_TOKEN");
      if (!ACCESS_TOKEN) {
        return Response.json(
          { error: "Missing MP_ACCESS_TOKEN env var" },
          { status: 500 },
        );
      }

      const preferencePayload = {
        items: [
          {
            title: description,
            quantity: 1,
            unit_price: amount,
          },
        ],
      };

      const idempotencyKey =
        (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function")
          ? globalThis.crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      const mpRes = await fetch(
        "https://api.mercadopago.com/checkout/preferences",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${ACCESS_TOKEN}`,
            "X-Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify(preferencePayload),
        },
      );

      const data = await mpRes.json().catch(() => ({}));
      if (!mpRes.ok) {
        console.error("MercadoPago preference error:", mpRes.status, data);
        return Response.json(
          { error: "MercadoPago API error", status: mpRes.status, data },
          { status: 502 },
        );
      }

      return Response.json({ id: data?.id, raw: data });
    } catch (e) {
      console.error(e);
      return new Response("Bad Request", { status: 400 });
    }
  },
});