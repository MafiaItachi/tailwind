const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function load(file, extras) {
  const context = vm.createContext({
    document: { addEventListener() {}, getElementById: () => ({classList:{remove(){}}}), querySelector: () => ({classList:{remove(){}}}) },
    URLSearchParams, AbortSignal, ...extras
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/',file),'utf8'),context);
  return context;
}

test('public requests coalesce and survive reload without storing credentials',async () => {
  const storage = new Map();
  let calls = 0;
  const options = {
    API_KEYe:'test-key',
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    fetch:async () => { calls++; return {ok:true,json:async()=>({items:[1]})}; }
  };
  const app = load('music-data.js',options);
  const query = {q:'test',type:'video'};
  await Promise.all([app.musicData('search',query),app.musicData('search',{type:'video',q:'test'})]);
  await load('music-data.js',options).musicData('search',query);
  assert.equal(calls,1);
  assert.ok(![...storage.values()].join('').includes(options.API_KEYe));
  await app.musicData('search',query,{refresh:true});
  assert.equal(calls,2);
});

test('quota rejection suppresses network retries but allows cached reads',async () => {
  let calls=0;
  const app=load('music-data.js',{API_KEYe:'test',fetch:async()=>{
    calls++;
    return calls===1 ? {ok:true,json:async()=>({items:[1]})} :
      {ok:false,status:403,json:async()=>({error:{errors:[{reason:'quotaExceeded'}]}})};
  }});
  await app.musicData('videos',{});
  await assert.rejects(app.musicData('search',{q:'a'}),/limit/);
  await assert.rejects(app.musicData('search',{q:'b'}),/limit/);
  assert.equal((await app.musicData('videos',{}))[0],1);
  assert.equal(calls,2);
});

function mockPlayer() {
  const timers=new Map(), played=[], seeks=[];
  const noop=()=>{};
  const app=load('playback.js',{
    setTimeout(fn){timers.set(fn,fn);return fn;},clearTimeout(fn){timers.delete(fn);},
    clearInterval:noop,stopProgressInterval:noop,updatePlayPauseButton:noop,
    updatePlayPauseButton2:noop,renderPosition:noop,updateVideoTitleAndThumbnail:noop,
    lyricPanel:{},lyricRequest:null,lyricTimer:null,scrubber:{},catalog:new Map(),
    musicMessage:noop,YT:{PlayerState:{PLAYING:1,PAUSED:2}},
    player:{loadVideoById:({videoId})=>played.push(videoId),getPlayerState:()=>3,
      getDuration:()=>180,seekTo:t=>seeks.push(t),playVideo:noop}
  });
  vm.runInContext('playback.ready=true',app);
  function advance() {
    const fn = timers.values().next().value;
    assert.ok(fn);
    timers.delete(fn);
    fn();
  }
  return {app,advance,timers,played,seeks};
}

test('skip unavailable songs once, stop after three and cancel stale skips',()=>{
  const {app,advance,timers,played}=mockPlayer();
  app.playVideo('a',['a','b','c','d']);
  for (const code of [150,101]) {
    app.onPlayerError({data:code});
    advance();
  }
  app.onPlayerError({data:100});
  assert.deepEqual(played,['a','b','c']);
  assert.equal(timers.size,0);
  app.playVideo('x',['x','y']);
  app.onPlayerError({data:150});
  app.playVideo('z');
  assert.equal(timers.size,1);
  assert.equal(played.at(-1),'z');
});

test('stalled seek returns to last good time, then retries once at most',()=>{
  const {app,advance,timers,played,seeks}=mockPlayer();
  app.playVideo('a');
  vm.runInContext('playback.lastTime=8; scrubber.disabled=false; scrubber.value=69',app);
  app.commitSeek();
  advance();
  assert.deepEqual(seeks,[69,8]);
  advance();
  advance();
  assert.deepEqual(played,['a','a']);
  assert.equal(timers.size,0);
});

test('song search filters Shorts, repeated titles and long uploads before playback',async()=>{
  const app=load('music-data.js',{decodeMusicTitle:t=>t});
  app.musicData=async(endpoint,params)=>{
    if(endpoint==='search'){
      assert.equal(params.videoCategoryId,'10');
      assert.equal(params.videoEmbeddable,'true');
      return ['Dance #shorts','Theme (Official Audio)','Theme','Game trailer','Clip','DJ Set'].map((title,i)=>({
        id:{videoId:String(i)},snippet:{title}
      }));
    }
    assert.equal(params.id,'1,4,5');
    return ['PT4M','PT40S','PT1H'].map((duration,i)=>({id:['1','4','5'][i],contentDetails:{duration}}));
  };
  const results=await app.searchTracks({q:'game'});
  assert.equal(results.length,1);
  assert.equal(results[0].id.videoId,'1');
});
