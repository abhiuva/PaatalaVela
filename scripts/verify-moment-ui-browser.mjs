import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base="http://127.0.0.1:3043";
const browser=await chromium.launch({headless:true});
try{
 const desktop=await browser.newPage({viewport:{width:1440,height:1000}});
 await desktop.route("**/*",route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 await desktop.goto(base);
 await desktop.getByRole("heading",{name:"Make this time yours."}).waitFor();
 await desktop.getByText("ON AIR",{exact:true}).waitFor();
 await desktop.screenshot({path:"/private/tmp/cassetteplay-moment-desktop.png",fullPage:true});
 await desktop.close();
 const page=await browser.newPage({viewport:{width:390,height:844}});
 let watchRequests=0,musicRequests=0;
 await page.route("**/*",async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base)return route.abort();
  if(url.pathname==="/api/watch"){
    watchRequests++;const req=route.request().postDataJSON();assert.equal(req.meal,"lunch");assert.equal(req.language,"hi");assert.equal(req.minutes,30);
    return route.fulfill({status:200,json:{ok:true,videos:[{id:"aaaaaaaaaaa",title:"Sample 15-minute comedy",creator:"Example creator",durationSeconds:900,thumbnailUrl:null},{id:"bbbbbbbbbbb",title:"Sample follow-up comedy",creator:"Example creator",durationSeconds:900,thumbnailUrl:null}],durationSeconds:1800,targetSeconds:1800,fulfilled:true}});
  }
  if(url.pathname==="/api/mood-assistant"){
    musicRequests++;const req=route.request().postDataJSON();assert.equal(req.message,"Telugu driving songs");assert.equal(req.selections.durationMinutes,45);assert.equal(req.selections.language,"te");
    const song={id:"test-song",title:"Sample driving song",film:"Example",year:2025,singers:["Creator"],composer:"Creator",thumbnailUrl:null,story:null,context:null,languageCode:"te",eraCode:"2020s",moods:[],occasions:[],youtubeVideoId:"ccccccccccc",durationSeconds:2700,assignmentId:"sample-assignment",active:true,embedStatus:"available"};
    return route.fulfill({status:200,json:{ok:true,generationId:"example",intent:{moods:[],occasions:[],languages:["te"],durationMinutes:45},assistantResponse:"Example music mix",playlist:[{song,reason:"Example"}],playlistDurationSeconds:2700,clarificationRequired:false,providerMode:"fallback",candidateSource:{requested:"youtube",used:"youtube",fallback:false},timings:{totalMs:5}}});
  }
  return route.continue();
 });
 await page.addInitScript(()=>{
  window.__played=[]; class Player{constructor(_id,o){this.o=o;this.id=o.videoId||"";this.state=-1;window.__player=this;queueMicrotask(()=>o.events.onReady({target:this}));} loadVideoById(id){this.id=id;this.state=1;window.__played.push(id);queueMicrotask(()=>this.o.events.onStateChange({data:1,target:this}));}cueVideoById(id){this.id=id;this.state=5;}playVideo(){this.state=1;queueMicrotask(()=>this.o.events.onStateChange({data:1,target:this}));}pauseVideo(){this.state=2;this.o.events.onStateChange({data:2,target:this});}stopVideo(){this.state=-1;}seekTo(){}getCurrentTime(){return 0;}getPlayerState(){return this.state;}getVideoData(){return{video_id:this.id};}setVolume(){}destroy(){this.state=-1;}}
  window.YT={Player,PlayerState:{ENDED:0,PLAYING:1,PAUSED:2}};
 });
 await page.goto(base);
 await page.getByRole("heading",{name:"Make this time yours."}).waitFor();
 await page.getByText("ON AIR",{exact:true}).waitFor();
 assert.equal(watchRequests+musicRequests,0);
 const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);
 assert.equal(await noOverflow(),true);
 await page.screenshot({path:"/private/tmp/cassetteplay-moment-mobile.png",fullPage:true});
 await page.locator(".moment-intent").filter({hasText:"Lunch break"}).click();
 await page.getByRole("heading",{name:"Plan your meal break"}).waitFor();
 assert.equal(await page.getByLabel("Meal",{exact:true}).inputValue(),"lunch");
 assert.equal(watchRequests,0);
 await page.getByLabel("Language",{exact:true}).selectOption("hi");
 await page.getByRole("button",{name:"Create my session"}).click();
 await page.getByText("Your 30 min break has a 30 min session ready.").waitFor();
 assert.equal(await noOverflow(),true);
 await page.screenshot({path:"/private/tmp/cassetteplay-moment-watch.png",fullPage:true});
 await page.getByRole("button",{name:"Play session",exact:true}).click();
 await page.waitForFunction(()=>window.__player?.id==="aaaaaaaaaaa"&&window.__player?.state===1);
 await page.getByRole("button",{name:"Pause",exact:true}).click();
 await page.getByRole("link",{name:"Today",exact:true}).click();
 await page.locator(".moment-intent").filter({hasText:"Drive mode"}).click();
 assert.equal(await page.getByLabel("What fits this moment?").inputValue(),"Telugu driving songs");
 assert.equal(musicRequests,0);
 const reject=page.getByRole("button",{name:"Reject analytics"});if(await reject.isVisible())await reject.click();
 await page.getByRole("button",{name:"Create playlist"}).click();
 await page.getByText("Example music mix").waitFor();
 await page.screenshot({path:"/private/tmp/cassetteplay-moment-listen.png",fullPage:true});
 await page.getByRole("button",{name:"Play",exact:true}).click();
 await page.waitForFunction(()=>window.__player?.id==="ccccccccccc"&&window.__player?.state===1);
 await page.getByRole("button",{name:"Pause playlist"}).click();
 await page.getByRole("link",{name:"Radio",exact:true}).click();
 await page.getByText("On air · shared station",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Join live",exact:true}).click();
 await page.waitForFunction(()=>window.__player?.state===1);
 await page.getByRole("button",{name:"Pause",exact:true}).click();
 assert.equal(await noOverflow(),true);
 console.log("PASS: desktop/mobile home, lunch prefill, Hindi Watch, driving prefill, explicit playback, radio join and no horizontal overflow.");
}finally{await browser.close();}
