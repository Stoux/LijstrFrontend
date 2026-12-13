import { PASSWORD, expect, test } from './fixtures';

test.describe('login @smoke', () => {
  test('a visitor logs in, lands where they wanted, and logs out', async ({
    page,
    api,
    isMobile,
    consoleErrors,
  }) => {
    api.loginAs(null);
    await page.goto('/films');
    await page.locator('[data-testid=visitor-login]:visible').click();
    await expect(page).toHaveURL('/login?terug=%2Ffilms');

    await page.getByLabel('Gebruikersnaam of e-mail').fill('robin');
    await page.getByLabel('Wachtwoord', { exact: true }).fill('fout');
    await page.getByRole('button', { name: 'Inloggen', exact: true }).click();
    await expect(page.getByTestId('form-error')).toHaveText(
      'Gebruikersnaam of wachtwoord klopt niet.',
    );

    await page.getByLabel('Wachtwoord', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Inloggen', exact: true }).click();
    await expect(page).toHaveURL('/films');
    await expect(page.getByRole('heading', { level: 1, name: 'Films' })).toBeVisible();
    expect(api.requestsTo('POST', '/auth/login').at(-1)?.body).toEqual({
      login: 'robin',
      password: PASSWORD,
      rememberMe: true,
    });

    const menu = isMobile
      ? page.getByRole('banner').getByTestId('user-menu')
      : page.getByTestId('sidebar').getByTestId('user-menu');
    await menu.click();
    await page.getByRole('menuitem', { name: 'Uitloggen' }).click();
    await expect(page.locator('[data-testid=visitor-login]:visible')).toBeVisible();
    expect(api.requestsTo('POST', '/auth/logout')).toHaveLength(1);
    expect(consoleErrors).toEqual([]);
  });

  test('logging out from Home lands on the public list', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
    const menu = isMobile
      ? page.getByRole('banner').getByTestId('user-menu')
      : page.getByTestId('sidebar').getByTestId('user-menu');
    await menu.click();
    await page.getByRole('menuitem', { name: 'Uitloggen' }).click();

    await expect(page).toHaveURL('/films');
    await expect(page.locator('[data-testid=visitor-login]:visible')).toBeVisible();
  });
});

test('remember me can be switched off', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/login');
  await page.getByLabel('Gebruikersnaam of e-mail').fill('fleur@voorbeeld.nl');
  await page.getByLabel('Wachtwoord', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Ingelogd blijven').uncheck();
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();

  await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
  expect(api.requestsTo('POST', '/auth/login').at(-1)?.body).toMatchObject({ rememberMe: false });
});

test('forgot password always says to check the mail', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/login');
  await page.getByRole('link', { name: 'Wachtwoord vergeten?' }).click();
  // the login page's "Gebruikersnaam of e-mail" would match a loose label too
  await expect(page.getByRole('heading', { name: 'Wachtwoord vergeten' })).toBeVisible();
  await page.getByLabel('E-mail', { exact: true }).fill('niemand@voorbeeld.nl');
  await page.getByRole('button', { name: 'Stuur link' }).click();

  await expect(page.getByRole('heading', { name: 'Check je mail' })).toBeVisible();
  expect(api.requestsTo('POST', '/auth/password-reset').at(-1)?.body).toEqual({
    email: 'niemand@voorbeeld.nl',
  });
});

test('a reset link sets a new password and logs in', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/nieuw-wachtwoord/reset123');
  await page.getByLabel('Nieuw wachtwoord').fill('kort');
  await page.getByLabel('Nog een keer').fill('anders');
  await page.getByRole('button', { name: 'Opslaan en inloggen' }).click();
  await expect(page.getByText('Minstens 8 tekens.')).toBeVisible();
  await expect(page.getByText('Komt niet overeen.')).toBeVisible();

  await page.getByLabel('Nieuw wachtwoord').fill('nieuw-wachtwoord');
  await page.getByLabel('Nog een keer').fill('nieuw-wachtwoord');
  await page.getByRole('button', { name: 'Opslaan en inloggen' }).click();

  await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
  expect(api.requestsTo('POST', '/auth/password-reset/confirm').at(-1)?.body).toEqual({
    token: 'reset123',
    newPassword: 'nieuw-wachtwoord',
  });
});

test('a used reset link says so', async ({ page, api }) => {
  api.loginAs(null);
  await page.goto('/nieuw-wachtwoord/oud');
  await page.getByLabel('Nieuw wachtwoord').fill('nieuw-wachtwoord');
  await page.getByLabel('Nog een keer').fill('nieuw-wachtwoord');
  await page.getByRole('button', { name: 'Opslaan en inloggen' }).click();

  await expect(page.getByTestId('form-error')).toContainText('Deze link werkt niet meer');
  await expect(page.getByRole('link', { name: 'Vraag een nieuwe link aan' })).toBeVisible();
});

test.describe('invites', () => {
  test('a new invitee creates an account and skips the passkey for now', async ({ page, api }) => {
    api.loginAs(null);
    await page.goto('/uitnodiging/welkom123');
    await expect(page.getByTestId('invite-card')).toContainText(
      'Robin Vos nodigt je uit voor De Lijstr OG',
    );
    // prefilled with the address the invite went to
    await expect(page.getByLabel('E-mail')).toHaveValue('sam@voorbeeld.nl');

    await page.getByLabel('Gebruikersnaam').fill('robin');
    await page.getByLabel('Weergavenaam').fill('Sam Dekker');
    await page.getByLabel('Wachtwoord', { exact: true }).fill('lang-genoeg');
    await page.getByRole('button', { name: 'Account maken' }).click();
    await expect(page.getByText('Al bezet.')).toBeVisible();

    await page.getByLabel('Gebruikersnaam').fill('sam');
    await page.getByRole('button', { name: 'Account maken' }).click();
    await expect(page.getByTestId('passkey-prompt')).toBeVisible();
    await page.getByRole('button', { name: 'Later' }).click();

    // a new account starts with the welcome steps
    await expect(page).toHaveURL('/welkom?wie=nieuw');
    await expect(page.getByTestId('onb-reviewers')).toBeVisible();
    expect(api.requestsTo('POST', '/invites/welkom123/accept').at(-1)?.body).toEqual({
      username: 'sam',
      displayName: 'Sam Dekker',
      email: 'sam@voorbeeld.nl',
      password: 'lang-genoeg',
    });
  });

  test('an existing account joins with its login', async ({ page, api }) => {
    api.loginAs(null);
    await page.goto('/uitnodiging/bestaand123');
    await expect(page.getByRole('heading', { name: 'Log in om lid te worden' })).toBeVisible();
    // this invite is for existing accounts only
    await expect(page.getByRole('button', { name: 'Nieuw account maken' })).toHaveCount(0);
    await page.getByLabel('Gebruikersnaam of e-mail').fill('lotte');
    await page.getByLabel('Wachtwoord', { exact: true }).fill('fout-wachtwoord');
    await page.getByRole('button', { name: 'Inloggen en lid worden' }).click();
    await expect(page.getByTestId('form-error')).toBeVisible();

    await page.getByLabel('Wachtwoord', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Inloggen en lid worden' }).click();

    await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
    expect(api.requestsTo('POST', '/invites/bestaand123/accept-existing').at(-1)?.body).toEqual({
      login: 'lotte',
      password: PASSWORD,
    });
    expect(api.requestsTo('POST', '/auth/login')).toHaveLength(0);
  });

  test('a deactivated account cannot join through an invite', async ({ page, api }) => {
    api.loginAs(null);
    api.users[3].deactivated = true;
    await page.goto('/uitnodiging/bestaand123');
    await page.getByLabel('Gebruikersnaam of e-mail').fill('lotte');
    await page.getByLabel('Wachtwoord', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Inloggen en lid worden' }).click();

    await expect(page.getByTestId('form-error')).toHaveText(
      'Dit account is gedeactiveerd. Vraag de admin.',
    );
    await expect(page.getByRole('heading', { name: 'Log in om lid te worden' })).toBeVisible();
  });

  test('a logged-in user joins with one click', async ({ page, api }) => {
    api.loginAs('fleur');
    await page.goto('/uitnodiging/welkom123');
    await page.getByRole('button', { name: 'Lid worden als Fleur de Wit' }).click();

    await expect(page.getByRole('heading', { level: 1, name: /^Hoi / })).toBeVisible();
    expect(api.requestsTo('POST', '/invites/welkom123/accept-existing')).toHaveLength(1);
  });

  test('an expired invite explains itself', async ({ page, api }) => {
    api.loginAs(null);
    await page.goto('/uitnodiging/verlopen123');

    await expect(page.getByRole('heading', { name: 'Deze uitnodiging is verlopen' })).toBeVisible();
    await expect(page.getByText('Uitnodigingen werken 14 dagen.')).toBeVisible();
  });
});

test('an expired session logs in again in place and keeps what was typed', async ({
  page,
  api,
}) => {
  await page.goto('/instellingen/account');
  await page.getByLabel('Weergavenaam').fill('Robin V.');
  api.sessionExpired = true;
  await page.getByRole('button', { name: 'Opslaan', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Je bent uitgelogd' });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL('/instellingen/account');
  await dialog.getByLabel('Wachtwoord voor robin').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Inloggen en verder' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Opgeslagen')).toBeVisible();
  await expect(page.getByLabel('Weergavenaam')).toHaveValue('Robin V.');
  expect(api.requestsTo('PATCH', '/me').map((r) => r.body)).toEqual([
    { displayName: 'Robin V.', email: 'robin@voorbeeld.nl' },
    { displayName: 'Robin V.', email: 'robin@voorbeeld.nl' },
  ]);
});

test('a new e-mail address needs the current password', async ({ page, api }) => {
  await page.goto('/instellingen/account');
  await expect(page.getByTestId('email-current-password')).toHaveCount(0);
  await page.getByLabel('E-mail', { exact: true }).fill('robin@nieuw.nl');
  const current = page.getByLabel(/^Huidig wachtwoord \(nodig/);
  await current.fill('fout-wachtwoord');
  await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(page.getByTestId('email-current-password')).toContainText('Klopt niet.');

  await current.fill(PASSWORD);
  await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
  await expect(page.getByText('Opgeslagen')).toBeVisible();
  expect(api.requestsTo('PATCH', '/me').at(-1)?.body).toEqual({
    displayName: 'Robin Vos',
    email: 'robin@nieuw.nl',
    currentPassword: PASSWORD,
  });
  await expect(page.getByTestId('email-current-password')).toHaveCount(0);
});

test('"someone else" from the session dialog goes to login and back', async ({ page, api }) => {
  await page.goto('/instellingen/privacy');
  const toggle = page.getByRole('switch', { name: 'Publiek profiel' });
  // expire only once the app booted logged in, else its own /me call gets the 401
  await expect(toggle).toBeVisible();
  api.sessionExpired = true;
  await toggle.click();
  await page.getByRole('button', { name: 'Iemand anders? Uitloggen' }).click();

  await expect(page).toHaveURL('/login?terug=%2Finstellingen%2Fprivacy');
});

test.describe('public pages', () => {
  test('a visitor sees a public group read-only, a private one is a 404', async ({ page, api }) => {
    api.loginAs(null);
    api.groups.push({ ...api.groups[0], id: 2, slug: 'geheim', name: 'Geheim', public: false });
    await page.goto('/groep/de-lijstr-og');

    await expect(page.locator('[data-testid=visitor-login]:visible')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'De Lijstr OG' })).toBeVisible();
    await expect(page.getByTestId('group-members').locator('app-avatar')).toHaveCount(3);

    await page.goto('/groep/geheim');
    await expect(page.getByTestId('group-not-found')).toBeVisible();
  });

  test('members see the group inside the app', async ({ page }) => {
    await page.goto('/groep/de-lijstr-og');

    await expect(page.getByRole('heading', { name: 'De Lijstr OG' })).toBeVisible();
    await expect(page.getByTestId('visitor-login')).toHaveCount(0);
  });
});
