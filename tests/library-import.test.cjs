const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

function setup(reply) {
  const store = new Map();
  const app = vm.createContext({
    URLSearchParams, AbortSignal, displayPlaylist() {},
    localStorage: {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    async fetch(url,opts) {
      assert.equal(opts.headers.Authorization,"Bearer fixture");
      assert.equal(opts.cache,"no-store");
      assert.ok(!url.includes("fixture"));
      const result = reply(new URL(url));
      return {ok:!result.status,status:result.status,json:async()=>result};
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/library-import.js"),"utf8"),app);
  return {app,store};
}

test("likes are paginated, merged by ID and safe to import twice",async()=>{
  const {app,store}=setup(url=>{
    assert.equal(url.searchParams.get("myRating"),"like");
    assert.equal(url.searchParams.get("part"),"snippet,contentDetails");
    return url.searchParams.has("pageToken")
      ? {items:[{id:"b",snippet:{title:"Repeat",categoryId:"10"},contentDetails:{duration:"PT4M"}},{id:"c",snippet:{title:"Third",categoryId:"10"},contentDetails:{duration:"PT4M"}}]}
      : {items:[{id:"a",snippet:{title:"Duplicate",categoryId:"10"},contentDetails:{duration:"PT4M"}},{id:"b",snippet:{title:"New",categoryId:"10"},contentDetails:{duration:"PT4M"}}],nextPageToken:"next"};
  });
  store.set("playlist",JSON.stringify([{videoId:"a",videoTitle:"Local"}]));
  assert.equal(await app.importLikes("fixture"),2);
  assert.equal(await app.importLikes("fixture"),0);
  assert.deepEqual(JSON.parse(store.get("playlist")).map(x=>x.videoTitle),["New","Third","Local"]);
});

test("failed second page leaves existing likes unchanged",async()=>{
  const {app,store}=setup(url=>url.searchParams.has("pageToken") ? {status:403} :
    {items:[{id:"b",snippet:{title:"New",categoryId:"10"},contentDetails:{duration:"PT4M"}}],nextPageToken:"next"});
  store.set("playlist","[]");
  await assert.rejects(app.importLikes("fixture"));
  assert.equal(store.get("playlist"),"[]");
});

test("import skips saved playlists and stores playable items from new ones",async()=>{
  const {app,store}=setup(url=>{
    if (url.pathname.endsWith("/playlists")) return {items:[{id:"old"},{id:"new",snippet:{title:"Music"}}]};
    assert.equal(url.searchParams.get("playlistId"),"new");
    return {items:[{snippet:{title:"Private"}},{snippet:{title:"Track",resourceId:{videoId:"v"},thumbnails:{medium:{}}}}]};
  });
  store.set("savedPlaylists",JSON.stringify({"Existing (old)":[{id:"local"}]}));
  assert.equal((await app.importPlaylists("fixture")).count,1);
  const saved=JSON.parse(store.get("savedPlaylists"));
  assert.equal(saved["Existing (old)"][0].id,"local");
  assert.deepEqual(saved["Music(new)"],[{id:"v",title:"Track"}]);
});

test("likes import skips clips, long videos, missing durations and non-music",async()=>{
  const items = ["PT3M","PT3M1S","PT10M","PT10M1S","PT1H",undefined,"PT4M","PT5M"].map((duration,i)=>({
    id:String(i),snippet:{title:i===7?"Song #shorts":"Song",categoryId:i===6?"20":"10"},contentDetails:{duration}
  }));
  const {app,store}=setup(()=>({items}));
  assert.equal(await app.importLikes("fixture"),2);
  assert.deepEqual(JSON.parse(store.get("playlist")).map(song=>song.videoId),["1","2"]);
});

test("legacy 101-song order, new local likes and repeated YouTube sync",async()=>{
  const video = id=>({id:String(id),snippet:{title:"Song "+id,categoryId:"10"},contentDetails:{duration:"PT4M"}});
  const ids = Array.from({length:101},(_,i)=>String(i));
  const remote = ids.slice(6,100).map(video);
  const {app,store}=setup(()=>({items:remote}));
  store.set("playlist",JSON.stringify(ids.map(videoId=>({videoId}))));
  const order = ()=>JSON.parse(store.get("playlist")).map(song=>song.videoId);
  const expected = ["100",...ids.slice(6,100),...ids.slice(0,6)];
  assert.equal(await app.importLikes("fixture"),0);
  assert.deepEqual(order(),expected);
  app.saveLocalLike({videoId:"101"});
  app.saveLocalLike({videoId:"101"});
  assert.deepEqual(order(),["101",...expected]);
  remote.unshift(video(103),video(102));
  assert.equal(await app.importLikes("fixture"),2);
  assert.equal(await app.importLikes("fixture"),0);
  assert.deepEqual(order(),["103","102","101",...expected]);
});

test("Sync requests Google access after reload and reuses the active session",async()=>{
  const {app,store}=setup(()=>({items:[{id:"fresh",snippet:{title:"Song",categoryId:"10"},contentDetails:{duration:"PT4M"}}]}));
  store.set("playlist",JSON.stringify([{videoId:"old"}]));
  let requests=0, syncs=0, callback;
  const controls={};
  app.document={
    getElementById:id=>controls[id]??={open:true,addEventListener(){}},
    querySelectorAll:()=>[],querySelector:()=>null
  };
  app.window=app;
  app.google={accounts:{oauth2:{initTokenClient(options){
    callback=options.callback;
    return {requestAccessToken(){requests++}};
  }}}};
  app.syncPlaylists=async()=>{syncs++;return 2};
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/login.js"),"utf8"),app);
  app.syncLibrary();
  assert.equal(requests,1);
  await callback({access_token:"fixture",expires_in:3600});
  assert.equal(JSON.parse(store.get("playlist"))[0].videoId,"fresh");
  assert.match(controls.accountStatus.textContent,/New liked songs: 1/);
  await app.syncLibrary();
  assert.equal(requests,1);
  assert.equal(syncs,2);
  assert.match(controls.accountStatus.textContent,/New liked songs: 0/);
  assert.equal(controls.syncPlaylistsButton.disabled,false);
  assert.ok(!JSON.stringify([...store]).includes("fixture"));
});

test("returning Google session syncs likes first and respects local removals",async()=>{
  const {app,store}=setup(()=>({items:["new","removed"].map(id=>({
    id,snippet:{title:id,categoryId:"10"},contentDetails:{duration:"PT4M"}
  }))}));
  store.set("youtubeLikesImported","1");
  store.set("youtubeLikeIds",'["removed"]');
  store.set("playlist",'[{"videoId":"old"}]');
  let silent, calls=0;
  const controls={};
  app.document={getElementById:id=>controls[id]??={addEventListener(){}},querySelectorAll:()=>[],querySelector:()=>null};
  app.window=app;
  app.google={accounts:{oauth2:{initTokenClient(options){
    return {requestAccessToken(){calls++;silent=options}};
  }}}};
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/login.js"),"utf8"),app);
  assert.equal(silent.prompt,"none");
  await silent.callback({access_token:"fixture",expires_in:3600});
  assert.deepEqual(JSON.parse(store.get("playlist")).map(s=>s.videoId),["new","old"]);
  app.autoSyncLikes();
  assert.equal(calls,1);
  vm.runInContext("expiresAt=0;lastAutoSync=0;autoSyncLikes()",app);
  silent.error_callback({type:"popup_failed_to_open"});
  assert.match(controls.accountStatus.textContent,/paused/);
  assert.equal(controls.loginButton.disabled,false);
  assert.equal(calls,2);
});
