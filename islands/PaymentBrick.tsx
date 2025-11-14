import { useEffect, useRef, useState } from "preact/hooks";
import { Payment, StatusScreen, initMercadoPago } from "@mercadopago/sdk-react";

interface PaymentBrickProps {
  amount: number;
  preferenceId?: string;
  mpPublicKey?: string;
}

export default function PaymentBrick(
  { amount, preferenceId: preferenceIdProp, mpPublicKey }: PaymentBrickProps,
) {
  const [preferenceId, setPreferenceId] = useState<string | undefined>(
    preferenceIdProp,
  );
  const [challengeInfo, setChallengeInfo] = useState<
    | { paymentId: number; externalResourceURL: string; creq: string }
    | null
  >(null);
  const [statusPaymentId, setStatusPaymentId] = useState<string | null>(null);
  const [sdkInitialized, setSdkInitialized] = useState(false);
  const [prefResolved, setPrefResolved] = useState<boolean>(!!preferenceIdProp);

  // Initialize React SDK with public key on client
  useEffect(() => {
    if (typeof window !== "undefined") {
      const key = mpPublicKey || "TEST-d87cb64c-7f9b-4994-8f83-fe7e93c4a5f9";
      try {
        initMercadoPago(key);
        setSdkInitialized(true);
      } catch (e) {
        console.error("initMercadoPago error", e);
      }
    }
  }, [mpPublicKey]);

  // Fetch preferenceId when not provided to enable Mercado Pago wallet
  useEffect(() => {
    const needsPreference = !preferenceId;
    if (!needsPreference) {
      setPrefResolved(true);
      return;
    }
    (async () => {
      try {
        const res = await fetch("/api/create_preference", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount, description: "Compra" }),
        });
        const data = await res.json();
        if (res.ok && data?.id) {
          setPreferenceId(data.id);
        } else {
          console.warn("Failed to create preference", data);
        }
      } catch (e) {
        console.error("create_preference error", e);
      } finally {
        setPrefResolved(true);
      }
    })();
  }, [amount, preferenceId]);

  const initialization = {
    amount,
    preferenceId,
  } as const;

  const customization = {
    paymentMethods: {
      ticket: "all",
      creditCard: "all",
      prepaidCard: "all",
      debitCard: "all",
      ...(preferenceId ? { mercadoPago: "all" } : {}),
    },
  } as const;

  const onSubmit = async (
    { selectedPaymentMethod, formData }: { selectedPaymentMethod: string; formData: any },
  ) => {
    try {
      const response = await fetch("/api/process_payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedPaymentMethod, formData, amount }),
      });
      const payment = await response.json();
      if (
        payment?.status === "pending" &&
        payment?.status_detail === "pending_challenge" &&
        payment?.three_ds_info?.external_resource_url &&
        payment?.three_ds_info?.creq
      ) {
        setChallengeInfo({
          paymentId: payment.id,
          externalResourceURL: payment.three_ds_info.external_resource_url,
          creq: payment.three_ds_info.creq,
        });
      } else if (payment?.id) {
        // Mostrar Status Screen también para estados finales (approved/rejected)
        setStatusPaymentId(String(payment.id));
      }
    } catch (error) {
      console.error(error);
      throw error;
    }
  };

  const onError = (error: unknown) => {
    console.error(error);
  };

  const onReady = () => {
    // Brick listo
  };

  return (
    <div>
      {challengeInfo || statusPaymentId ? (
        <StatusScreen
          initialization={challengeInfo
            ? {
              paymentId: String(challengeInfo.paymentId),
              additionalInfo: {
                externalResourceURL: challengeInfo.externalResourceURL,
                creq: challengeInfo.creq,
              },
            }
            : { paymentId: String(statusPaymentId) }}
          onReady={() => {}}
          onError={(err: unknown) => console.error(err)}
        />
      ) : sdkInitialized && prefResolved ? (
        <Payment
          key={preferenceId ? `pref-${preferenceId}` : "no-pref"}
          initialization={initialization}
          customization={customization}
          onSubmit={onSubmit}
          onReady={onReady}
          onError={onError}
        />
      ) : (
        <div class="p-4 text-gray-600">Cargando pasarela de pago…</div>
      )}
    </div>
  );
}