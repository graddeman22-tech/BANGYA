import { RoleWorkspaceShell } from '@/components/layout/RoleWorkspaceShell';

export default function PartnerWorkspacePage() {
  return (
    <RoleWorkspaceShell
      allowedRoles={['PARTNER', 'ADMIN']}
      title="Kitchen Partner Studio"
      subtitle="Authenticated partner session active. KYC document submission, menu & slot setup, daily capacity control, OTP/QR pickup scanner, and weekly ledger arrive in Phase 4."
      nextPhaseLabel="Phase 1 Auth Complete"
      upcomingModules={[
        'KYC, FSSAI & bank verification onboarding',
        'Menu, allergen & Sunday Special manager',
        'Daily capacity reservation controls',
        'Incoming orders & prep queue (Mark Ready)',
        'OTP / QR pickup handover scanner',
        'Immutable earnings ledger & weekly payouts',
      ]}
    />
  );
}
