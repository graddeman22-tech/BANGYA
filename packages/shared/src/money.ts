/**
 * Currency helpers — BANGYA stores ALL money as integer paise (INR * 100).
 * Never perform floating-point arithmetic on prices or settlements.
 */
export function paiseToRupees(paise: number | bigint): number {
  return Number(paise) / 100;
}

export function formatINR(paise: number | bigint, options?: { showDecimals?: boolean }): string {
  const num = Number(paise) / 100;
  const showDecimals = options?.showDecimals ?? Number(paise) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(num);
}

/**
 * Computes platform commission in integer paise using basis points (100 bps = 1%).
 * Uses banker-safe rounding to nearest integer paisa.
 */
export function calculateCommissionPaise(grossPaise: number, commissionBps: number): number {
  return Math.round((grossPaise * commissionBps) / 10000);
}

export function calculateNetPartnerPaise(grossPaise: number, commissionBps: number): {
  grossPaise: number;
  commissionPaise: number;
  netPayablePaise: number;
} {
  const commissionPaise = calculateCommissionPaise(grossPaise, commissionBps);
  return {
    grossPaise,
    commissionPaise,
    netPayablePaise: grossPaise - commissionPaise,
  };
}

export function formatDistanceMeters(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

export function maskAccountNumber(accountNumber: string): string {
  const clean = accountNumber.replace(/\s+/g, '');
  if (clean.length <= 4) return 'XXXX';
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}
