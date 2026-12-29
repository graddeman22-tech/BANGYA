'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';

export interface PublicBusinessConfig {
  companyName: string;
  tagline: string;
  founder: {
    name: string;
    designation: string;
    photoUrl: string;
  };
  contact: {
    phoneDisplay: string;
    phoneE164: string;
    telUrl: string;
    email: string;
    supportHours: string;
  };
  office: {
    line1: string;
    city: string;
    pincode: string;
    country: string;
    formatted: string;
  };
  whatsapp: {
    clickToChatUrl: string;
    cloudApiConfigured: boolean;
    aiProvider: string;
    businessNumberCheckNote: string;
  };
}

export function usePublicConfig() {
  return useQuery({
    queryKey: ['public-business-config'],
    queryFn: () => apiRequest<PublicBusinessConfig>('/public/config'),
    staleTime: 5 * 60_000,
  });
}
