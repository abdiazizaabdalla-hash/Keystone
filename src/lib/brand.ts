// RelayManaged is the same codebase as Relay, switched by one build-time variable (NEXT_PUBLIC_BRAND=managed).
// On that build, signed-in screens use their own Managed home and menu and skip Relay's own setup flow.
// NEXT_PUBLIC_ values are inlined at build time, so this is safe on both server and client.
export const isManagedBrand = process.env.NEXT_PUBLIC_BRAND === 'managed';

// RelayManaged accounts are created by invitation for now: no self-serve sign-up. Set NEXT_PUBLIC_MANAGED_SIGNUP=open to turn sign-up on.
export const managedSignupOpen = process.env.NEXT_PUBLIC_MANAGED_SIGNUP === 'open';
