import { type Page, expect, test } from '@playwright/test';
import { AdminApi, checkMailpit, linkFromMail, newPerson } from './backend';

/** Fresh users per test, made by the seed admin, so the seed accounts stay as they are. */
let admin: AdminApi;

test.beforeAll(async () => {
  await checkMailpit();
  admin = await AdminApi.login();
});

test.afterAll(async () => {
  await admin.dispose();
});

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

const home = (page: Page) => expect(page.getByRole('heading', { level: 1, name: /^Hoi / }));

async function logIn(page: Page, login: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Gebruikersnaam of e-mail').fill(login);
  await page.getByLabel('Wachtwoord', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();
  await home(page).toBeVisible();
}

async function logOut(page: Page): Promise<void> {
  await page.getByTestId('sidebar').getByTestId('user-menu').click();
  await page.getByRole('menuitem', { name: 'Uitloggen' }).click();
  // back on the landing page
  await expect(page.getByRole('link', { name: 'Ik heb een uitnodiging' })).toBeVisible();
}

test('log in, stay logged in across a reload, log out', async ({ page }) => {
  const person = newPerson('login');
  await admin.createUser(person);

  await page.goto('/login');
  await page.getByLabel('Gebruikersnaam of e-mail').fill(person.username);
  await page.getByLabel('Wachtwoord', { exact: true }).fill('niet-het-wachtwoord');
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();
  await expect(page.getByTestId('form-error')).toBeVisible();

  await logIn(page, person.email, person.password);
  await page.reload();
  await home(page).toBeVisible();
  await expect(page.getByTestId('sidebar')).toContainText(person.displayName);

  await logOut(page);
  await page.goto('/instellingen');
  await expect(page).toHaveURL(/\/login\?terug=/);
});

test('reset a forgotten password with the link from the mail', async ({ page }) => {
  const person = newPerson('reset');
  await admin.createUser(person);

  await page.goto('/login');
  await page.getByRole('link', { name: 'Wachtwoord vergeten?' }).click();
  await expect(page.getByRole('heading', { name: 'Wachtwoord vergeten' })).toBeVisible();
  await page.getByLabel('E-mail', { exact: true }).fill(person.email);
  await page.getByRole('button', { name: 'Stuur link' }).click();
  await expect(page.getByRole('heading', { name: 'Check je mail' })).toBeVisible();

  await page.goto(await linkFromMail(person.email, '/nieuw-wachtwoord/'));
  const fresh = `${person.password}-nieuw`;
  await page.getByLabel('Nieuw wachtwoord').fill(fresh);
  await page.getByLabel('Nog een keer').fill(fresh);
  await page.getByRole('button', { name: 'Opslaan en inloggen' }).click();
  await home(page).toBeVisible();

  await logOut(page);
  await logIn(page, person.username, fresh);
});

test('accept an invite from the mail and create an account', async ({ page }) => {
  const person = newPerson('invite');
  await admin.createInvite(person.email);

  await page.goto(await linkFromMail(person.email, '/uitnodiging/'));
  await expect(page.getByTestId('invite-card')).toContainText('De Lijstr OG');
  await expect(page.getByLabel('E-mail')).toHaveValue(person.email);
  await page.getByLabel('Gebruikersnaam').fill(person.username);
  await page.getByLabel('Weergavenaam').fill(person.displayName);
  await page.getByLabel('Wachtwoord', { exact: true }).fill(person.password);
  await page.getByRole('button', { name: 'Account maken' }).click();

  await expect(page.getByTestId('passkey-prompt')).toBeVisible();
  await page.getByRole('button', { name: 'Later' }).click();
  await home(page).toBeVisible();
  await expect(page.getByTestId('sidebar')).toContainText(person.displayName);

  // the link works once
  const link = await linkFromMail(person.email, '/uitnodiging/');
  await logOut(page);
  await page.goto(link);
  await expect(page.getByTestId('invite-invalid')).toBeVisible();
});

test('add a passkey, then log in with it', async ({ page }) => {
  const person = newPerson('passkey');
  await admin.createUser(person);
  // a platform authenticator that always says yes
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

  await logIn(page, person.username, person.password);
  await page.goto('/instellingen/account');
  await expect(page.getByTestId('passkeys')).toContainText('Nog geen passkeys.');
  await page.getByRole('button', { name: 'Passkey toevoegen' }).click();
  await expect(page.getByText('Passkey toegevoegd')).toBeVisible();
  await expect(page.getByTestId('passkeys')).not.toContainText('Nog geen passkeys.');

  await logOut(page);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Inloggen met passkey' }).click();
  await home(page).toBeVisible();
  await expect(page.getByTestId('sidebar')).toContainText(person.displayName);
});
