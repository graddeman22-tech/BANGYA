"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle, Clock, Check, Menu, Plus, Download, BarChart3, TrendingUp, Users, CreditCard, Calendar, LogOut, Shield } from "lucide-react";

interface MealSlot {
  id: string;
  name: string;
  description: string;
  price: number;
  price_currency: string;
  capacity: number;
  available: number;
  status: "available" | "unavailable" | "fully_booked";
  image_url?: string;
}

interface SettlementRecord {
  id: string;
  period_start: string;
  period_end: string;
  gross_amount: number;
  currency_code: string;
  platform_fee: number;
  net_amount: number;
  status: "pending" | "processed" | "failed";
  paid_out_at?: string;
}

interface Order {
  id: string;
  customer_name: string;
  menu_item: string;
  slot_name: string;
  amount: number;
  currency_code: string;
  status: "preparing" | "ready" | "out_for_pickup" | "completed" | "cancelled";
  order_date: string;
  pickup_token?: string;
  expires_at?: string;
}

export default function PartnerDashboard() {
  const [view, setView] = useState<"orders" | "capacity" | "ledger" | "profile">("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [mealSlots, setMealSlots] = useState<MealSlot[]>([]);
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Load mock data
  useEffect(() => {
    const mockOrders: Order[] = [
      { id: "o1", customer_name: "Anita R.", menu_item: "Butter Chicken", slot_name: "Lunch Special", amount: 280, currency_code: "INR", status: "completed", order_date: "2024-01-28" },
      { id: "o2", customer_name: "Rahul S.", menu_item: "Paneer Tikka", slot_name: "Dinner Special", amount: 320, currency_code: "INR", status: "out_for_pickup", order_date: "2024-01-28" },
      { id: "o3", customer_name: "Priya M.", menu_item: "Masala Dosa", slot_name: "Breakfast", amount: 180, currency_code: "INR", status: "completed", order_date: "2024-01-27" },
      { id: "o4", customer_name: "Vikram K.", menu_item: "Gulab Jamun", slot_name: "Sweets", amount: 120, currency_code: "INR", status: "completed", order_date: "2024-01-26" },
      { id: "o5", customer_name: "Sneha P.", menu_item: "Rajma Chawal", slot_name: "Lunch Special", amount: 250, currency_code: "INR", status: "preparing", order_date: "2024-01-29" },
    ];

    const mockMealSlots: MealSlot[] = [
      { id: "s1", name: "Breakfast", description: "Morning meals", price: 150, price_currency: "INR", capacity: 30, available: 25, status: "available" },
      { id: "s2", name: "Lunch Special", description: "Main course lunch", price: 280, price_currency: "INR", capacity: 50, available: 45, status: "available" },
      { id: "s3", name: "Dinner Special", description: "Premium dinner", price: 350, price_currency: "INR", capacity: 40, available: 35, status: "available" },
      { id: "s4", name: "Sweets", description: "Desserts", price: 120, price_currency: "INR", capacity: 20, available: 15, status: "available" },
    ];

    const mockSettlements: SettlementRecord[] = [
      { id: "st1", period_start: "2024-01-01", period_end: "2024-01-07", gross_amount: 15000, currency_code: "INR", platform_fee: 1500, net_amount: 13500, status: "processed", paid_out_at: "2024-01-10" },
      { id: "st2", period_start: "2024-01-08", period_end: "2024-01-14", gross_amount: 18200, currency_code: "INR", platform_fee: 1820, net_amount: 16380, status: "pending" },
      { id: "st3", period_start: "2024-01-15", period_end: "2024-01-21", gross_amount: 21500, currency_code: "INR", platform_fee: 2150, net_amount: 19350, status: "processed", paid_out_at: "2024-01-24" },
      { id: "st4", period_start: "2024-01-22", period_end: "2024-01-28", gross_amount: 24800, currency_code: "INR", platform_fee: 2480, net_amount: 22320, status: "processed" },
    ];

    setOrders(mockOrders);
    setMealSlots(mockMealSlots);
    setSettlements(mockSettlements);
  }, []);

  const navLinks = [
    { href: "/partner", label: "Orders", icon: CreditCard, active: view === "orders" },
    { href: "/partner/capacity", label: "Capacity", icon: Calendar, active: view === "capacity" },
    { href: "/partner/ledger", label: "Settlement Ledger", icon: Download, active: view === "ledger" },
    { href: "/partner/profile", label: "Profile", icon: Users, active: view === "profile" },
  ];

  const orderStatusStyles = {
    preparing: "bg-yellow-100 text-yellow-800",
    ready: "bg-green-100 text-green-800",
    "out_for_pickup": "bg-blue-100 text-blue-800",
    completed: "bg-green-100 text-green-800",
    cancelled: "bg-red-100 text-red-800",
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="w-64 bg-gray-800 text-white min-h-screen flex flex-col">
          <div className="p-4 border-b border-gray-700">
            <h1 className="text-xl font-bold">Partner Dashboard</h1>
          </div>
          <nav className="flex-1 p-2 space-y-1">
            {navLinks.map((link) => (
              <button
                key={link.href}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  link.active ? "bg-gray-700 text-white" : "text-gray-300 hover:bg-gray-600 hover:text-white"
                }`}
                onClick={() => setView(link.href as any)}
              >
                <link.icon className="w-4 h-4" />
                <span>{link.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main content */}
        <div className="flex-1 p-6 overflow-y-auto">
          <section className="mb-6">
            <h2 className="text-2xl font-bold mb-4">Partner Dashboard</h2>
            <p className="text-gray-600">Manage your home kitchen orders and capacity</p>
          </section>

          {/* Orders View */}
          {view === "orders" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">My Orders</h2>
                <span className="text-sm text-gray-500">Total: {orders.length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {orders.map((o) => (
                  <div key={o.id} className="bg-white rounded-xl shadow-sm p-4 border border-gray-200 hover:shadow-md transition">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-gray-800">{o.customer_name}</h3>
                        <p className="text-xs text-gray-500">{o.menu_item}</p>
                        <p className="text-xs text-gray-500">{o.slot_name}</p>
                        <p className="text-xs text-gray-400">{o.order_date}</p>
                      </div>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${orderStatusStyles[o.status]}`}>
                        {o.status}
                      </span>
                    </div>
                    {o.status === "out_for_pickup" && (
                      <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                        <p className="text-sm font-medium text-blue-800">Ready for pickup</p>
                        {o.pickup_token && (
                          <div className="mt-2">
                            <p className="text-xs text-gray-600">Pickup Token: <strong>{o.pickup_token}</strong></p>
                            {o.expires_at && (
                              <p className="text-xs text-gray-500">Expires: {o.expires_at}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {orders.length === 0 && (
                  <div className="col-span-3 text-center py-8 text-gray-500">
                    No orders found
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Capacity View */}
          {view === "capacity" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Daily Capacity</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {mealSlots.map((slot) => (
                  <div key={slot.id} className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                    <h3 className="font-bold text-gray-800">{slot.name}</h3>
                    <p className="text-sm text-gray-500">{slot.description}</p>
                    <div className="mt-3">
                      <p className="text-xs text-gray-400">Capacity: {slot.available} / {slot.capacity}</p>
                      <div className="mt-2 h-2 rounded-full bg-gray-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            slot.status === "fully_booked" ? "bg-red-600" :
                            slot.status === "unavailable" ? "bg-gray-400" :
                            slot.available / slot.capacity > 0.8 ? "bg-orange-500" :
                            "bg-green-500"
                          }`} style={{ width: `${(slot.available / slot.capacity) * 100}%` }} />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">${slot.price} ${slot.price_currency}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 pt-6 border-t border-gray-200">
                <h3 className="font-medium text-gray-700 mb-2">Today's Revenue</h3>
                <p className="text-3xl font-bold text-orange-600">₹{orders.filter(o => o.status === "completed").reduce((sum, o) => sum + o.amount, 0)}</p>
              </div>
            </div>
          )}

          {/* Settlement Ledger View */}
          {view === "ledger" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Settlement Ledger</h2>
                <span className="text-sm text-gray-500">Total: {settlements.length} periods</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {settlements.map((s) => (
                  <div key={s.id} className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                    <div className="flex items-between justify-between mb-2">
                      <h4 className="font-bold text-gray-800">{s.period_start} - {s.period_end}</h4>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${s.status === "pending" ? "bg-yellow-100 text-yellow-800" : s.status === "processed" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-800"}`}>
                        {s.status}
                      </span>
                    </div>
                    <div className="text-2xl font-bold text-orange-600">{s.gross_amount} ${s.currency_code}</div>
                    <div className="text-sm text-gray-500">Platform Fee: {s.platform_fee} ${s.currency_code}</div>
<div className={`mt-2 text-lg font-medium ${s.status === "processed" ? "text-green-600" : "text-orange-600"}`}>
                      Net Amount: {s.net_amount} ${s.currency_code}
                    </div>
                    {s.paid_out_at && (
                      <p className="text-xs text-gray-400 mt-1">Paid out: {s.paid_out_at}</p>
                    )}
                  </div>
                ))}
                {settlements.length === 0 && (
                  <div className="col-span-3 text-center py-8 text-gray-500">
                    No settlements found
                  </div>
                )}
              </div>
              <div className="mt-6 pt-6 border-t border-gray-200">
                <button className="w-full py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition">
                  Download Settlement PDF
                </button>
              </div>
            </div>
          )}

          {/* Profile View */}
          {view === "profile" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold">Partner Profile</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Kitchen Name</h4>
                  <p className="text-2xl text-gray-600">Spice Kitchen</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Commission Rate</h4>
                  <p className="text-2xl text-orange-600">10%</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Active Subscriptions</h4>
                  <p className="text-2xl text-gray-600">342</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Total Earnings</h4>
                  <p className="text-2xl text-orange-600">₹2,45,800</p>
                </div>
              </div>
              <div className="mt-6 pt-6 border-t border-gray-200">
                <button className="w-full py-3 bg-gray-700 text-white rounded-lg font-medium hover:bg-gray-600 transition">
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}