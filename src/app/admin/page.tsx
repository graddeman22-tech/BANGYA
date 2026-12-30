"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle, Clock, MapPin, Shield, Settings, Ticket, BarChart3, TrendingUp, TrendingDown, Users, Download, Menu, LayoutDashboard, MessageCircle } from "lucide-react";

interface KPI {
  title: string;
  value: string | number;
  change?: string;
  icon: React.ComponentType<{className?: string}>;
  trend?: "up" | "down" | "neutral";
}

interface KitchenItem {
  id: string;
  name: string;
  status: "verified" | "pending" | "suspended" | "active";
  commission_rate: number;
  city: string;
  created_at: string;
}

interface SupportTicket {
  id: string;
  subject: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: "open" | "in_progress" | "resolved" | "closed";
  entity_type: "customer" | "partner" | "admin";
  entity_id: string;
  created_at: string;
  acknowledged_by?: string;
}

interface RecentOrder {
  id: string;
  customer_name: string;
  kitchen_name: string;
  menu_item: string;
  amount: number;
  status: string;
  order_date: string;
}

export default function AdminPanel() {
  const [section, setSection] = useState<"overview" | "kitchens" | "tickets" | "config" | "ai" | "whatsApp" | "statements">("overview");
  const [kitchens, setKitchens] = useState<KitchenItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [kpis, setKpis] = useState<KPI[]>([]);

  // Load mock data
  useEffect(() => {
    const mockKPIs: KPI[] = [
      { title: "Total Orders", value: 1247, icon: BarChart3, trend: "up" },
      { title: "Active Subscriptions", value: 342, icon: Users, trend: "up" },
      { title: "Revenue This Month", value: 452800, icon: TrendingUp, change: "+12.5%", trend: "up" },
      { title: "Pending Kitchen Approvals", value: 23, icon: Clock, trend: "neutral" },
      { title: "Open Support Tickets", value: 15, icon: Ticket, change: "+3", trend: "up" },
    ];
    setKpis(mockKPIs);

    const mockKitchens: KitchenItem[] = [
      { id: "k1", name: "Home Kitchen", status: "pending", commission_rate: 10, city: "Mumbai", created_at: "2024-01-15" },
      { id: "k2", name: "Spice Kitchen", status: "verified", commission_rate: 10, city: "Delhi", created_at: "2024-01-10" },
      { id: "k3", name: "Mom's Kitchen", status: "suspended", commission_rate: 12, city: "Bangalore", created_at: "2024-01-05" },
    ];
    setKitchens(mockKitchens);

    const mockTickets: SupportTicket[] = [
      { id: "t1", subject: "Refund request for missed meal", priority: "high", status: "open", entity_type: "customer", entity_id: "c1", created_at: "2024-01-28" },
      { id: "t2", subject: "Partner onboarding query", priority: "medium", status: "in_progress", entity_type: "partner", entity_id: "p1", created_at: "2024-01-27" },
      { id: "t3", subject: "Duplicate payment issue", priority: "urgent", status: "open", entity_type: "customer", entity_id: "c2", created_at: "2024-01-26" },
    ];
    setTickets(mockTickets);
  }, []);

  const navLinks = [
    { href: "/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/kitchens", label: "Kitchen Partners", icon: Users },
    { href: "/admin/countries", label: "Countries & Cities", icon: MapPin },
    { href: "/admin/config", label: "Platform Config", icon: Settings },
    { href: "/admin/tickets", label: "Support Tickets", icon: Ticket },
    { href: "/admin/ai", label: "AI Insights", icon: Shield },
    { href: "/admin/whatsApp", label: "WhatsApp Sandbox", icon: MessageCircle },
    { href: "/admin/statements", label: "Statement Generator", icon: Download },
  ];

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="w-64 bg-gray-800 text-white min-h-screen flex flex-col">
          <div className="p-4 border-b border-gray-700">
            <h1 className="text-xl font-bold">Bangya Admin</h1>
          </div>
          <nav className="flex-1 p-2 space-y-1">
            {navLinks.map((link) => (
              <button
                key={link.href}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  section === link.href ? "bg-gray-700 text-white" : "text-gray-300 hover:bg-gray-600 hover:text-white"
                }`}
                onClick={() => setSection(link.href as any)}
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
            <h2 className="text-2xl font-bold mb-4">Bangya Administration</h2>
            <p className="text-gray-600">Manage your multi-country, multi-vertical food marketplace</p>
          </section>

          {/* Overview Section */}
          {section === "overview" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {kpis.map((kpi) => (
                <div key={kpi.title} className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <kpi.icon className="text-orange-500" />
                    <span className="text-xs text-gray-500">{kpi.title}</span>
                  </div>
                  <div className="text-2xl font-bold text-gray-800">{typeof kpi.value === "number" ? kpi.value.toLocaleString() : kpi.value}</div>
                  {kpi.change && <p className="text-sm text-orange-600">{kpi.change}</p>}
                  {kpi.trend === "up" && <CheckCircle className="text-green-500 text-xs mt-1" />
                  }{kpi.trend === "down" && <TrendingDown className="text-red-500 text-xs mt-1" />}
                </div>
              ))}
            </div>
          )}

          {/* Kitchen Partners Section */}
          {section === "kitchens" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Kitchen Partners</h2>
                <Link href="/partner/new" className="text-orange-600 hover:underline text-sm">
                  Add New Kitchen
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {kitchens.map((k) => (
                  <div key={k.id} className="bg-white rounded-xl shadow-sm p-4 border border-gray-200 hover:shadow-md transition">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-bold text-gray-800">{k.name}</h3>
                      <span className={`text-xs font-medium px-2 py-1 rounded ${
                        k.status === "verified" ? "bg-green-100 text-green-700" :
                        k.status === "pending" ? "bg-yellow-100 text-yellow-700" :
                        k.status === "suspended" ? "bg-red-100 text-red-700" :
                        "bg-gray-100 text-gray-700"
                      }`}>
                        {k.status}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">Commission: {k.commission_rate}%</p>
                    <p className="text-sm text-gray-500">City: {k.city}</p>
                    <p className="text-xs text-gray-400">Added: {k.created_at}</p>
                  </div>
                ))}
                {kitchens.length === 0 && (
                  <div className="col-span-3 text-center py-8 text-gray-500">
                    No kitchen partners found
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Kitchen Verification Actions */}
          {section === "kitchens" && (
            <div className="mt-6 p-4 bg-white rounded-xl shadow-sm border border-gray-200">
              <h3 className="font-bold mb-4">Approve / Reject Kitchen</h3>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => alert("Approve Home Kitchen")} className="flex-1 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition">
                  Approve
                </button>
                <button onClick={() => alert("Reject Kitchen Application")} className="flex-1 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition">
                  Reject
                </button>
              </div>
            </div>
          )}

          {/* Tickets Section */}
          {section === "tickets" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Support Tickets</h2>
                <span className="text-sm text-gray-500">Total: {tickets.length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {tickets.map((t) => (
                  <div key={t.id} className={`p-3 rounded-lg border ${t.priority === "urgent" ? "border-red-500" : t.priority === "high" ? "border-orange-500" : t.priority === "medium" ? "border-yellow-500" : "border-gray-500"} ${t.status === "open" ? "bg-red-50" : t.status === "in_progress" ? "bg-yellow-50" : "bg-green-50"}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-medium text-gray-800 truncate line-clamp-1">{t.subject}</h4>
                        <p className="text-xs text-gray-500 line-clamp-1">{t.created_at}</p>
                      </div>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${t.priority === "urgent" ? "bg-red-100 text-red-800" : t.priority === "high" ? "bg-orange-100 text-orange-800" : t.priority === "medium" ? "bg-yellow-100 text-yellow-800" : "bg-gray-100 text-gray-800"}`}>
                        {t.priority}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 truncate line-clamp-1">{t.entity_type}: {t.entity_id}</p>
                    {t.status === "open" && (
                      <button className="mt-2 w-full py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-300 transition">
                        View Details
                      </button>
                    )}
                  </div>
                ))}
                {tickets.length === 0 && (
                  <div className="col-span-3 text-center py-8 text-gray-500">
                    No tickets found
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AI Insights Section */}
          {section === "ai" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold mb-4">AI Insights & Anomaly Alerts</h2>
              <p className="text-gray-500">AI-powered analytics for partners and administration</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800 mb-2">Partner Forecasting</h4>
                  <p className="text-sm text-gray-500">Daily prep count & demand forecast based on active subscriptions</p>
                  <p className="text-xs text-orange-500">⚠️ Capacity alert: 3 kitchens near max capacity</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800 mb-2">Ticket Auto-Triage</h4>
                  <p className="text-sm text-gray-500">Unusual refund pattern detected - 3 cases this week</p>
                  <p className="text-xs text-orange-500">Auto-summary generated for 5 open tickets</p>
                </div>
              </div>
            </div>
          )}

          {/* Platform Config Section */}
          {section === "config" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold mb-4">Platform Configuration</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Default Commission Rate</h4>
                  <p className="text-2xl font-bold text-orange-600">10%</p>
                  <p className="text-xs text-gray-500">Platform commission on all orders</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Default Discovery Radius</h4>
                  <p className="text-2xl font-bold text-orange-600">1 KM</p>
                  <p className="text-xs text-gray-500">Maximum distance for kitchen discovery</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">Payout Cycle</h4>
                  <p className="text-2xl font-bold text-orange-600">Weekly</p>
                  <p className="text-xs text-gray-500">Settlements processed every 7 days</p>
                </div>
                <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
                  <h4 className="font-semibold text-gray-800">GST Rate</h4>
                  <p className="text-2xl font-bold text-orange-600">0%</p>
                  <p className="text-xs text-gray-500">Default GST rate (configurable per country)</p>
                </div>
              </div>
            </div>
          )}

          {/* WhatsApp Sandbox Section */}
          {section === "whatsApp" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold mb-4">WhatsApp Sandbox Simulator</h2>
              <p className="text-gray-500">Test all WhatsApp commands without live keys</p>
              <div className="grid grid-cols-1 gap-3">
                <button className="flex-1 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition">
                  Test Customer: Subscription Balance
                </button>
                <button className="flex-1 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition">
                  Test Partner: Weekly Ledger
                </button>
                <button className="flex-1 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition">
                  Test Admin: Daily Summary
                </button>
              </div>
              <div className="mt-4 p-4 bg-gray-800 text-white rounded-lg">
                <p className="text-sm">Sandbox messages logged to whatsapp_logs table</p>
                <p className="text-xs mt-2">No live WhatsApp API keys required</p>
              </div>
            </div>
          )}

          {/* Statement Generator Section */}
          {section === "statements" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold mb-4">Statement Generator</h2>
              <p className="text-gray-500">Generate PDF statements for customers and partners</p>
              <div className="grid grid-cols-1 gap-3">
                <select className="py-2 border rounded-lg">
                  <option value="order_summary">Customer Order Summary</option>
                  <option value="settlement_ledger">Partner Settlement Ledger</option>
                  <option value="payment_receipt">Payment Receipt</option>
                  <option value="subscription_statement">Subscription Statement</option>
                </select>
              </div>
              <div className="mt-4">
                <input type="text" className="w-full py-2 border rounded-lg placeholder-gray-400" placeholder="Entity ID" />
                <select className="w-full py-2 border rounded-lg mt-2">
                  <option value="customer">Customer</option>
                  <option value="partner">Partner</option>
                </select>
              </div>
              <button className="w-full py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 mt-2 transition">
                Generate PDF Statement
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}