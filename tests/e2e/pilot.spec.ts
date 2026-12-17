import { expect, test } from '@playwright/test';
import { pilotAudioUrl, pilotSourceId } from '../../packages/core/src/pilot-track';

test('imports the recording, starts playback, and seeks', async ({page, request}) => {
  const live = process.env.E2E_LIVE_PILOT === '1';
  if (live) test.setTimeout(90000);
  await page.addInitScript(() => {
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const media = Reflect.construct(target, args) as HTMLAudioElement;
        (window as Window & { pilotTestAudio?: HTMLAudioElement }).pilotTestAudio = media;
        return media;
      },
    });
  });
  const mediaTime = () => page.evaluate(() => {
    const media = (window as Window & { pilotTestAudio?: HTMLAudioElement }).pilotTestAudio;
    return media && !media.seeking ? media.currentTime : 0;
  });
  if (!live) {
    // Keep CI offline while retaining the real import, QuickJS and token issuance.
    await page.route('**/api/stream/**', async route => {
      const response = await route.fetch({url:new URL('/api/fixtures/tone.wav', route.request().url()).href});
      await route.fulfill({response});
    });
  }
  await page.goto('/');
  await page.getByRole('button', {name:'歌单导入', exact:true}).click();
  await page.getByRole('button', {name:'导入授权试听歌单'}).click();
  const row = page.locator('.preview-track').filter({hasText:'Carefree'});
  await expect(row.getByRole('link', {name:'CC BY 4.0'})).toBeVisible();
  const sessionPromise = page.waitForResponse(response => response.url().endsWith('/api/playback/session'));
  await row.getByRole('button', {name:'试听 Carefree'}).click();
  const session = await sessionPromise;
  expect(session.status()).toBe(200);
  expect(session.request().postDataJSON()).toEqual({sourceId:pilotSourceId, url:pilotAudioUrl, mode:'proxy'});
  const {url} = await session.json();
  await expect(page.locator('.now-playing').getByText('Carefree')).toBeVisible();
  await expect(page.getByRole('button', {name:'暂停', exact:true})).toBeVisible({timeout:live ? 35000 : 5000});
  const progress = page.getByRole('slider', {name:'播放进度'});
  await expect.poll(mediaTime, {timeout:live ? 35000 : 5000}).toBeGreaterThan(0.25);
  if (live) {
    expect(Number(await progress.getAttribute('max'))).toBeGreaterThan(180);
    const range = await request.get(url, {headers:{range:'bytes=0-63'}});
    expect(range.status()).toBe(206);
    expect(range.headers()['content-type']).toBe('audio/mpeg');
    expect(range.headers()['content-range']).toMatch(/^bytes 0-63\/[0-9]+$/);
    expect((await range.body()).length).toBe(64);
  }
  await progress.focus();
  await progress.press('Home');
  const duration = Number(await progress.getAttribute('max'));
  await progress.press('PageUp');
  await progress.press('PageUp');
  await expect.poll(mediaTime, {timeout:live ? 35000 : 5000}).toBeGreaterThan(duration * 0.17);
});

test('an unmatched import does not claim it can play', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'歌单导入', exact:true}).click();
  await page.getByRole('button', {name:'本地文件'}).click();
  await page.getByText('手动粘贴 JSON',{exact:true}).click();
  await page.getByRole('button', {name:'填入示例'}).click();
  await expect(page.locator('.preview-track')).toHaveCount(1);
  await expect(page.locator('.preview-track').getByRole('button', {name:/试听/})).toHaveCount(0);
});
