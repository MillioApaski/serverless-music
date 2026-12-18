import {expect,test,type Page} from '@playwright/test';

async function prepare(page:Page){
 await page.addInitScript(()=>{
  window.Audio=new Proxy(window.Audio,{construct(target,args){return (window as any).audio=new target(...args)}});
 });
 if(process.env.E2E_LIVE_MIXED!=='1')await page.route('**/api/stream/**',async route=>{
  const response=await route.fetch({url:new URL('/api/fixtures/tone.wav',route.request().url()).href});
  await route.fulfill({response});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'歌单导入',exact:true}).click();
 await page.getByRole('button',{name:'导入授权试听歌单'}).click();
}
const end=(page:Page)=>page.evaluate(()=>{(window as any).audio.currentTime=(window as any).audio.duration-0.85});
test('mixed list skips unmatched without any session, advances on end, stops after third recording',async({page})=>{
 const live=process.env.E2E_LIVE_MIXED==='1';
 if(live)test.setTimeout(150000);
 const sessions:string[]=[];
 page.on('request',r=>{if(r.url().endsWith('/api/playback/session'))sessions.push(r.postDataJSON().url)});
 await prepare(page);
 await expect(page.locator('.preview-track')).toHaveCount(4);
 await expect(page.locator('.preview-track').filter({hasText:'未匹配'}).getByRole('button',{name:/试听/})).toHaveCount(0);
 await page.getByRole('button',{name:'播放全部'}).click();
 for(const title of ['Carefree','Monkeys Spinning Monkeys','Sneaky Snitch']){
  await expect(page.locator('.now-playing strong')).toHaveText(title,{timeout:live?30000:5000});
  await expect.poll(()=>page.evaluate(()=>{const a=(window as any).audio;return a.currentTime>0&&!a.paused}),{timeout:live?35000:6000}).toBe(true);
  if(live){
   expect(await page.evaluate(()=>(window as any).audio.duration)).toBeGreaterThan(120);
   await page.evaluate(()=>{(window as any).audio.currentTime=60});
   await expect.poll(()=>page.evaluate(()=>{const a=(window as any).audio;return !a.seeking&&a.currentTime>60.1}),{timeout:15000}).toBe(true);
  }
  await end(page);
 }
 await expect(page.getByRole('button',{name:'播放',exact:true})).toBeVisible({timeout:live?30000:5000});
 expect(sessions.map(u=>decodeURIComponent(u.split('/').at(-1)!))).toEqual(['Carefree.mp3','Monkeys Spinning Monkeys.mp3','Sneaky Snitch.mp3']);
});
test('shows transport failure separately from unmatched and continues the queue',async({page})=>{
 await prepare(page);
 let failures=0;
 await page.route('**/api/playback/session',async r=>{
  if(r.request().postDataJSON().url.includes('Carefree')){failures++;await r.fulfill({status:502,json:{}})}
  else await r.continue();
 });
 await page.getByRole('button',{name:'播放全部'}).click();
 await expect(page.locator('.now-playing strong')).toHaveText('Monkeys Spinning Monkeys');
 await expect(page.locator('.preview-track').filter({hasText:'Carefree'})).toContainText('播放失败');
 expect(failures).toBe(2);
});
test('retains collections, lyrics, history and paused playback after reload',async({page})=>{
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await prepare(page);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await button('保存到我的歌单').click();await button('收藏 Carefree').click();
 await button('播放全部').click();
 await expect(button('暂停')).toBeVisible();
 await button('查看歌词').click();
 await button('歌词选项').click();
 await page.getByRole('menuitem',{name:'编辑歌词'}).click();
 await page.getByLabel('录音歌词').fill('<tt><body><p begin="0s"><span begin="0s">Hello</span></p></body></tt>');
 await button('保存歌词').click();await expect(page.locator('.lyric-lines')).toContainText('Hello');
 await button('暂停').click();
 await page.reload();
 await expect(page.locator('.now-playing strong')).toHaveText('Carefree');
 await expect(button('播放')).toBeVisible();
 await button('收藏库').click();
 for(const name of ['最近播放','我的收藏']){
  await page.getByRole('link',{name,exact:true}).click();
  await expect(page.locator('.library-row strong')).toHaveText('Carefree');
 }
 await button('收藏库').click();await page.getByRole('button',{name:/开放授权试听.*4 首/}).click();
 await expect(page.locator('.library-row')).toHaveCount(4);
 await button('移除 尚未匹配的录音').click();
 await expect(page.locator('.library-row')).toHaveCount(3);
 await button('发现').click();await button('探索曲库').click();await expect(page.locator('.library-row')).toHaveCount(22);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 expect(errors).toEqual([]);
});
test('local backup restores playlists; revalidation hides the previous user',async({page})=>{
 await prepare(page);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await button('保存到我的歌单').click();await button('设置').click();
 const download=page.waitForEvent('download');
 await button('导出完整备份').click();
 const path=await (await download).path();
 expect(path).toBeTruthy();
 await button('收藏库').click();await page.getByRole('button',{name:/开放授权试听.*4 首/}).click();
 page.on('dialog',d=>void d.accept());await button('删除歌单').click();
 await button('设置').click();await page.getByLabel('从备份恢复',{exact:true}).setInputFiles(path!);
 await expect(page.getByRole('status').filter({hasText:'已恢复'})).toBeVisible();
 await button('收藏库').click();await expect(page.getByRole('button',{name:/开放授权试听.*4 首/})).toBeVisible();
 await page.route('**/api/me',r=>r.fulfill({json:{mode:'access',id:'another-person'}}));
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await expect(page.getByText('登录已失效')).toBeVisible();
 await expect(page.getByRole('button',{name:/开放授权试听.*4 首/})).toHaveCount(0);
});
