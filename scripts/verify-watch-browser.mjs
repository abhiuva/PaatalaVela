import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:3037';
const browser = await chromium.launch({headless: true});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let requests = 0;
  const videos = [
    { id: 'aaaaaaaaaaa', title: 'Sample Telugu comedy sketch', creator: 'Example creator', durationSeconds: 720, thumbnailUrl: null },
    { id: 'bbbbbbbbbbb', title: 'Sample comedy scene', creator: 'Example creator', durationSeconds: 540, thumbnailUrl: null },
    { id: 'ccccccccccc', title: 'Sample stand-up clip', creator: 'Example creator', durationSeconds: 600, thumbnailUrl: null },
  ];
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname === '/api/watch') {
      const request = route.request().postDataJSON();
      assert.equal(request.meal, 'lunch');
      assert.equal(request.minutes, 30);
      assert.equal(request.language, 'hi');
      requests++;
      return route.fulfill({status: 200, json: requests === 1
        ? {ok: true, videos, durationSeconds: 1860, targetSeconds: 1800, fulfilled: true}
        : {ok: true, videos: [], durationSeconds: 0, targetSeconds: 1800, fulfilled: false, reason: 'daily-cap'}});
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    window.__played=[];
    class Player {
      constructor(_id, o) { this.o=o; this.id=o.videoId||''; this.state=-1; window.__player=this; queueMicrotask(()=>o.events.onReady({target:this})); }
      loadVideoById(id) { this.id=id; this.state=1; window.__played.push(id); queueMicrotask(()=>this.o.events.onStateChange({data:1,target:this})); }
      cueVideoById(id) { this.id=id; this.state=5; }
      playVideo(){this.state=1;queueMicrotask(()=>this.o.events.onStateChange({data:1,target:this}));}
      pauseVideo(){this.state=2;} stopVideo(){this.state=-1;} seekTo(){}
      getCurrentTime(){return 0;} getPlayerState(){return this.state;} getVideoData(){return {video_id:this.id};} setVolume(){}
      destroy(){this.state=-1;window.__destroyed=true;}
      end(){this.state=0;this.o.events.onStateChange({data:0,target:this});}
    }
    window.YT={Player,PlayerState:{ENDED:0,PLAYING:1,PAUSED:2}};
  });
  await page.goto(base);
  await page.getByRole('link', {name: 'Watch · Meal breaks'}).click();
  await page.getByRole('heading', {name: 'Enjoy your break.'}).waitFor();
  await page.getByLabel('Meal', {exact:true}).selectOption('lunch');
  assert.equal(await page.getByLabel('Meal', {exact:true}).inputValue(), 'lunch');
  await page.getByLabel('Language', {exact:true}).selectOption('hi');
  await page.getByRole('button',{name:'Create my session'}).click();
  await page.getByText('Your 30 min break has a 31 min session ready.').waitFor();
  assert.equal(await page.evaluate(()=>window.__played.length),0);
  await page.getByRole('button',{name:'Play session',exact:true}).click();
  await page.waitForFunction(()=>window.__player?.id==='aaaaaaaaaaa' && window.__player?.state===1);
  await page.evaluate(()=>window.__player.end());
  await page.waitForFunction(()=>window.__player?.id==='bbbbbbbbbbb' && window.__player?.state===1);
  await page.getByRole('button',{name:'Try different videos'}).click();
  await page.getByText("Today's shared beta search limit is reached. Try again later.").waitFor();
  assert.equal(await page.evaluate(()=>window.__player.id),'bbbbbbbbbbb');
  await page.getByRole('button',{name:'Next video'}).click();
  await page.waitForFunction(()=>window.__player?.id==='ccccccccccc' && window.__player?.state===1);
  await page.evaluate(()=>window.__player.end());
  await page.getByText('Session finished. Enjoy the rest of your day!').waitFor();
  await page.waitForFunction(()=>window.__destroyed===true);
  assert.deepEqual(await page.evaluate(()=>window.__played),['aaaaaaaaaaa','bbbbbbbbbbb','ccccccccccc']);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),true);
  await page.getByRole('link',{name:'Listen',exact:true}).click();
  await page.getByText('Mood Assistant beta',{exact:true}).waitFor();
  console.log('PASS: mobile viewport Listen → Watch → lunch 30 min → 31-min session → explicit play → auto next → quota failure preserves playback → finish without looping → Listen');
} finally { await browser.close(); }
