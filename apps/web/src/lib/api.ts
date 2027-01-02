'use client';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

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

let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipRefresh?: boolean;
}

async function rawFetch(path: string, options: RequestOptions = {}) {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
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

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res = await rawFetch(path, options);

  // Automatic silent refresh once on expired access token
  if (res.status === 401 && !options.skipRefresh && path !== '/auth/refresh' && path !== '/auth/login') {
    const refreshRes = await rawFetch('/auth/refresh', { method: 'POST', skipRefresh: true });
    if (refreshRes.ok) {
      const refreshJson = (await refreshRes.json()) as {
        success: true;
        data: { accessToken: string };
      };
      setAccessToken(refreshJson.data.accessToken);
      res = await rawFetch(path, { ...options, skipRefresh: true });
    } else {
      setAccessToken(null);
    }
  }

  const json = await res.json().catch(() => ({
    success: false,
    error: { code: 'NETWORK_ERROR', message: 'Unable to reach BANGYA servers' },
  }));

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
  phone: string;
  role: 'CUSTOMER' | 'PARTNER' | 'HOME_CHEF' | 'ADMIN' | 'SUPER_ADMIN' | 'DELIVERY_PARTNER';
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl: string | null;
}
