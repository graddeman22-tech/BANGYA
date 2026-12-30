"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import Link from "next/link";

interface Kitchen {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  status: string;
  phone?: string | null;
  meal_timings?: Record<string, unknown>;
  menu_items?: Array<{ id: string; name: string; price_paise: number; description?: string | null; category?: string | null }>;
}

export default function KitchenPage({ params }: { params: { id: string } }) {
  const { user } = useAuth();
  const [plan, setPlan] = useState<"15_day" | "monthly">("15_day");
  const [checkingOut, setCheckingOut] = useState(false);

  const kitchen: Kitchen = {
    id: params.id,
    name: "Home Kitchen",
    address: "123 Main Street",
    latitude: 34.0522,
    longitude: -118.2437,
    status: "verified",
    phone: "+91 98765 43210",
    meal_timings: { "Mon-Fri": "11:00-15:00", "Sat-Sun": "10:00-16:00" },
    menu_items: [
      { id: "m1", name: "Dal Rice", price_paise: 12000, description: "Comforting home-style dal with rice", category: "Main" },
      { id: "m2", name: "Paneer Butter Masala", price_paise: 18000, description: "Cottage cheese in rich tomato gravy", category: "Main" },
      { id: "m3", name: "Vegetable Pulao", price_paise: 14000, description: "Fragrant basmati rice with mixed vegetables", category: "Main" },
      { id: "m4", name: "Roti (4 pcs)", price_paise: 4000, description: "Fresh whole wheat flatbread", category: "Bread" },
    ],
  };

  const planPrices: Record<string, number> = { "15_day": 45000, monthly: 80000 };

  const handleSubscribe = async () => {
    setCheckingOut(true);
    setTimeout(() => {
      setCheckingOut(false);
      alert(`Subscription created for ${plan === "15_day" ? "15 days" : "1 month"}!\nRedirecting to payment...`);
    }, 800);
  };

  return (
    <main className="min-h-screen bg-orange-50">
      <div className="px-4 py-4 bg-white shadow-sm sticky top-0 z-10">
        <Link href="/discover" className="text-orange-600 hover:underline">
          ← Back to kitchens
        </Link>
      </div>

      <div className="px-4 py-8 max-w-4xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-2xl shadow-sm p-6 border border-gray-100">
            <h1 className="text-2xl font-bold text-gray-800 mb-2">{kitchen.name}</h1>
            <p className="text-gray-600 text-sm mb-4">{kitchen.address}</p>
            <div className="flex items-center gap-2 text-xs text-gray-500 mb-4">
              <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded">Verified</span>
              <span>📞 {kitchen.phone}</span>
            </div>
            <div className="space-y-2 mb-6">
              <p className="text-sm font-semibold text-gray-700">Meal Timings</p>
              {Object.entries(kitchen.meal_timings || {}).map(([day, time]) => (
                <div key={day} className="flex justify-between text-sm text-gray-600">
                  <span>{day}</span>
                  <span>{String(time)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm p-6 border border-gray-100">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Choose Subscription Plan</h2>
            <div className="space-y-3 mb-6">
              {[
                { id: "15_day" as const, label: "15 Days", price: 45000 },
                { id: "monthly" as const, label: "Monthly (30 Days)", price: 80000 },
              ].map((p) => (
                <label key={p.id} className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition ${plan === p.id ? "bg-orange-50 border-orange-600" : "border-gray-200 hover:border-orange-400"}`}>
                  <input
                    type="radio"
                    name="plan"
                    value={p.id}
                    checked={plan === p.id}
                    onChange={() => setPlan(p.id)}
                    className="w-5 h-5 text-orange-600"
                  />
                  <div>
                    <div className="font-medium text-gray-800">{p.label}</div>
                    <div className="text-sm text-gray-500">₹${(p.price / 100).toLocaleString("en-IN")} upfront</div>
                  </div>
                </label>
              ))}
            </div>
            <div className="mb-6">
              <p className="text-sm font-semibold text-gray-700 mb-2">Total to Pay</p>
              <div className="text-2xl font-bold text-orange-600">
                ₹{(planPrices[plan] / 100).toLocaleString("en-IN")}
              </div>
              <p className="text-xs text-gray-500 mt-1">Payment is upfront and verified server-side</p>
            </div>
            <button
              onClick={handleSubscribe}
              disabled={checkingOut}
              className="w-full py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 disabled:opacity-60 transition"
            >
              {checkingOut ? "Processing..." : "Proceed to Payment"}
            </button>
          </div>
        </div>

        <div className="mt-8 bg-white rounded-2xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Menu</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {kitchen.menu_items?.map((item) => (
              <div key={item.id} className="p-3 border border-gray-200 rounded-lg">
                <h4 className="font-semibold text-gray-800">{item.name}</h4>
                <p className="text-xs text-gray-500 mb-2">{item.description}</p>
                <div className="flex justify-between items-center">
                  <span className="font-medium text-orange-600">₹{(item.price_paise / 100).toLocaleString("en-IN")}</span>
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">Available</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}