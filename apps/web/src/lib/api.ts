'use client';

// All API routes are served by this Next.js app under /api/v1, so requests
// always stay same-origin. An external NEXT_PUBLIC_API_URL is intentionally
// ignored: stale values (e.g. localhost) silently break deployed forms.
const API_BASE = '/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

async function rawFetch(path: string, options: RequestOptions = {}) {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  return fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
    body:
      options.body === undefined
        ? undefined
        : options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body),
  });
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string; details?: unknown };
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await rawFetch(path, options);
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach BANGYA servers. Check your connection and try again.'
    );
  }

  const json = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!json || typeof json !== 'object') {
    throw new ApiClientError(
      res.status,
      res.status === 404 ? 'NOT_FOUND' : 'SERVER_ERROR',
      res.status === 404
        ? 'This BANGYA service is not available. Please try again in a moment.'
        : 'BANGYA servers returned an unexpected response. Please try again.'
    );
  }

  if (!res.ok || !json.success) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'REQUEST_FAILED',
      json?.error?.message ?? 'Something went wrong',
      json?.error?.details
    );
  }

  return json.data as T;
}

export interface PlatformSummary {
  approvedKitchens: number;
  verifiedPartners: number;
  activeMealSlots: number;
  sundaySpecialCount: number;
  maxRadiusMeters: number;
  deliveryFeePaise: number;
  pilotLocality: { name: string; lat: number; lng: number };
}

export interface DiscoveredKitchen {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  coverImageUrl: string | null;
  locality: string;
  city: string;
  lat: number;
  lng: number;
  cuisineTags: string[];
  dietTypes: string[];
  hygieneScore: number | null;
  fssaiVerified: boolean;
  avgRating: number;
  reviewCount: number;
  distanceMeters: number;
  remainingSeatsToday: number;
  startingMealPaise: number | null;
  startingFifteenDayPaise: number | null;
  startingMonthlyPaise: number | null;
  slots: Array<{
    id: string;
    type: string;
    label: string;
    pickupWindowStart: string;
    pickupWindowEnd: string;
    pricePerMealPaise: number;
    fifteenDayPricePaise: number;
    monthlyPricePaise: number;
    defaultDailyCapacity: number;
  }>;
  sundaySpecials: Array<{
    id: string;
    name: string;
    description: string;
    pricePaise: number;
    imageUrl: string | null;
    dietType: string;
  }>;
}

export interface DiscoveryResponse {
  maxRadiusMeters: number;
  origin: { lat: number; lng: number };
  total: number;
  kitchens: DiscoveredKitchen[];
}

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: 'CUSTOMER' | 'PARTNER' | 'ADMIN';
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl: string | null;
}
