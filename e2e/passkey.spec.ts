import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** A platform authenticator that always says yes, via the Chrome DevTools Protocol. */
async function virtualAuthenticator(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

test('add a passkey in settings, then log in with it', async ({ page, api, isMobile }) => {
  await virtualAuthenticator(page);
  await page.goto('/instellingen/account');
  await expect(page.getByTestId('passkeys')).toContainText('Nog geen passkeys.');

  await page.getByRole('button', { name: 'Passkey toevoegen' }).click();
  await expect(page.getByTestId('passkeys')).toContainText('Passkey');
  await expect(page.getByText('Passkey toegevoegd')).toBeVisible();
  const registration = api.requestsTo('POST', '/auth/webauthn/register').at(-1)?.body as {
    publicKey: { credential: { id: string; type: string }; label: string };
  };
  expect(registration.publicKey.label).toBe('Passkey');
  expect(registration.publicKey.credential.type).toBe('public-key');

  const menu = isMobile
    ? page.getByRole('banner').getByTestId('user-menu')
    : page.getByTestId('sidebar').getByTestId('user-menu');
  await menu.click();
  await page.getByRole('menuitem', { name: 'Uitloggen' }).click();
  await page.goto('/login');
  await page.getByRole('button', { name: 'Inloggen met passkey' }).click();

  await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
  expect(api.requestsTo('POST', '/auth/webauthn/login').at(-1)?.body).toMatchObject({
    id: registration.publicKey.credential.id,
  });
});

test('after accepting an invite, the passkey prompt registers one', async ({ page, api }) => {
  await virtualAuthenticator(page);
  api.loginAs(null);
  await page.goto('/uitnodiging/welkom123');
  await page.getByLabel('Gebruikersnaam').fill('sam');
  await page.getByLabel('Weergavenaam').fill('Sam Dekker');
  await page.getByLabel('E-mail').fill('sam@voorbeeld.nl');
  await page.getByLabel('Wachtwoord', { exact: true }).fill('lang-genoeg');
  await page.getByRole('button', { name: 'Account maken' }).click();
  await page.getByRole('button', { name: 'Passkey toevoegen' }).click();

  await expect(page).toHaveURL('/welkom?wie=nieuw');
  expect(api.passkeys).toHaveLength(1);
});

test('a passkey-only account logs in again before a new e-mail', async ({ page, api }) => {
  await virtualAuthenticator(page);
  api.passkeyOnly = true;
  api.loginAs('robin');
  await page.goto('/instellingen/account');
  await page.getByRole('button', { name: 'Passkey toevoegen' }).click();
  await expect(page.getByText('Passkey toegevoegd')).toBeVisible();
  api.freshLogin = false;

  await page.getByLabel('E-mail', { exact: true }).fill('robin@nieuw.nl');
  // no password to ask for
  await expect(page.getByTestId('email-current-password')).toHaveCount(0);
  await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
  const reauth = page.getByTestId('email-reauth');
  await expect(reauth).toContainText('Log opnieuw in');

  await reauth.getByRole('button', { name: 'Opnieuw inloggen met passkey' }).click();
  await expect(page.getByText('Opgeslagen')).toBeVisible();
  await expect(reauth).toHaveCount(0);
  await expect(page.getByLabel('E-mail', { exact: true })).toHaveValue('robin@nieuw.nl');
  expect(api.requestsTo('PATCH', '/me').map((r) => r.body)).toEqual([
    { displayName: 'Robin Vos', email: 'robin@nieuw.nl' },
    { displayName: 'Robin Vos', email: 'robin@nieuw.nl' },
  ]);
});

test('rename and remove a passkey', async ({ page, api }) => {
  api.passkeys.push({
    id: 1,
    name: 'Oude laptop',
    createdAt: '2026-12-03T10:00:00Z',
    lastUsedAt: '2026-12-10T10:00:00Z',
  });
  await page.goto('/instellingen/account');
  const list = page.getByTestId('passkeys');
  await expect(list).toContainText('Oude laptop · toegevoegd 3 dec · laatst gebruikt 10 dec');

  await list.getByRole('button', { name: 'hernoemen' }).click();
  await list.getByLabel('Naam').fill('Werklaptop');
  await list.getByLabel('Naam').press('Enter');
  await expect(list).toContainText('Werklaptop');
  expect(api.requestsTo('PATCH', '/me/passkeys/1').at(-1)?.body).toEqual({ name: 'Werklaptop' });

  await list.getByRole('button', { name: 'verwijderen' }).click();
  expect(api.requestsTo('DELETE', '/me/passkeys/1')).toHaveLength(0);
  await list.getByRole('button', { name: 'Verwijderen', exact: true }).click();
  await expect(list).toContainText('Nog geen passkeys.');
});
