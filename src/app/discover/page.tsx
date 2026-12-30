"use client";

import { useState, useEffect } from "react";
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
  distance_meters?: number;
}

export default function DiscoverPage() {
  const { user } = useAuth();
  const [kitchens, setKitchens] = useState<Kitchen[]>([]);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        fetchKitchens(pos.coords.latitude, pos.coords.longitude);
      },
      () => setError("Location access denied. Please enter location manually.")
    );
  }, []);

  const fetchKitchens = async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/kitchens/nearby?lat=${lat}&lng=${lng}&radius=1000`);
      const data = await res.json();
      setKitchens(data.kitchens || []);
    } catch (err) {
      setError("Failed to load kitchens");
    } finally {
      setLoading(false);
    }
  };

  const formatDistance = (meters?: number) => {
    if (!meters) return "";
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
  };

  const formatPaise = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

  return (
    <main className="min-h-screen bg-orange-50">
      <div className="px-4 py-6 bg-white shadow-sm sticky top-0 z-10">
        <div className="flex items-center gap-4 mb-2">
          <h1 className="text-xl font-bold text-orange-600">Bangya</h1>
          <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded">
            Ghar Jaisa Khana
          </span>
        </div>
        <p className="text-sm text-gray-500">
          Kitchens within 1 KM of your location • Pickup only, no delivery fees
        </p>
      </div>

      {!location && <div className="text-center py-20">
        <p className="text-gray-600">Getting your location...</p>
      </div>}

      {error && !location && <div className="text-center py-20 text-gray-600">{error}</div>}

      {location && loading && <div className="text-center py-20 text-gray-600">Loading kitchens...</div>}

      {location && !loading && (
        <div className="px-4 py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {kitchens.map((k) => (
              <div key={k.id} className="bg-white rounded-xl shadow-sm p-4 border border-gray-100 hover:shadow-md transition">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold text-gray-800">{k.name}</h3>
                  <span className="text-xs font-medium bg-green-100 text-green-700 px-2 py-1 rounded">
                    {k.status}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mb-2">{k.address}</p>
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-3">
                  <span>📍 {formatDistance(k.distance_meters)}</span>
                  <span className="hidden md:inline">•</span>
                  <span>📞 {k.phone}</span>
                </div>
                <Link
                  href={`/kitchen/${k.id}`}
                  className="w-full py-2.5 bg-orange-600 text-white rounded-lg text-center text-sm font-medium hover:bg-orange-700 transition"
                >
                  View Menu & Subscribe
                </Link>
              </div>
            ))}
            {kitchens.length === 0 && (
              <div className="col-span-3 text-center py-12">
                <p className="text-gray-500">No kitchens found within 1 KM.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
