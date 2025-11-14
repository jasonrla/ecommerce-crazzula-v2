import { define } from "../../utils.ts";
import process from "node:process";

function getEnv(name: string): string | undefined {
  try {
    // Deno runtime
    if (typeof Deno !== "undefined" && Deno.env?.get) {
      return Deno.env.get(name);
    }
    // Node/Vite dev runtime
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
      const body = await ctx.req.json();
      const { selectedPaymentMethod, formData, amount } = body ?? {};
      const ACCESS_TOKEN = getEnv("MP_ACCESS_TOKEN");
      if (!ACCESS_TOKEN) {
        return Response.json(
          { error: "Missing MP_ACCESS_TOKEN env var" },
          { status: 500 },
        );
      }

      // Validaciones por método de pago
      const method = String(selectedPaymentMethod || "");
      const isCard = ["creditCard", "debitCard", "prepaidCard", "card"].includes(method);
      const isTicket = method === "ticket";
      const errors: string[] = [];

      const txAmount = typeof amount === "number" && !Number.isNaN(amount) ? amount : 0;
      if (!(txAmount > 0)) {
        errors.push("Invalid or missing transaction amount");
      }

      const paymentMethodId = formData?.payment_method_id ?? formData?.paymentMethodId;
      const issuerId = formData?.issuer_id ?? formData?.issuer?.id;
      const installments = formData?.installments;
      const payerEmail = formData?.payer?.email ?? formData?.email;

      if (!paymentMethodId) {
        errors.push("Missing payment_method_id");
      }

      if (isCard) {
        if (!formData?.token) errors.push("Missing card token");
        if (!issuerId) errors.push("Missing issuer_id");
        if (!(typeof installments === "number" && installments >= 1)) {
          errors.push("Invalid installments");
        }
        if (!payerEmail) errors.push("Missing payer email");
      }

      if (isTicket) {
        if (!payerEmail) errors.push("Missing payer email for ticket payment");
      }

      if (errors.length) {
        return Response.json({ error: "Validation error", errors }, { status: 400 });
      }

      // Construir payload para /v1/payments usando datos del Payment Brick
      const paymentPayload = {
        transaction_amount: txAmount,
        token: formData?.token,
        description: formData?.description ?? "Compra",
        installments: installments ?? 1,
        payment_method_id: paymentMethodId,
        issuer_id: issuerId,
        payer: {
          email: payerEmail,
          identification: formData?.payer?.identification ?? {
            type: formData?.identification?.type,
            number: formData?.identification?.number,
          },
        },
        // Habilita la transmisión 3DS 2.0 (el emisor decide si hay Challenge)
        three_d_secure_mode: "optional",
        // Opcionales útiles para trazabilidad
        external_reference: formData?.external_reference,
      };

      const idempotencyKey = (globalThis.crypto &&
          typeof globalThis.crypto.randomUUID === "function")
        ? globalThis.crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

      const mpRes = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ACCESS_TOKEN}`,
          "X-Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(paymentPayload),
      });

      const data = await mpRes.json().catch(() => ({}));
      if (!mpRes.ok) {
        console.error("MercadoPago error:", mpRes.status, data);
        return Response.json(
          { error: "MercadoPago API error", status: mpRes.status, data },
          { status: 502 },
        );
      }

      // Devuelve el resultado del pago
      return Response.json(data);
    } catch (e) {
      console.error(e);
      return new Response("Bad Request", { status: 400 });
    }
  },
});
