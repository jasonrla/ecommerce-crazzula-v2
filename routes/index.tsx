import { Head } from "fresh/runtime";
import PaymentBrick from "../islands/PaymentBrick.tsx";

export default function MercadoPagoPaymentBrick() {
  const amount = 5;
  const preferenceId = undefined; // Se generará en el cliente si no está
  // Public key para el SDK React
  const mpPublicKey = (typeof Deno !== "undefined" && Deno.env?.get)
    ? Deno.env.get("MP_PUBLIC_KEY")
    : undefined;

  return (
    <>
      <Head>
        <title>Pago con Mercado Pago</title>
      </Head>
      <main class="max-w-xl mx-auto p-4">
        <h1 class="text-2xl font-semibold mb-4">Payment Brick</h1>
        <p class="mb-4 text-gray-700">
          Render del Payment Brick de Mercado Pago. Para habilitar el método
          <span class="mx-1 px-1 bg-gray-100 rounded">mercadoPago</span>{" "}
          debes enviar una{" "}
          <span class="px-1 bg-gray-100 rounded">preferenceId</span> válida.
        </p>
        <PaymentBrick
          amount={amount}
          preferenceId={preferenceId}
          mpPublicKey={mpPublicKey}
        />
      </main>
    </>
  );
}
