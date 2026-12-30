"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function CheckoutPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "card">("upi");
  const [processing, setProcessing] = useState(false);

  const handlePay = async () => {
    setProcessing(true);
    try {
      // Simulate payment gateway redirect
      await new Promise((r) => setTimeout(r, 1500));
      router.push("/orders");
    } catch (err) {
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <main className="min-h-screen bg-orange-50">
      <div className="px-4 py-4 bg-white shadow-sm sticky top-0 z-10">
        <Link href="/discover" className="text-orange-600 hover:underline">
          ← Back to kitchens
        </Link>
      </div>

      <div className="px-4 py-8 max-w-2xl mx-auto">
        <div className="bg-white rounded-2xl shadow-sm p-6 border border-gray-100">
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Checkout</h1>
          <p className="text-gray-600 mb-6">Complete your subscription payment</p>

          <div className="mb-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Payment Method</h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: "upi" as const, label: "UPI", icon: "📱" },
                { id: "card" as const, label: "Card", icon: "💳" },
              ].map((m) => (
                <label
                  key={m.id}
                  className={`flex items-center gap-2 p-3 border rounded-lg cursor-pointer transition ${paymentMethod === m.id ? "bg-orange-50 border-orange-600" : "border-gray-200 hover:border-orange-400"}`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={m.id}
                    checked={paymentMethod === m.id}
                    onChange={() => setPaymentMethod(m.id)}
                    className="w-5 h-5 text-orange-600"
                  />
                  <span>{m.icon}</span>
                  <span className="text-sm font-medium text-gray-800">{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-between items-center mb-6 p-4 bg-gray-50 rounded-lg">
            <span className="text-gray-600">Subscription Amount</span>
            <span className="text-xl font-bold text-orange-600">₹750.00</span>
          </div>

          <div className="text-sm text-gray-500 mb-8">
            ⚠️ Payment is verified server-side. Your subscription activates only after successful payment confirmation.
          </div>

          <button
            onClick={handlePay}
            disabled={processing}
            className="w-full py-4 bg-orange-600 text-white rounded-lg font-medium text-lg hover:bg-orange-700 disabled:opacity-60 transition"
          >
            {processing ? "Processing Payment..." : "Pay ₹750.00 Now"}
          </button>
        </div>

        <div className="mt-6 text-center">
          <p className="text-gray-500 text-sm">
            Need help? Contact support at support@bangya.local
          </p>
        </div>
      </div>
    </main>
  );
}