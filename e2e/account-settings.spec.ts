import { expect, test } from './fixtures';

test.describe('settings, account', () => {
  test('initials and colour: live preview, a clash warning, saved for everyone', async ({
    page,
    api,
  }) => {
    await page.goto('/instellingen/account');
    const editor = page.getByTestId('avatar-editor');
    const input = editor.getByTestId('initials-input');
    await expect(input).toHaveValue('RV');

    // someone in the group has "FW" already: a warning, not a block
    await input.fill('fw');
    await expect(editor.getByTestId('avatar-preview')).toHaveText('FW');
    await expect(editor.getByTestId('initials-help')).toHaveText(
      'Al in gebruik door Fleur de Wit.',
    );
    await input.fill('R!');
    await expect(editor.getByTestId('initials-help')).toHaveText('1 tot 3 letters of cijfers.');
    await expect(editor.getByTestId('avatar-save')).toBeDisabled();

    await input.fill('rob');
    await editor.getByRole('radio', { name: '#0d9488' }).click();
    await editor.getByTestId('avatar-save').click();
    await expect(page.getByText('Avatar opgeslagen')).toBeVisible();
    expect(api.requestsTo('PATCH', '/me').at(-1)?.body).toEqual({
      initials: 'ROB',
      color: '#0d9488',
    });
    // the shell's avatar follows
    await expect(page.getByTestId('user-menu').filter({ visible: true })).toContainText('ROB');

    // back to the automatic ones
    await editor.getByRole('button', { name: 'Automatisch' }).first().click();
    await editor.getByRole('button', { name: 'Automatisch' }).last().click();
    await editor.getByTestId('avatar-save').click();
    await expect
      .poll(() => api.requestsTo('PATCH', '/me').at(-1)?.body)
      .toEqual({
        initials: '',
        color: '',
      });
    await expect(input).toHaveValue('RV');
  });

  test('sessions: this browser first, log another one out', async ({ page, api }) => {
    await page.goto('/instellingen/account');
    const sessions = page.getByTestId('sessions').getByTestId('session');
    await expect(sessions).toHaveCount(2);
    await expect(sessions.first()).toContainText('Firefox · Mac · deze');
    await expect(sessions.nth(1)).toContainText('Chrome · Android');
    await sessions.nth(1).getByRole('button', { name: 'uitloggen' }).click();
    await expect(sessions.nth(1)).toContainText('Daar uitloggen?');
    await sessions.nth(1).getByRole('button', { name: 'Uitloggen', exact: true }).click();
    await expect(page.getByText('Uitgelogd op dat apparaat')).toBeVisible();
    await expect(sessions).toHaveCount(1);
    expect(api.requestsTo('DELETE', '/me/sessions/0f1e2d3c4b5a6978')).toHaveLength(1);
  });

  test('logging out this session is logging out', async ({ page }) => {
    await page.goto('/instellingen/account');
    const current = page.getByTestId('sessions').getByTestId('session').first();
    await current.getByRole('button', { name: 'uitloggen' }).click();
    await current.getByRole('button', { name: 'Uitloggen', exact: true }).click();
    await expect(page).toHaveURL('/login');
  });
});
