// The account the suite signs in with. The same values the E2E
// server seeds, so a run never depends on a developer's own account.
export const E2E_EMAIL = process.env.E2E_EMAIL ?? "e2e@omnichat.local";
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "E2ePassw0rd!";
