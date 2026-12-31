import { redirect } from 'next/navigation';

/**
 * Legacy customer workspace route redirects directly to the live Customer Hub (/dashboard).
 */
export default function CustomerWorkspaceRedirect() {
  redirect('/dashboard');
}
