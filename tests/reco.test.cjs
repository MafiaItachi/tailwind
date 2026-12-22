const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const context = {
  currentTrackId:()=>null, catalog:new Map(), localStorage:{getItem:()=>null},
  document:{getElementById:()=>({replaceChildren(){}})}
};
vm.runInNewContext(fs.readFileSync("src/reco.js","utf8"),context);
const videos = new Map([
  ["other",{snippet:{title:"Elsewhere",channelId:"x"}}],
  ["match",{snippet:{title:"Midnight Rain",channelTitle:"NovaVEVO"}}],
  ["bad",{snippet:{title:"Nova - trailer"}}]
]);
function ids(likes,current,day=0) {
  return Array.from(context.buildMix(likes,videos,current,day),song=>song.id);
}
test("artist matches outrank favorites and unrelated tracks, excluding current and filtered videos",()=>{
  const like = {videoId:"liked",videoTitle:"Nova - Skyline"};
  assert.deepEqual(ids([like,like]),["match","liked","other"]);
  assert.deepEqual(ids([like],"liked"),["match","other"]);
  assert.deepEqual(ids([{...like,videoTitle:"Skyline",channelTitle:"Nova - Topic"}]),["match","liked","other"]);
});
test("large libraries rotate daily and keep the mix bounded",()=>{
  const likes = Array.from({length:1000},(_,i)=>({videoId:String(i),videoTitle:"Tune "+(i*738293)}));
  assert.equal(ids(likes).length,15);
  assert.notEqual(ids(likes)[0],ids(likes,null,1)[0]);
  assert.deepEqual(ids([],"match"),["other"]);
});
