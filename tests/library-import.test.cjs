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
  assert.deepEqual(JSON.parse(store.get("playlist")).map(x=>x.videoTitle),["Local","New","Third"]);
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
