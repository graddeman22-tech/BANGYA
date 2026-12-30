"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

interface Kitchen {
  id: string;
  name: string;
  partner_id: string;
  status: string;
  address: string;
  commission_rate: number;
  created_at: string;
}

interface SupportTicket {
  id: string;
  subject: string;
  priority: string;
  status: string;
  customer_id: string;
  created_at: string;
}

export default function AdminPage() {
  const [kitchens, setKitchens] = useState<Kitchen[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [commission, setCommission] = useState(10);
  const [activeTab, setActiveTab] = useState<"kitchens" | "tickets" | "settings">("kitchens");

  useEffect(() => {
    const mockKitchens: Kitchen[] = [
      { id: "k1", name: "Home Kitchen", partner_id: "p1", status: "verified", address: "123 Main St", commission_rate: 10, created_at: new Date().toISOString() },
      { id: "k2", name: "Spice Kitchen", partner_id: "p2", status: "pending", address: "456 Oak Ave", commission_rate: 10, created_at: new Date().toISOString() },
      { id: "k3", name: "Mom's Kitchen", partner_id: "p3", status: "suspended", address: "789 Pine Rd", commission_rate: 12, created_at: new Date().toISOString() },
    ];
    setKitchens(mockKitchens);

    const mockTickets: SupportTicket[] = [
      { id: "t1", subject: "Refund request for missed meal", priority: "high", status: "open", customer_id: "c1", created_at: new Date().toISOString() },
      { id: "t2", subject: "Partner onboarding query", priority: "medium", status: "open", customer_id: "c2", created_at: new Date().toISOString() },
    ];
    setTickets(mockTickets);
  }, []);

  const approveKitchen = (id: string) => {
    setKitchens((prev) => prev.map((k) => (k.id === id ? { ...k, status: "verified" } : k)));
  };

  const suspendKitchen = (id: string) => {
    setKitchens((prev) => prev.map((k) => (k.id === id ? { ...k, status: "suspended" } : k)));
  };

  const closeTicket = (id: string) => {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: "closed" } : t)));
  };

  return (
    <main className="min-h-screen bg-orange-50">
      <div className="px-4 py-4 bg-white shadow-sm sticky top-0 z-10">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-bold text-orange-600">Admin Dashboard</h1>
          <Link href="/" className="text-sm text-gray-500 hover:text-orange-600">Home</Link>
        </div>
        <div className="flex gap-4 mt-3">
          {(["kitchens", "tickets", "settings"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition capitalize ${
                activeTab === tab ? "bg-orange-600 text-white" : "text-gray-600 hover:bg-orange-100"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-8 max-w-5xl mx-auto">
        {activeTab === "kitchens" && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
              <h2 className="font-bold text-gray-800">Kitchen Verification</h2>
              <span className="text-xs text-gray-500">{kitchens.length} total</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="px-4 py-2">Name</th>
                    <th className="px-4 py-2">Address</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Commission %</th>
                    <th className="px-4 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {kitchens.map((k) => (
                    <tr key={k.id} className="border-b border-gray-100">
                      <td className="px-4 py-3 font-medium text-gray-800">{k.name}</td>
                      <td className="px-4 py-3 text-gray-600 text-xs">{k.address}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          k.status === "verified" ? "bg-green-100 text-green-700" :
                          k.status === "pending" ? "bg-yellow-100 text-yellow-700" :
                          "bg-red-100 text-red-700"
                        }`}>
                          {k.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-700">{k.commission_rate}%</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          {k.status === "pending" && (
                            <button onClick={() => approveKitchen(k.id)} className="px-3 py-1 bg-green-600 text-white rounded text-xs font-medium hover:bg-green-700">
                              Approve
                            </button>
                          )}
                          {k.status !== "suspended" && (
                            <button onClick={() => suspendKitchen(k.id)} className="px-3 py-1 bg-red-600 text-white rounded text-xs font-medium hover:bg-red-700">
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "tickets" && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h2 className="font-bold text-gray-800">Support Tickets</h2>
            </div>
            <div className="space-y-3 p-4">
              {tickets.map((t) => (
                <div key={t.id} className="p-4 border border-gray-200 rounded-lg">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-semibold text-gray-800">{t.subject}</h3>
                    <span className={`text-xs font-medium px-2 py-1 rounded ${
                      t.priority === "high" ? "bg-red-100 text-red-700" :
                      t.priority === "medium" ? "bg-yellow-100 text-yellow-700" :
                      "bg-gray-100 text-gray-700"
                    }`}>
                      {t.priority}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-3">Customer: {t.customer_id} • {t.created_at}</p>
                  {t.status === "open" && (
                    <button onClick={() => closeTicket(t.id)} className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm font-medium hover:bg-gray-900 transition">
                      Close Ticket
                    </button>
                  )}
                  {t.status === "closed" && (
                    <span className="text-xs text-gray-500">Closed</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "settings" && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="font-bold text-gray-800 mb-4">Platform Commission Settings</h2>
            <div className="max-w-md">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Default Commission Rate (%)
              </label>
              <input
                type="number"
                value={commission}
                onChange={(e) => setCommission(parseInt(e.target.value) || 0)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none"
              />
              <p className="text-xs text-gray-500 mt-2">
                This rate applies to all new kitchen partnerships by default.
              </p>
              <button className="mt-4 px-6 py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition">
                Save Settings
              </button>
            </div>

            <div className="mt-8 border-t border-gray-200 pt-6">
              <h3 className="font-bold text-gray-800 mb-2">Audit Logs</h3>
              <p className="text-sm text-gray-500">All admin actions are logged for compliance and traceability.</p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
