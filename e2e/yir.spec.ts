import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';

test('stories: tap, keys and swipe through your cards, then the group', async ({
  page,
  api,
  isMobile,
}) => {
  await page.goto('/jaar');
  const story = page.getByTestId('yir-story');
  const big = story.getByTestId('story-big');
  await expect(big).toHaveText('212 uur');
  await expect(story).toContainText('48 films en 210 afleveringen. 52 cijfers, 7 reviews.');
  await expect(page.getByTestId('yir-position')).toHaveText('1 / 14');
  expect(api.requestsTo('GET', '/me/yir/2026').at(-1)?.query).toEqual({ group: 'de-lijstr-og' });

  await story.getByRole('button', { name: 'Volgende' }).click();
  await expect(big).toHaveText('The Glass Orchard');
  await expect(story).toContainText('Je gaf een 9.3. Fleur gaf een 8.8.');

  if (!isMobile) {
    await page.keyboard.press('ArrowRight');
    await expect(big).toHaveText('Salt Dunes');
    await page.keyboard.press('ArrowLeft');
    await expect(big).toHaveText('The Glass Orchard');
  }

  // swipe left = next, swipe right = back
  const box = await story.boundingBox();
  if (!box) throw new Error('no story');
  const y = box.y + box.height / 2;
  const swipe = async (from: number, to: number) => {
    await page.mouse.move(box.x + box.width * from, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * to, y, { steps: 5 });
    await page.mouse.up();
  };
  await swipe(0.8, 0.2);
  await expect(big).toHaveText('Salt Dunes');
  await swipe(0.2, 0.8);
  await expect(big).toHaveText('The Glass Orchard');

  // on to the group part
  for (let i = 0; i < 8; i++) {
    await story.getByRole('button', { name: 'Volgende' }).click();
  }
  await expect(big).toHaveText('1.480 uur');
  await expect(story).toContainText('De Lijstr OG');
  for (let i = 0; i < 4; i++) {
    await story.getByRole('button', { name: 'Volgende' }).click();
  }
  await expect(big).toHaveText('Tot volgend jaar');
  await story.getByRole('button', { name: 'Opnieuw' }).click();
  await expect(big).toHaveText('212 uur');
});

test('before 1 December the year is locked with a so-far teaser', async ({ page, api }) => {
  api.stats.newest = 'locked';
  await page.goto('/jaar');
  const locked = page.getByTestId('yir-locked');
  await expect(locked).toContainText('Jouw 2026 komt eraan');
  await expect(locked).toContainText('Films41');
  await expect(locked).toContainText('Uur212');
  await locked.getByRole('link', { name: 'Eerdere jaren' }).click();
  await expect(page).toHaveURL('/jaar/alle');
  await expect(page.getByTestId('yir-years')).toContainText('gaat open op 1 december');
});

test('the archive opens an old-Lijstr year: films only', async ({ page }) => {
  await page.goto('/jaar/alle');
  await page.getByTestId('yir-years').getByRole('link', { name: /2019/ }).click();
  await expect(page).toHaveURL('/jaar/2019');
  const story = page.getByTestId('yir-story');
  await expect(story.getByTestId('story-big')).toHaveText('86 films');
  await expect(story).toContainText('86 cijfers, 4 reviews.');
  // 3 own cards + 4 group cards + the end
  await expect(page.getByTestId('yir-position')).toHaveText('1 / 8');
});

test('a card shares as an image, names of group members can be left out', async ({ page }) => {
  await page.goto('/jaar');
  const story = page.getByTestId('yir-story');
  // the twin card names someone from the group
  for (let i = 0; i < 5; i++) {
    await story.getByRole('button', { name: 'Volgende' }).click();
  }
  await expect(story.getByTestId('story-big')).toHaveText('Fleur, 79%');
  await story.getByRole('button', { name: 'Delen' }).click();

  const sheet = page.getByTestId('yir-share');
  const preview = sheet.getByTestId('yir-share-preview');
  await expect(preview).toContainText('Fleur, 79%');
  await sheet.getByLabel('Namen van groepsgenoten tonen').uncheck();
  await expect(preview).toContainText('79% eens');
  await expect(preview).not.toContainText('Fleur');
  await sheet.getByRole('button', { name: '1:1 post' }).click();

  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Opslaan' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('lijstr-2026-twin.png');
  const png = readFileSync(await file.path());
  // a real PNG, 1080 wide
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(1080);
  await expect(sheet).toHaveCount(0);
});
