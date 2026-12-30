"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import Link from "next/link";

export default function Home() {
  const { user, loading } = useAuth();

  useEffect(() => {
    // Placeholder for future client-side auth initialization
  }, [user]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">Loading...</div>
  );

  return (
    <main className="min-h-screen bg-gradient-to-b from-orange-50 to-white">
      <section className="px-4 py-16 text-center">
        <h1 className="text-4xl font-bold text-orange-600 mb-2">Bangya</h1>
        <p className="text-lg text-gray-600 mb-8">Ghar Jaisa Khana, Har Roz</p>
        <p className="text-gray-500 mb-8 max-w-2xl mx-auto">
          Discover home-style meals from nearby home kitchens within 1 KM. Subscribe for 15 days or a month, pay upfront, and pick up your meals directly from the kitchen.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {user ? (
            <>
              <Link href="/discover" className="px-6 py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition">
                Find Kitchens Near Me
              </Link>
              <Link href="/orders" className="px-6 py-3 border border-orange-600 text-orange-600 rounded-lg font-medium hover:bg-orange-50 transition">
                My Orders
              </Link>
            </>
          ) : (
            <>
              <Link href="/auth" className="px-6 py-3 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition">
                Get Started
              </Link>
              <Link href="/partner" className="px-6 py-3 border border-orange-600 text-orange-600 rounded-lg font-medium hover:bg-orange-50 transition">
                Become a Kitchen Partner
              </Link>
            </>
          )}
          <Link href="/admin" className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition">
            Admin Dashboard
          </Link>
        </div>
      </section>

      <section className="px-4 py-12 bg-white">
        <h2 className="text-2xl font-semibold text-center mb-8">How It Works</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 max-w-4xl mx-auto">
          {[
            { step: "01", title: "Discover", desc: "Find eligible kitchens within 1 KM of your location" },
            { step: "02", title: "Subscribe", desc: "Choose a 15-day or monthly meal plan" },
            { step: "03", title: "Pay", desc: "Secure upfront payment verified server-side" },
            { step: "04", title: "Pickup", desc: "Collect meals with your OTP/QR code" },
          ].map((item) => (
            <div key={item.step} className="text-center p-6 bg-orange-50 rounded-xl">
              <div className="text-3xl font-bold text-orange-600 mb-2">{item.step}</div>
              <h3 className="font-semibold mb-1">{item.title}</h3>
              <p className="text-sm text-gray-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
