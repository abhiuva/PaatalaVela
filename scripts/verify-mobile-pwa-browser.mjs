import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const base = process.env.CASSETTE_TEST_URL || "http://127.0.0.1:3044";
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
const origin = new URL(base).origin;
const song = {id:"fixture-song",title:"Local test song",film:"Test",singers:["Test"],composer:"Test",year:2026,thumbnailUrl:null,story:null,context:null,languageCode:"te",eraCode:"2020s",moods:[],occasions:[],youtubeVideoId:"ccccccccccc",durationSeconds:2700,assignmentId:"fixture-assignment",active:true,embedStatus:"available"};
const liveSong = {...song, youtubeVideoId:"ddddddddddd", title:"Local shared station track"};
const browser = await chromium.launch({headless:true});
try {
  for (const width of [320, 390, 412, 768]) {
    const context = await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    const page = await context.newPage();
    const errs = [];
    page.on("pageerror", error => errs.push(error.message));
    let requests = {music:0,watch:0};
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/watch") {
        requests.watch++;
        return route.fulfill({status:200,json:{ok:true,videos:[{id:"aaaaaaaaaaa",title:"Local test comedy",creator:"Test",durationSeconds:1800,thumbnailUrl:null}],durationSeconds:1800,targetSeconds:1800,fulfilled:true}});
      }
      if (url.pathname === "/api/mood-assistant") {
        requests.music++;
        return route.fulfill({status:200,json:{ok:true,generationId:"fixture",intent:{moods:[],occasions:[],languages:["te"]},assistantResponse:"Local test mix",playlist:[{song,reason:"Fixture"}],playlistDurationSeconds:2700,clarificationRequired:false,providerMode:"fallback",candidateSource:{requested:"youtube",used:"youtube",fallback:false},timings:{totalMs:5}}});
      }
      if (url.pathname === "/api/radio/live") return route.fulfill({status:200,json:{active:true,sessionId:"local-fixture",manifestVersion:"local",serverTime:new Date().toISOString(),channelSlug:"suprabhata-melodies",song:liveSong,offsetSeconds:1,resyncAfterMs:2000}});
      if (url.pathname === "/api/beta-presence") return route.fulfill({status:200,json:{count:0}});
      if (url.pathname.startsWith("/api/")) return route.fulfill({status:200,json:{ok:true}});
      return route.continue();
    });
    await page.addInitScript(() => {
      window.__played = [];
      class Player {
        constructor(id, options) {
          this.options=options; this.id=options.videoId||""; this.state=-1;
          this.frame = document.createElement("iframe"); this.frame.id=id; this.frame.srcdoc="<p>Test iframe</p>";
          document.getElementById(id).replaceWith(this.frame); window.__player=this;
          queueMicrotask(()=>options.events.onReady({target:this}));
        }
        loadVideoById(id) {this.id=id;this.state=1;window.__played.push(id);queueMicrotask(()=>this.options.events.onStateChange({data:1,target:this}));}
        cueVideoById(id) {this.id=id;this.state=5;}
        playVideo() {this.state=1;queueMicrotask(()=>this.options.events.onStateChange({data:1,target:this}));}
        pauseVideo() {this.state=2;this.options.events.onStateChange({data:2,target:this});}
        stopVideo() {this.state=-1;} seekTo() {} getCurrentTime() {return 1;} getPlayerState() {return this.state;}
        getVideoData() {return {video_id:this.id};} setVolume() {} destroy() {this.state=-1;this.frame.remove();}
      }
      window.YT={Player,PlayerState:{ENDED:0,PLAYING:1,PAUSED:2}};
    });
    const sizes=[];
    async function assertPlayer(mode,id) {
      await page.waitForFunction(expected => window.__player?.id === expected && window.__player.state===1, id);
      const rectangle = await page.locator("#telugu-radio-youtube-player").boundingBox();
      assert(rectangle?.width >= 200 && rectangle.height >= 200, `${mode} at ${width}: ${JSON.stringify(rectangle)}`);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth), `${mode}: horizontal overflow`);
      sizes.push(`${mode} ${Math.round(rectangle.width)}x${Math.round(rectangle.height)}`);
    }
    await page.goto(base);
    await page.getByRole("heading",{name:"Make this time yours."}).waitFor();
    assert.equal(requests.music+requests.watch,0);
    await page.locator(".moment-intent").filter({hasText:"Drive mode"}).tap();
    await page.getByRole("heading",{name:"Music for right now."}).waitFor();
    const driveBox=await page.getByRole("button",{name:"Driving",exact:true}).boundingBox();
    const minutesBox=await page.getByRole("button",{name:"Minutes",exact:true}).boundingBox();
    assert(driveBox.height>=44 && minutesBox.height>=44);
    const reject=page.getByRole("button",{name:"Reject analytics"});if(await reject.isVisible())await reject.tap();
    await page.getByRole("button",{name:"Create playlist",exact:true}).tap();
    await page.getByText("Local test mix").waitFor();
    assert.equal(requests.music,1);
    assert.equal(await page.evaluate(()=>window.__played.length),0);
    await page.getByRole("button",{name:"Play",exact:true}).tap();
    await assertPlayer("Listen","ccccccccccc");
    await page.getByRole("button",{name:"Pause playlist"}).tap();
    await page.getByRole("link",{name:"Today",exact:true}).tap();
    await page.locator(".moment-intent").filter({hasText:"Lunch break"}).tap();
    await page.getByRole("button",{name:"Create my session",exact:true}).tap();
    await page.getByText("Your 30 min break has a 30 min session ready.").waitFor();
    assert.equal(requests.watch,1);
    assert.equal(await page.evaluate(()=>window.__played.length),0);
    await page.getByRole("button",{name:"Play session",exact:true}).tap();
    await assertPlayer("Watch","aaaaaaaaaaa");
    await page.getByRole("button",{name:"Pause",exact:true}).tap();
    await page.getByRole("link",{name:"Radio",exact:true}).tap();
    await page.getByText("On air · shared station",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Join live",exact:true}).tap();
    await assertPlayer("Radio","ddddddddddd");
    await page.getByRole("button",{name:"Pause",exact:true}).tap();
    assert.equal(errs.length,0,errs.join("\n"));
    console.log(`PASS at ${width}px: ${sizes.join(", ")}; touch controls and no overflow; confirmed mocked player start only after explicit taps.`);
    await context.close();
  }
  const context=await browser.newContext();
  const page=await context.newPage();
  await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(base);
  const manifest=await page.evaluate(async()=> (await fetch("/manifest.webmanifest")).json());
  assert.equal(manifest.display,"standalone");
  assert.deepEqual(manifest.icons.map(icon=>icon.sizes),["192x192","512x512"]);
  for (const icon of manifest.icons) {
    const response=await context.request.get(base+icon.src);
    assert.equal(response.status(),200); assert.ok(response.headers()["content-type"].includes("image/png"));
  }
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const cached=await page.evaluate(async()=> {
    const cache=await caches.open("cassetteplay-shell-v1");
    return (await cache.keys()).map(req=>new URL(req.url).pathname);
  });
  assert.deepEqual(cached,["/pwa/offline.html"]);
  await context.setOffline(true);
  await page.goto(base+"/watch");
  await page.getByRole("heading",{name:"You're offline."}).waitFor();
  await page.getByText("We don't download or store YouTube videos", {exact:false}).waitFor();
  assert.equal(await page.evaluate(async()=>{try{await fetch("/api/radio/live");return "unexpected success";}catch{return "not cached";}}),"not cached");
  console.log("PASS: install metadata/icon URLs, service worker registration, single offline fallback cache entry, offline public navigation, no cached API.");
  await context.close();
} finally { await browser.close(); }
