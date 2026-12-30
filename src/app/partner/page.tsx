"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

interface Order {
  id: string;
  customer_name: string;
  kitchen_name: string;
  menu_item_name: string;
  order_date: string;
  status: string;
  pickup_token: string;
}

interface LedgerEntry {
  id: string;
  transaction_type: string;
  gross_paise: number;
  commission_paise: number;
  net_paise: number;
  created_at: string;
}

export default function PartnerPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [activeTab, setActiveTab] = useState<"orders" | "ledger">("orders");

  useEffect(() => {
    const mockOrders: Order[] = [
      { id: "ord-001", customer_name: "Priya S.", kitchen_name: "Home Kitchen", menu_item_name: "Dal Rice", order_date: new Date().toISOString().split("T")[0], status: "ready", pickup_token: "KITCHEN-7A2B" },
      { id: "ord-002", customer_name: "Rahul M.", kitchen_name: "Home Kitchen", menu_item_name: "Paneer Butter Masala", order_date: new Date().toISOString().split("T")[0], status: "preparing", pickup_token: "KITCHEN-8C3D" },
      { id: "ord-003", customer_name: "Anita K.", kitchen_name: "Home Kitchen", menu_item_name: "Vegetable Pulao", order_date: new Date(Date.now() - 86400000).toISOString().split("T")[0], status: "picked_up", pickup_token: "KITCHEN-4E1F" },
    ];
    setOrders(mockOrders);

    const mockLedger: LedgerEntry[] = [
      { id: "l1", transaction_type: "sale", gross_paise: 120000, commission_paise: 12000, net_paise: 108000, created_at: new Date(Date.now() - 86400000).toISOString() },
      { id: "l2", transaction_type: "sale", gross_paise: 180000, commission_paise: 18000, net_paise: 162000, created_at: new Date(Date.now() - 86400000).toISOString() },
    ];
    setLedger(mockLedger);
  }, []);

  const formatPaise = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  const markReady = (id: string) => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: "ready" } : o)));
  };

  return (
    <main className="min-h-screen bg-orange-50">
      <div className="px-4 py-4 bg-white shadow-sm sticky top-0 z-10">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-bold text-orange-600">Kitchen Partner Dashboard</h1>
          <Link href="/" className="text-sm text-gray-500 hover:text-orange-600">Home</Link>
        </div>
        <div className="flex gap-4 mt-3">
          {(["orders", "ledger"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition capitalize ${
                activeTab === tab ? "bg-orange-600 text-white" : "text-gray-600 hover:bg-orange-100"
              }`}
            >
              {tab === "orders" ? "Orders & Pickup" : "Weekly Ledger"}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-8 max-w-4xl mx-auto">
        {activeTab === "orders" ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {orders.map((order) => (
              <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold text-gray-800">{order.menu_item_name}</h3>
                  <span className={`text-xs font-medium px-2 py-1 rounded ${
                    order.status === "picked_up" ? "bg-green-100 text-green-700" :
                    order.status === "ready" ? "bg-orange-100 text-orange-700" :
                    "bg-blue-100 text-blue-700"
                  }`}>
                    {order.status}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mb-1">Customer: {order.customer_name}</p>
                <p className="text-xs text-gray-500 mb-3">Date: {order.order_date}</p>
                {order.status !== "picked_up" && order.status !== "cancelled" && (
                  <button
                    onClick={() => markReady(order.id)}
                    className="w-full py-2.5 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition"
                  >
                    {order.status === "ready" ? "Mark as Picked Up" : "Mark Meal Ready"}
                  </button>
                )}
                {order.status === "ready" && (
                  <p className="text-xs text-gray-500 mt-2">
                    Pickup token for customer verification: <span className="font-mono font-bold text-orange-600">{order.pickup_token}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
              <div>
                <h2 className="font-bold text-gray-800">This Week's Ledger</h2>
                <p className="text-xs text-gray-500">Weekly settlement: Mon-Sun</p>
              </div>
              <button className="py-2 px-4 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition">
                Generate Settlement
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="px-4 py-2">Type</th>
                    <th className="px-4 py-2">Gross</th>
                    <th className="px-4 py-2">Commission</th>
                    <th className="px-4 py-2">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((entry) => (
                    <tr key={entry.id} className="border-b border-gray-100">
                      <td className="px-4 py-3 text-gray-700 capitalize">{entry.transaction_type}</td>
                      <td className="px-4 py-3 text-gray-800">{formatPaise(entry.gross_paise)}</td>
                      <td className="px-4 py-3 text-gray-500">{formatPaise(entry.commission_paise)}</td>
                      <td className="px-4 py-3 font-semibold text-green-700">{formatPaise(entry.net_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
