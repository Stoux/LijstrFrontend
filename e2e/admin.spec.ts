import { expect, test } from './fixtures';

test('admin toggles a permission and deactivates a user', async ({ page, api, isMobile }) => {
  await page.goto('/admin/gebruikers');
  const users = page.getByTestId('admin-users');

  const joris = isMobile
    ? users.locator('div.py-3', { hasText: 'Joris Bakker' })
    : users.getByRole('row', { name: /Joris Bakker/ });
  if (isMobile) {
    await joris.getByRole('button', { name: 'Series' }).click();
  } else {
    await users.getByRole('switch', { name: 'Series voor Joris Bakker' }).click();
  }
  await joris.getByRole('button', { name: 'Actief' }).click();
  await expect(joris).toContainText('Joris Bakker deactiveren?');
  await joris.getByRole('button', { name: 'Deactiveren', exact: true }).click();

  await expect(users.getByRole('button', { name: 'Gedeactiveerd' }).first()).toBeVisible();
  expect(api.requestsTo('PATCH', '/admin/users/3').map((r) => r.body)).toEqual([
    { permissions: ['movies', 'shows'] },
    { deactivated: true },
  ]);
});

test('admin creates an invite for the group and revokes the old one', async ({ page, api }) => {
  await page.goto('/admin/uitnodigingen');
  const invites = page.getByTestId('admin-invites');
  await invites.getByLabel('E-mail (optioneel)').fill('nieuw@voorbeeld.nl');
  await invites.getByRole('button', { name: 'Link maken' }).click();

  await expect(invites.getByTestId('invite-link')).toHaveValue(
    'http://localhost:4300/uitnodiging/nieuw3',
  );
  expect(api.requestsTo('POST', '/admin/invites').at(-1)?.body).toEqual({
    groupId: 1,
    email: 'nieuw@voorbeeld.nl',
    forExistingUser: false,
    permissions: ['movies', 'shows'],
  });

  await invites.getByTestId('invite-shows').uncheck();
  await invites.getByRole('button', { name: 'Link maken' }).click();
  await expect
    .poll(() => api.requestsTo('POST', '/admin/invites').at(-1)?.body)
    .toMatchObject({ permissions: ['movies'] });

  const kim = invites.locator('div.border-b', { hasText: 'kim@voorbeeld.nl' });
  await kim.getByRole('button', { name: 'intrekken' }).click();
  await kim.getByRole('button', { name: 'Intrekken', exact: true }).click();
  await expect(invites.locator('div.border-b', { hasText: 'kim@voorbeeld.nl' })).toContainText(
    'ingetrokken',
  );
});

test('admin edits the group: flags, members, name', async ({ page, api }) => {
  await page.goto('/admin/groep');
  const groups = page.getByTestId('admin-groups');

  await groups.getByRole('switch', { name: 'Publiek (noindex)' }).click();
  await expect(groups.getByRole('switch', { name: 'Publiek (noindex)' })).toHaveAttribute(
    'aria-checked',
    'false',
  );

  await groups.getByRole('button', { name: 'Joris Bakker verwijderen' }).click();
  await expect(groups.getByText('Joris Bakker')).toHaveCount(0);
  await groups.getByRole('button', { name: 'lid' }).click();
  await page.getByRole('menuitem', { name: 'Lotte Smit' }).click();
  await expect(groups.getByText('Lotte Smit')).toBeVisible();

  await groups.getByRole('button', { name: 'Hernoemen' }).click();
  await groups.getByLabel('Naam').fill('De Lijstr');
  await groups.getByLabel('Naam').press('Enter');
  await expect(groups.getByText('De Lijstr', { exact: true })).toBeVisible();

  expect(api.requestsTo('PATCH', '/admin/groups/1').map((r) => r.body)).toEqual([
    { public: false },
    { name: 'De Lijstr' },
  ]);
  expect(api.requestsTo('DELETE', '/admin/groups/1/members/3')).toHaveLength(1);
  expect(api.requestsTo('PUT', '/admin/groups/1/members/4')).toHaveLength(1);
});

test('admin deletes an empty group; one with titles left is refused', async ({ page, api }) => {
  api.groups.push(
    {
      id: 7,
      slug: 'leeg',
      name: 'Leeg',
      public: false,
      moviesEnabled: true,
      showsEnabled: false,
      members: [],
    },
    {
      id: 8,
      slug: 'oud',
      name: 'Oud',
      public: false,
      moviesEnabled: true,
      showsEnabled: false,
      members: [],
    },
  );
  api.groupsInUse.add(8);
  await page.goto('/admin/groep');
  const groups = page.getByTestId('admin-groups');
  // a group with members has no delete
  await expect(groups.getByTestId('group-delete')).toHaveCount(2);

  const empty = groups.locator('.card').filter({ hasText: 'Leeg' });
  await empty.getByRole('button', { name: 'Groep verwijderen' }).click();
  await empty.getByRole('button', { name: 'Verwijderen', exact: true }).click();
  await expect(groups.locator('.card').filter({ hasText: 'Leeg' })).toHaveCount(0);
  expect(api.requestsTo('DELETE', '/admin/groups/7')).toHaveLength(1);

  const old = groups.locator('.card').filter({ hasText: 'Oud' });
  await old.getByRole('button', { name: 'Groep verwijderen' }).click();
  await old.getByRole('button', { name: 'Verwijderen', exact: true }).click();
  await expect(old.getByRole('alert')).toHaveText(
    'Kan niet: er staan nog titels of lijsten op deze groep.',
  );
});

test('admin is off-limits without the permission', async ({ page, api }) => {
  api.loginAs('fleur');
  await page.goto('/admin');

  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('heading', { name: 'Alleen voor de admin' })).toBeVisible();
});
