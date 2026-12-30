import { RoleWorkspaceShell } from '@/components/layout/RoleWorkspaceShell';

export default function CustomerWorkspacePage() {
  return (
    <RoleWorkspaceShell
      allowedRoles={['CUSTOMER', 'ADMIN']}
      title="Customer Meal Hub"
      subtitle="Authenticated session active. Subscriptions, meal calendar, live OTP/QR pickup pass, and payment receipts will connect here in Phases 2 & 3."
      nextPhaseLabel="Phase 1 Auth Complete"
      upcomingModules={[
        '15-day & monthly subscription checkout',
        'Daily meal calendar & pause controls',
        'Live single-use pickup OTP / QR pass',
        'Razorpay payment verification & receipts',
        'Order history & verified reviews',
        'Support tickets & refund requests',
      ]}
    />
  );
}
