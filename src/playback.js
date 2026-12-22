// One queue owns transitions for search, shuffle, library and chart playback.
const playback = {
  ids: [], index: -1, ready: false, failed: new Set(),
  timer: null, skip: null, waiting: false, seeks: 0, pausedSeek: false, lastTime: 0, seekOrigin: null, retry: false
};
const playerStatus = document.getElementById("player-status");

function currentTrackId() {
  return playback.ids[playback.index];
}

function clearPlaybackTimers() {
  clearTimeout(playback.timer);
  clearTimeout(playback.skip);
  playback.waiting = false;
}

function playVideo(id, ids = [id]) {
  if (!id) return;
  playback.ids = [...new Set(ids.filter(Boolean))];
  if (!playback.ids.includes(id)) playback.ids.unshift(id);
  playback.failed.clear();
  startTrack(playback.ids.indexOf(id));
}

function startTrack(index, from = 0) {
  clearPlaybackTimers();
  stopProgressInterval();
  playback.index = index;
  playback.retry = false;
  playback.seekOrigin = null;
  playback.lastTime = 0;
  playback.seeks = 0;
  playback.pausedSeek = false;
  const id = currentTrackId();
  playerStatus.textContent = "Loading...";
  isPlaying = false;
  updatePlayPauseButton();
  updatePlayPauseButton2();
  scrubber.disabled = true;
  scrubber.value = 0;
  renderPosition(0,0);
  document.getElementById("mini-player").classList.remove("idle");
  const name = catalog.get(id)?.snippet.title || "Loading...";
  updateVideoTitleAndThumbnail(name,id);
  document.querySelector(".video-title2").textContent = name;
  document.getElementById("track-artist").textContent = "";
  lyricRequest?.abort();
  clearInterval(lyricTimer);
  lyricTrack = null;
  lyricPanel.textContent = "Waiting for track...";
  if (!playback.ready) {
    playback.timer = setTimeout(() => {
      playerStatus.textContent = "Player unavailable";
      musicMessage("YouTube hasn't connected. Check your connection and reload.");
    },15000);
    return;
  }
  watchBuffer(from);
  player.loadVideoById({videoId:id,startSeconds:from});
}

function stepTrack(direction, automatic = false) {
  const {ids,index,failed} = playback;
  if (!ids.length) return;
  for (let offset=1; offset<=ids.length; offset++) {
    const next = (index + direction*offset + ids.length) % ids.length;
    if (!failed.has(ids[next]) && (!automatic || next !== index)) {
      startTrack(next);
      return;
    }
  }
  playerStatus.textContent = "No playable tracks";
  musicMessage("No more playable tracks. Choose another song.");
}
function playNextVideo() { stepTrack(1); }
function playPreviousTrack() { stepTrack(-1); }
function endCurrentSong() { stepTrack(1); }

function watchBuffer(position) {
  if (playback.waiting) return;
  playback.waiting = true;
  playback.timer = setTimeout(() => {
    playback.waiting = false;
    if (player.getPlayerState() === YT.PlayerState.PLAYING) {
      playerStatus.textContent = "";
      playback.seekOrigin = null;
      return;
    }
    if (playback.seekOrigin !== null && !playback.pausedSeek) {
      const origin = playback.seekOrigin;
      playback.seekOrigin = null;
      musicMessage("That position didn't load. Resuming from the last played position.");
      playerStatus.textContent = "Resuming...";
      watchBuffer(origin);
      player.seekTo(origin,true);
      player.playVideo();
    } else if (playback.seeks === 0 && !playback.pausedSeek) {
      playback.seeks++;
      playerStatus.textContent = "Reconnecting...";
      watchBuffer(position);
      player.loadVideoById({videoId:currentTrackId(),startSeconds:position});
    } else {
      playback.retry = true;
      playerStatus.textContent = "Tap play to retry";
      isPlaying = false;
      updatePlayPauseButton();
      updatePlayPauseButton2();
      musicMessage("Playback stalled. Tap play to retry or choose another song.");
    }
  },10000);
}

function commitSeek() {
  if (!playback.ready || scrubber.disabled) return;
  clearPlaybackTimers();
  playback.pausedSeek = player.getPlayerState() === YT.PlayerState.PAUSED;
  playback.seeks = 0;
  playback.seekOrigin = playback.pausedSeek ? null : playback.lastTime;
  const target = Math.min(+scrubber.value, Math.max(0,player.getDuration()-0.5));
  playerStatus.textContent = "Seeking...";
  watchBuffer(target);
  player.seekTo(target,true);
  if (playback.pausedSeek) {
    clearPlaybackTimers();
    playerStatus.textContent = "";
  }
}

function onPlayerStateChange(event) {
  const id = currentTrackId();
  if (!id || playback.failed.has(id)) return;
  const data = event.target.getVideoData();
  if (data.video_id && data.video_id !== id) return;
  const state = event.data;
  const states = YT.PlayerState;
  if (state === states.BUFFERING) {
    playerStatus.textContent = "Buffering...";
    watchBuffer(player.getCurrentTime() || 0);
    return;
  }
  if (state === states.UNSTARTED || state === states.CUED) return;
  clearPlaybackTimers();
  playerStatus.textContent = "";
  isPlaying = state === states.PLAYING;
  stopProgressInterval();
  if (isPlaying) {
    playback.retry = false;
    playback.seekOrigin = null;
    playback.seeks = 0;
    playback.pausedSeek = false;
    updateVideoTitleAndThumbnail(data.title || "Now Playing",id);
    updateVideoTitle2();
    updateProgressBar();
    startProgressInterval();
    if (playback.recommendedFor !== id) {
      playback.recommendedFor = id;
      recommendSimilarSongs(id);
    }
  } else if (state === states.PAUSED) {
    updateProgressBar();
  }
  updatePlayPauseButton();
  updatePlayPauseButton2();
  if (state === states.ENDED) {
    if (repeatMode === "repeat-one") {
      player.seekTo(0,true);
      player.playVideo();
    } else playNextVideo();
  }
}

function onPlayerError(event) {
  const id = currentTrackId();
  const reported = event.target?.getVideoData?.()?.video_id;
  if (!id || (reported && reported !== id) || playback.failed.has(id)) return;
  clearPlaybackTimers();
  stopProgressInterval();
  isPlaying = false;
  updatePlayPauseButton();
  updatePlayPauseButton2();
  scrubber.disabled = true;
  playback.retry = true;
  playerStatus.textContent = "Track unavailable";
  if (![2,100,101,150].includes(event.data)) {
    musicMessage("YouTube couldn't play this song. Tap play to retry.");
    return;
  }
  playback.failed.add(id);
  const canSkip = playback.failed.size < 3 && playback.ids.some(next => !playback.failed.has(next));
  musicMessage(canSkip ? "Track unavailable. Skipping to the next song." : "Track unavailable. Choose another song.");
  if (canSkip) playback.skip = setTimeout(() => stepTrack(1,true),1500);
}

function onAutoplayBlocked() {
  clearPlaybackTimers();
  isPlaying = false;
  updatePlayPauseButton();
  updatePlayPauseButton2();
  playerStatus.textContent = "Tap play to start";
  musicMessage("Tap play to start playback.");
}
