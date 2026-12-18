import {expect,test,type Page} from '@playwright/test';

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const input=(page:Page)=>page.getByRole('combobox',{name:'搜索歌曲或歌手',exact:true});
const isMobile=()=>test.info().project.name.includes('mobile');
const screenshots=async(page:Page,name:string)=>{
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 if(process.env.UI_INTERACTION_SCREENSHOTS==='1'){
  await page.screenshot({path:'artifacts/interactions/'+test.info().project.name+'-'+name+'.png',animations:'disabled'});
 }
};
async function showQuickSearch(page:Page){
 if(isMobile())await button(page,'快捷搜索').tap();
 else await input(page).click();
 await expect(input(page)).toBeFocused();
}
async function open(page:Page){
 await page.emulateMedia({colorScheme:'dark'});
 await page.goto('/');
 await expect(button(page,'播放精选')).toBeVisible();
}
function interceptAudio(page:Page){
 return page.route('**/api/stream/**',async route=>{
  const sample=await route.fetch({url:new URL('/api/fixtures/tone.wav',route.request().url()).href});
  await route.fulfill({response:sample});
 });
}

test('header search stays in place, keeps a draft, selects a recording, and only then navigates on request',async({page})=>{
 await interceptAudio(page);
 const queries:unknown[]=[];
 await page.route('**/api/metadata/search',async route=>{
  queries.push(route.request().postDataJSON());
  await route.fulfill({json:{results:[{platform:'wy',tracks:[],hasMore:false}]}});
 });
 await open(page);
 await button(page,'歌单导入').click();
 await page.getByLabel('歌单分享链接').fill('链接草稿');
 const before=page.url();
 await showQuickSearch(page);
 await input(page).fill('Carefree');
 const option=page.getByRole('option',{name:/Carefree.*Kevin MacLeod/});
 await expect(option).toBeVisible();
 const [field,panel]=await Promise.all([input(page).boundingBox(),page.locator('.quick-results').boundingBox()]);
 if(!field||!panel)throw Error('Missing quick search geometry');
 expect(panel.y).toBeGreaterThanOrEqual(field.y+field.height);
 await expect(page).toHaveURL(before);expect(queries).toHaveLength(0);
 await screenshots(page,'01-inline-search');
 await input(page).dispatchEvent('keydown',{key:'Enter',isComposing:true});
 await input(page).dispatchEvent('keydown',{key:'Escape',isComposing:true});
 await expect(page).toHaveURL(before);await expect(option).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.getByRole('listbox',{name:'开放曲库匹配'})).toHaveCount(0);
 if(isMobile())await expect(button(page,'快捷搜索')).toBeFocused();
 else await expect(input(page)).toBeFocused();
 await expect(page.getByLabel('歌单分享链接')).toHaveValue('链接草稿');
 await showQuickSearch(page);
 if(isMobile()){
  await option.tap();
  await expect(button(page,'快捷搜索')).toBeFocused();
 }else{
  await page.keyboard.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected','true');
  await expect(input(page)).toHaveAttribute('aria-activedescendant', (await option.getAttribute('id'))!);
  await page.keyboard.press('Enter');
 }
 await expect(page.locator('.now-playing strong')).toHaveText('Carefree');
 await expect(button(page,'暂停')).toBeVisible();
 await expect(page).toHaveURL(before);
 await showQuickSearch(page);
 await page.getByLabel('歌单分享链接').click();
 await expect(page.getByRole('listbox',{name:'开放曲库匹配'})).toHaveCount(0);
 await page.keyboard.press('Control+k');
 await expect(input(page)).toBeFocused();
 await input(page).fill('Monkeys Spinning Monkeys');
 await expect(page).toHaveURL(before);
 await page.getByRole('button',{name:/搜索全部平台.*Monkeys/}).click();
 await expect(page).toHaveURL(/#search\?q=Monkeys\+Spinning\+Monkeys$/);
 await expect(page.getByLabel('歌曲或歌手',{exact:true})).toHaveValue('Monkeys Spinning Monkeys');
 await expect.poll(()=>queries).toEqual([{query:'Monkeys Spinning Monkeys',platform:'all',page:1}]);
 await page.goBack();
 await expect(page.getByLabel('歌单分享链接')).toHaveValue('链接草稿');
 await expect(button(page,'暂停')).toBeVisible();
});

test('lyrics are read only until a menu action, and save text and timing separately',async({page})=>{
 await interceptAudio(page);await open(page);
 await button(page,'播放 Carefree').click();
 await expect(button(page,'暂停')).toBeVisible();
 await button(page,'查看歌词').click();
 const control=button(page,'歌词选项');
 await expect(page.getByText('暂无歌词',{exact:true})).toBeVisible();
 await expect(page.getByRole('textbox',{name:'录音歌词'})).toHaveCount(0);
 await expect(page.getByRole('spinbutton',{name:'提前（毫秒）'})).toHaveCount(0);
 await screenshots(page,'02-read-only-lyrics');
 await control.click();
 const menu=page.getByRole('menu',{name:'歌词操作'});
 await expect(menu).toBeVisible();
 await expect(menu.getByRole('menuitem',{name:'编辑歌词'})).toBeFocused();
 await screenshots(page,'03-lyrics-menu');
 await page.keyboard.press('ArrowDown');
 await expect(menu.getByRole('menuitem',{name:'调整歌词时间'})).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(menu).toHaveCount(0);await expect(control).toBeFocused();
 await control.click();await page.getByRole('menuitem',{name:'编辑歌词'}).click();
 const editor=page.getByRole('dialog',{name:'编辑歌词'});
 await expect(editor).toBeVisible();
 const text=editor.getByLabel('录音歌词',{exact:true});
 await expect(text).toBeFocused();
 await editor.getByLabel('载入歌词文件',{exact:true}).setInputFiles({
  name:'test.lrc',mimeType:'text/plain',buffer:Buffer.from('[00:00.00]Opening line\n[00:10.00]Second line'),
 });
 await expect(text).toHaveValue(/Second line/);
 await editor.getByRole('button',{name:'保存歌词',exact:true}).click();
 await expect(editor).toHaveCount(0);await expect(control).toBeFocused();
 await expect(page.locator('.lyric-lines')).toContainText('Second line');
 await control.click();await page.getByRole('menuitem',{name:'调整歌词时间'}).click();
 const timing=page.getByRole('dialog',{name:'调整歌词时间'}),delay=timing.getByRole('spinbutton',{name:'提前（毫秒）'});
 await delay.fill('900');
 await page.keyboard.press('Escape');await expect(timing).toHaveCount(0);
 await control.click();await page.getByRole('menuitem',{name:'调整歌词时间'}).click();
 await expect(delay).toHaveValue('0');
 await delay.fill('-300');
 await timing.getByRole('button',{name:'保存时间偏移',exact:true}).click();
 await page.reload();await expect(page.locator('.lyric-lines')).toContainText('Second line');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await control.click();await page.getByRole('menuitem',{name:'调整歌词时间'}).click();
 await expect(delay).toHaveValue('-300');
});

test('one library nav entry stays selected for internal tabs and browser history',async({page})=>{
 await open(page);
 const nav=page.getByRole('navigation',{name:isMobile()?'移动主导航':'主导航',exact:true});
 const library=nav.getByRole('button',{name:'收藏库',exact:true});
 await expect(library).toHaveCount(1);
 for(const label of ['我的歌单','我的收藏','最近播放'])await expect(nav.getByText(label,{exact:true})).toHaveCount(0);
 await library.click();await expect(page).toHaveURL(/#library$/);
 const tabs=page.getByRole('navigation',{name:'收藏库分类',exact:true});
 const saved=tabs.getByRole('link',{name:'我的歌单',exact:true});
 const favorites=tabs.getByRole('link',{name:'我的收藏',exact:true});
 const history=tabs.getByRole('link',{name:'最近播放',exact:true});
 await expect(saved).toHaveAttribute('aria-current','page');
 await favorites.click();await expect(page).toHaveURL(/#favorites$/);
 await expect(favorites).toHaveAttribute('aria-current','page');await expect(library).toHaveAttribute('aria-current','page');
 await history.click();await expect(page).toHaveURL(/#history$/);
 await expect(history).toHaveAttribute('aria-current','page');await expect(library).toHaveAttribute('aria-current','page');
 await screenshots(page,'04-library-tabs');
 await page.goBack();await expect(favorites).toHaveAttribute('aria-current','page');
 await page.goForward();await expect(history).toHaveAttribute('aria-current','page');
 await page.reload();await expect(history).toHaveAttribute('aria-current','page');
 await saved.click();await expect(saved).toHaveAttribute('aria-current','page');
});
