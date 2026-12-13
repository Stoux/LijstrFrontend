import { AdminApi, sweep } from './backend';

/**
 * Global setup and teardown: every `@e2e.lijstr.test` account out of its groups and deactivated,
 * so leftovers of a crashed run don't pile up in a group (the real one included).
 */
export default async function sweepTestAccounts(): Promise<void> {
  const admin = await AdminApi.login();
  try {
    await sweep(admin, () => true);
  } finally {
    await admin.dispose();
  }
}
