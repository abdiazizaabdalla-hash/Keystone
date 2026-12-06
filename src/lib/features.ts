// Feature switches for work that is built but not released.
//
// Everything on this list is OFF unless the environment turns it on. Production (Vercel)
// never sets these variables, so unreleased features are invisible and their APIs answer
// 404 there. Local development turns them on in .env.development.local.
//
//   RELAY_FEATURES              server side, comma separated
//   NEXT_PUBLIC_RELAY_FEATURES  same list, for pages and components in the browser
//
// Names: agent_workspace (agent workspace screens and routing), automation (the AI assistant),
// templates (state-filtered document and email templates, and rules that generate them),
// brokerage (a brokerage owner oversees the deals of agents who accept an invite),
// managed (RelayManaged: hand files to vetted coordinators, pairing, closing confirmation and payouts),
// managed_handoff (RelayManaged hand-offs open to agents and brokerages; with `managed` on and this off, only coordinator recruiting runs: apply, approve, wait for files),
// other_invoices (a coordinator's invoices to anyone, for anything: Invoices → Other invoices).

export type FeatureName = 'agent_workspace' | 'automation' | 'templates' | 'brokerage' | 'other_invoices' | 'managed' | 'managed_handoff';

function parse(list: string | undefined): Set<string> {
  return new Set(
    (list || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

// RelayManaged (NEXT_PUBLIC_BRAND=managed) never has these, whatever the feature list says: they belong to paying relaytc.com customers.
const OFF_ON_MANAGED: FeatureName[] = ['automation', 'templates'];
const managedBrand = () => process.env.NEXT_PUBLIC_BRAND === 'managed';

export function isFeatureOn(name: FeatureName, list?: string): boolean {
  if (managedBrand() && OFF_ON_MANAGED.includes(name)) return false;
  return parse(list ?? process.env.RELAY_FEATURES).has(name);
}

/** For client components: reads the NEXT_PUBLIC_ copy, which Next inlines at build time. */
export function isFeatureOnClient(name: FeatureName): boolean {
  if (managedBrand() && OFF_ON_MANAGED.includes(name)) return false;
  return parse(process.env.NEXT_PUBLIC_RELAY_FEATURES).has(name);
}

export const FEATURE_OFF_MESSAGE = 'Not found';
