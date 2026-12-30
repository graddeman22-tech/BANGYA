"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import Link from "next/link";
import { CheckCircle, MapPin } from "lucide-react";

interface Order {
  id: string;
  kitchen_name: string;
  kitchen_address: string;
  order_date: string;
  status: string;
  pickup_token?: string | null;
  pickup_token_expires_at?: string | null;
}

export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const mockOrders: Order[] = [
      {
        id: "ord-001",
        kitchen_name: "Home Kitchen",
        kitchen_address: "123 Main Street",
        order_date: new Date().toISOString().split("T")[0],
        status: "ready",
        pickup_token: "KITCHEN-7A2B",
        pickup_token_expires_at: new Date(Date.now() + 86400000).toISOString(),
      },
      {
        id: "ord-002",
        kitchen_name: "Spice Kitchen",
        kitchen_address: "456 Oak Avenue",
        order_date: new Date(Date.now() - 86400000).toISOString().split("T")[0],
        status: "picked_up",
        pickup_token: "SPICE-9C3D",
        pickup_token_expires_at: new Date(Date.now() - 43200000).toISOString(),
      },
    ];
    setOrders(mockOrders);
    setLoading(false);
  }, []);

  const statusColor = (status: string) => {
    switch (status) {
      case "picked_up":
        return "bg-green-100 text-green-700";
      case "ready":
        return "bg-orange-100 text-orange-700";
      case "preparing":
        return "bg-blue-100 text-blue-700";
      case "scheduled":
        return "bg-gray-100 text-gray-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <main className="min-h-screen bg-orange-50">
      <div className="px-4 py-4 bg-white shadow-sm sticky top-0 z-10">
        <Link href="/discover" className="text-orange-600 hover:underline">
          ← Back
        </Link>
      </div>

      <div className="px-4 py-8 max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-800 mb-6">My Orders & Pickup</h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 cursor-pointer hover:shadow-md transition group">
              <div className="flex justify-between items-start mb-3">
                <h3 className="font-bold text-gray-800">{order.kitchen_name}</h3>
                <span className={`text-xs font-medium px-2 py-1 rounded ${statusColor(order.status)}`}>
                  {order.status}
                </span>
              </div>
              <p className="text-sm text-gray-600 mb-3">{order.kitchen_address}</p>
              <div className="flex items-center gap-2 text-xs text-gray-500 mb-4">
                <MapPin size={14} />
                <span>{order.order_date}</span>
              </div>
              {order.status === "ready" && order.pickup_token && (
                <button
                  onClick={() => setSelected(order)}
                  className="w-full py-2 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition group-hover:bg-orange-700"
                >
                  Show Pickup Token
                </button>
              )}
            </div>
          ))}
        </div>

        {selected && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-2xl">
              <div className="bg-orange-50 rounded-xl p-6 mb-6">
                <CheckCircle size={48} className="text-orange-600 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-gray-800 mb-2">Pickup Token</h2>
                <p className="text-gray-600 text-sm">Show this code at the kitchen counter</p>
              </div>

              <div className="mb-6">
                <div className="flex items-center justify-center gap-2 bg-gray-100 p-4 border-2 border-dashed border-gray-300 rounded-lg mb-2">
                  <div className="font-mono text-3xl font-bold text-orange-600 tracking-widest">
                    {selected.pickup_token}
                  </div>
                </div>
                <p className="mt-4 text-sm text-gray-500">
                  Show this code at the kitchen counter
                </p>
              </div>

              <div className="space-y-2 text-left mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Kitchen</span>
                  <span className="text-gray-800 font-medium">{selected.kitchen_name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Address</span>
                  <span className="text-gray-800 text-xs">{selected.kitchen_address}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Date</span>
                  <span className="text-gray-800 font-medium">{selected.order_date}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Expires</span>
                  <span className="text-gray-800 font-medium">
                    {new Date(selected.pickup_token_expires_at || 0).toLocaleString()}
                  </span>
                </div>
              </div>

              <p className="text-xs text-gray-400 mb-6">
                Token is single-use and time-limited.
              </p>

              <button
                onClick={() => setSelected(null)}
                className="w-full py-3 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
