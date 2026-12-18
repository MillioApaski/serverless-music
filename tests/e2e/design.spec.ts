import {expect,test,type Page} from '@playwright/test';

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const capture=async(page:Page,name:string)=>{
 if(process.env.UI_SCREENSHOTS==='1') await page.screenshot({path:'artifacts/ui/'+(test.info().project.name)+'-'+name+'.png',animations:'disabled'});
};
async function withinViewport(page:Page){
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
}
test('discover puts music first and keeps the same player across navigation',async({page})=>{
 await page.route('**/api/stream/**',async route=>{
  const response=await route.fetch({url:new URL('/api/fixtures/tone.wav',route.request().url()).href});
  await route.fulfill({response});
 });
 await page.emulateMedia({colorScheme:'dark'});
 await page.goto('/');
 await expect(page.getByRole('heading',{level:1})).toContainText(/开放录音\s*听单/);
 await expect(page.getByRole('button',{name:'运行技术验证'})).toHaveCount(0);
 await expect(page.locator('.record-card')).toHaveCount(4);
 await withinViewport(page);
 await capture(page,'01-discover');
 await button(page,'播放精选').click();
 await expect(button(page,'暂停')).toBeVisible();
 await button(page,'播放队列').click();
 await expect(page.getByRole('complementary',{name:'播放队列'}).getByRole('listitem')).toHaveCount(4);
 await expect(button(page,'关闭播放队列')).toBeFocused();
 await capture(page,'02-queue');
 await page.keyboard.press('Escape');
 await expect(button(page,'播放队列')).toBeFocused();
 await button(page,'探索曲库').click();
 await page.getByLabel('搜索开放曲库').fill('Sneaky Snitch');
 await expect(page.locator('.library-row')).toHaveCount(1);
 await expect(page.locator('.library-row strong')).toHaveText('Sneaky Snitch');
 await expect(button(page,'暂停')).toBeVisible();
 await page.goBack();
 await expect(page.getByRole('heading',{level:1})).toContainText(/开放录音\s*听单/);
 if(test.info().project.name==='chromium'){
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox',{name:'搜索歌曲或歌手',exact:true})).toBeFocused();
  await expect(page).not.toHaveURL(/#search/);
 }
});
test('settings selector placement, keyboard, cancel and dark/light retention',async({page})=>{
 await page.emulateMedia({colorScheme:'dark'});await page.goto('/');
 await button(page,'设置').click();
 const trigger=page.getByRole('combobox',{name:'外观',exact:true});
 await expect(trigger).toHaveText('跟随系统');
 await trigger.focus();await page.keyboard.press('Enter');
 const list=page.getByRole('listbox',{name:'外观'});
 await expect(list).toBeVisible();
 const [t,b]=await Promise.all([trigger.boundingBox(),list.boundingBox()]);
 if(!t||!b)throw Error('Missing selector geometry');
 expect(Math.abs((t.x+t.width)-(b.x+b.width))).toBeLessThan(3);
 expect(b.x).toBeGreaterThanOrEqual(0);
 expect(b.y).toBeGreaterThanOrEqual(0);
 await capture(page,'03-settings-dark');
 await page.keyboard.press('ArrowDown');
 await expect(page.getByRole('option',{name:'浅色',exact:true})).toHaveAttribute('data-active','true');
 await page.keyboard.press('Enter');
 await expect(trigger).toHaveText('浅色');await expect(trigger).toBeFocused();
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await trigger.click();await page.keyboard.press('End');await page.keyboard.press('Escape');
 await expect(list).toHaveCount(0);await expect(trigger).toHaveText('浅色');
 await capture(page,'04-settings-light');
 await page.reload();await expect(trigger).toHaveText('浅色');
 await expect(page.getByRole('button',{name:'从备份恢复…'})).toBeVisible();
 await expect(page.locator('input[type=file]:focus')).toHaveCount(0);
 await withinViewport(page);
});
test('import emphasizes one form and makes the mixed playlist readable',async({page})=>{
 await page.emulateMedia({colorScheme:'dark'});await page.goto('/');
 await button(page,'歌单导入').click();
 await expect(page.getByLabel('歌单分享链接',{exact:true})).toBeVisible();
 await expect(button(page,'选择 JSON 或 CSV…')).not.toBeVisible();
 await capture(page,'05-import-link');
 await button(page,'导入授权试听歌单').click();
 await expect(page.locator('.preview-track')).toHaveCount(4);
 await expect(page.locator('.preview-toolbar')).toContainText('3 首可播放');
 await expect(page.locator('.preview-track').filter({hasText:'尚未匹配的录音'})).toContainText('未匹配');
 await expect(button(page,'选择 JSON 或 CSV…')).toBeVisible();
 await expect(page.getByLabel('歌单分享链接',{exact:true})).not.toBeVisible();
 await page.locator('.preview-heading').evaluate(node=>node.scrollIntoView({block:'start'}));
 await capture(page,'06-import-preview');
 await button(page,'保存到我的歌单').click();
 await button(page,'收藏库').click();
 await expect(page.getByRole('button',{name:/开放授权试听.*4 首/})).toBeVisible();
 await withinViewport(page);
});
