// Define the repeat mode (default is "off")
let repeatMode = "off";

// Function to toggle repeat mode
function toggleRepeatMode() {
  if (repeatMode === "off") {
    // Switch to Repeat One mode
    repeatMode = "repeat-one";
  } else {
    // Switch back to Repeat Off mode
    repeatMode = "off";
  }

  // Update the UI to reflect the current repeat mode
  updateRepeatModeButton();
}

// Function to update the repeat button's appearance
function updateRepeatModeButton() {
  const repeatButton = document.getElementById("repeat-button"); // Replace with your button's ID
  if (repeatMode === "repeat-one") {
    repeatButton.innerHTML =
      '<span class="material-symbols-outlined">repeat_one</span>';
    repeatButton.setAttribute("title", "Repeat One");
  } else {
    repeatButton.innerHTML =
      '<span class="material-symbols-outlined">repeat</span>';
    repeatButton.setAttribute("title", "Repeat Off");
  }
}

// Update the button UI on page load
updateRepeatModeButton();

// Load the YouTube IFrame Player API asynchronously
var tag = document.createElement("script");
tag.src = "https://www.youtube.com/iframe_api";
var firstScriptTag = document.getElementsByTagName("script")[0];
firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

displayPlaylist();
const fullscreenButton = document.getElementById("fullscreen-button");
const greenDiv = document.getElementById("green-div");

var player;
var isPlaying = false;
var progressInterval;

function onYouTubeIframeAPIReady() {
  player = new YT.Player("player", {
    height: "360",
    width: "640",
    videoId: "", // Set the initial video ID here
    playerVars: {
      controls: 1,
      playsinline: 1,
      origin: window.location.origin,
    },
    events: {
      onReady: onPlayerReady,
      onStateChange: onPlayerStateChange,
      onAutoplayBlocked,
      onError: onPlayerError, // Handle errors
    },
  });
}

function onPlayerReady(event) {
  playback.ready = true;
  if (currentTrackId()) startTrack(playback.index);
  $("#play-pause").click(togglePlayPause);
  $("#play-pause2").click(togglePlayPause);

  console.log("YouTube Player is ready.");
}

const scrubber = document.getElementById("seek-bar");
const menu = document.getElementById("track-menu");
menu.addEventListener("click", event => {
  if (event.target.closest("button:not(#toggle-timer-btn)")) menu.hidePopover();
});

function clockLabel(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function renderPosition(time, duration) {
  const progress = duration ? 100 * time / duration : 0;
  scrubber.style.setProperty("--played", progress + "%");
  scrubber.setAttribute("aria-valuetext", clockLabel(time) + " of " + clockLabel(duration));
  document.getElementById("elapsed").textContent = clockLabel(time);
  document.getElementById("remaining").textContent = "\u2212" + clockLabel(duration - time);
  document.querySelector(".progress-bar2").style.width = progress + "%";
}

function updateProgressBar() {
  if (scrubber.matches(":active") || playback.waiting) return;
  const duration = player.getDuration() || 0;
  scrubber.disabled = !duration;
  scrubber.max = duration || 1;
  playback.lastTime = player.getCurrentTime() || 0;
  scrubber.value = playback.lastTime;
  renderPosition(+scrubber.value, duration);
}

scrubber.addEventListener("input", () => renderPosition(+scrubber.value, +scrubber.max));
scrubber.addEventListener("change", commitSeek);

// Function to play the next track

function togglePlayPause() {
  if (document.getElementById("mini-player").classList.contains("idle")) {
    hideMiniPlayer();
    toggleSection("search");
    return;
  }
  if (playback.retry) {
    playback.failed.delete(currentTrackId());
    const from = playback.lastTime;
    startTrack(playback.index,from);
  } else if (isPlaying) {
    clearPlaybackTimers();
    player.pauseVideo();
  } else {
    player.playVideo();
  }
}

function updatePlayPauseButton() {
  var button = $("#play-pause");

  button.html(
    isPlaying
      ? '<span class="material-symbols-outlined">pause</span>'
      : '<span class="material-symbols-outlined">play_arrow</span>'
  );
}
function updatePlayPauseButton2() {
  var button = $("#play-pause2");

  button.html(
    isPlaying
      ? '<span class="material-symbols-outlined">pause</span>'
      : '<span class="material-symbols-outlined">play_arrow</span>'
  );
}

function startProgressInterval() {
  clearInterval(progressInterval);
  progressInterval = setInterval(updateProgressBar, 1000);
}

function stopProgressInterval() {
  clearInterval(progressInterval);
}
function downloadCurrentSong() {
  if (player) {
    var videoId = player.getVideoData().video_id;
    if (videoId) {
      var youtDownloadLink = "https://v3.mp3youtube.cc/download/" + videoId;
      console.log(youtDownloadLink);
      // Create an anchor element to trigger the download
      var downloadLink = document.createElement("a");
      downloadLink.href = youtDownloadLink;
      downloadLink.target = "_blank"; // Open in a new tab
      downloadLink.click();
    } else {
      console.error("No video is currently playing.");
    }
  } else {
    console.error("Player not initialized.");
  }
}

var addTopic = true; // Restrict song searches to the music category.
// Function to toggle the addTopic state and update the button text
function toggleTopic() {
  addTopic = !addTopic; // Toggle the state
  toggleButtonText(); // Change the button text
  search(); // Perform a search after toggling
}

function clearSearchResults() {
  searchVersion++;
  cancelSuggestions();
  document.getElementById("plistresults").replaceChildren();
  var artistVideosDiv = document.getElementById("artistVideos");
  document.getElementById("suggestionsBox").innerHTML = "";
  artistVideosDiv.innerHTML = "";
  artistVideosDiv.style.display = "none";
  var results = document.getElementById("results");
  results.innerHTML = "";

  document.getElementById("searchInput").value = "";

  hideToggleButton(); // Hide the toggle button after clearing search results
  document.getElementById("artistChannel").innerHTML = "";
  document.getElementById("artistVideos").innerHTML = "";
  document.getElementById("genre-songs").innerHTML = "";
}

function hideToggleButton() {
  var toggleButton = document.getElementById("searchinfo");
  toggleButton.style.display = "none";
}

function showToggleButton() {
  var toggleButton = document.getElementById("searchinfo");
  toggleButton.style.display = "inline-block"; // Display the toggle button
}

function addToPlaylist(videoId, videoTitle) {
  var playlist = localStorage.getItem("playlist");
  playlistItems = playlist ? JSON.parse(playlist) : [];

  playlistItems.push({
    videoId: videoId,
    videoTitle: videoTitle,
  });

  localStorage.setItem("playlist", JSON.stringify(playlistItems));

  displayPlaylist();
}

// search results
function decodeMusicTitle(value) {
  const decoder = document.createElement("textarea");
  decoder.innerHTML = value.replaceAll("<", "&lt;");
  return decoder.value;
}

function displayResults(response) {
  var results = document.getElementById("results");
  results.innerHTML = "";
  const ids = response.items.map(v => v.id.videoId);

  for (var i = 0; i < response.items.length; i++) {
    var video = response.items[i];
    var videoId = video.id.videoId;
    var videoTitle = truncateTitle(video.snippet.title); // Apply truncateTitle
    var thumbnailUrl = video.snippet.thumbnails.medium.url;

    // Create a result-item container
    var div = document.createElement("div");
    div.className = "result-item";
    div.addEventListener(
      "click",
      (function (id) {
        return function () {
          playVideo(id, ids);
        };
      })(videoId)
    );

    // Create and append the thumbnail
    var thumbnailImg = document.createElement("img");
    thumbnailImg.src = thumbnailUrl;
    thumbnailImg.className = "thumbnail";

    // Create and append the details section
    var detailsDiv = document.createElement("div");
    detailsDiv.className = "result-details";

    var title = document.createElement("p");
    title.className = "result-title";
    title.textContent = decodeMusicTitle(video.snippet.title);

    detailsDiv.appendChild(title);
    const artist = document.createElement("small");
    artist.textContent = video.snippet.channelTitle.replace(/ - Topic$/, "");
    detailsDiv.appendChild(artist);
    div.appendChild(thumbnailImg);
    div.appendChild(detailsDiv);

    results.appendChild(div);
  }
}

// function for trim title
function truncateTitle(title) {
  // Trim content within parentheses, curly braces, square brackets, and Japanese brackets
  title = title
    .replace(/\([^)]*\)|\{[^}]*\}|\[[^\]]*\]|【[^】]*】|「[^」]*」/g, "")
    .trim();
  title = title.replace(/\sft\.\s.*(?=\s-\s)/, "").trim();
  title = title.replace(/\sFeat\.\s.*(?=\s-\s)/, "").trim();
  // Split the title into words
  var words = title.split(" ");

  // If the title has more than 10 words, truncate it
  if (words.length > 10) {
    title = words.slice(0, 10).join(" ") + "...";
  }

  return title;
}

function displayPlaylist() {
  const playlistDiv = document.getElementById("playlist");
  playlistDiv.innerHTML = "";

  const storedPlaylist = localStorage.getItem("playlist");
  if (storedPlaylist) {
    const playlistItems = JSON.parse(storedPlaylist);

    playlistItems.forEach((item, index) => {
      const playlistItem = document.createElement("div");
      playlistItem.className = "playlist-item";

      // Add thumbnail
      const thumbnail = document.createElement("img");
      thumbnail.loading = "lazy";
      thumbnail.src = `https://img.youtube.com/vi/${item.videoId}/mqdefault.jpg`;
      playlistItem.appendChild(thumbnail);

      // Add video title
      const truncatedTitle = truncateTitle(item.videoTitle);
      const videoTitleDiv = document.createElement("div");
      videoTitleDiv.className = "bvideo-title";
      videoTitleDiv.textContent = truncatedTitle;
      playlistItem.appendChild(videoTitleDiv);

      // Play video when clicking on playlist item
      playlistItem.addEventListener("click", () => {
        isShuffleActive = false; // Stop shuffle playback
        playVideo(item.videoId, playlistItems.map(song => song.videoId));
      });

      playlistItem.appendChild(songActions(item.videoId, "Remove from likes", () => removeFromPlaylist(index)));

      // Append playlist item to playlist div
      playlistDiv.appendChild(playlistItem);
    });
  }
}

function removeFromPlaylist(index) {
  // Retrieve the playlist from localStorage
  const storedPlaylist = localStorage.getItem("playlist");
  if (!storedPlaylist) {
    console.error("Playlist not found in localStorage.");
    return;
  }

  // Parse the playlist
  const playlistItems = JSON.parse(storedPlaylist);

  // Validate the index
  if (index >= 0 && index < playlistItems.length) {
    // Remove the video at the specified index
    playlistItems.splice(index, 1);

    // Save the updated playlist back to localStorage
    localStorage.setItem("playlist", JSON.stringify(playlistItems));

    // Refresh the displayed playlist
    displayPlaylist();

    console.log("Updated playlist:", playlistItems);
  } else {
    console.error("Invalid index for removal.");
  }
}

// Function to clear the playlist
function clearPlaylist() {
  localStorage.removeItem("playlist");
  playlistItems = [];
  displayPlaylist();
  currentVideoIndex = 0;
  clearPlaybackTimers();
  playback.ids = [];
  stopProgressInterval();
  if (playback.ready) {
    player.stopVideo();
  }
}

//backup and restore local storage
function backupLocalStorage() {
  const localStorageData = JSON.stringify(localStorage);
  const blob = new Blob([localStorageData], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  // Get current date and month
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0"); // Ensure 2 digits
  const month = String(now.getMonth() + 1).padStart(2, "0"); // Months are zero-based

  // Create file name with current day and month
  const fileName = `photon_backup_${day}_${month}.json`;

  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Function to restore local storage from a backup file
function restoreLocalStorage() {
  document.getElementById("fileInput").click();
}

document
  .getElementById("fileInput")
  .addEventListener("change", function (event) {
    const file = event.target.files[0];
    const reader = new FileReader();
    reader.onload = function (e) {
      const contents = e.target.result;
      const localStorageData = JSON.parse(contents);
      for (const key in localStorageData) {
        if (localStorageData.hasOwnProperty(key)) {
          localStorage.setItem(key, localStorageData[key]);
        }
      }
      showAlert("Local Storage has been restored!");
    };
    reader.readAsText(file);
  });

//touch function only for playprevious and endcurrentsong
var controlsElement = document.getElementById("controls");
var startX, startY;

controlsElement.addEventListener("touchstart", function (e) {
  startX = e.touches[0].clientX;
  startY = e.touches[0].clientY;
});

controlsElement.addEventListener("touchend", function (e) {
  if (e.target.closest("#lyrics-container, #seek-bar, button")) return;
  var endX = e.changedTouches[0].clientX;
  var endY = e.changedTouches[0].clientY;

  var deltaX = endX - startX;
  var deltaY = endY - startY;

  // Set a threshold for swipe detection
  var threshold = 100;

  if (Math.abs(deltaX) > threshold) {
    if (deltaX < 0) {
      endCurrentSong();
    } else {
      playPreviousTrack();
    }
  } else if (Math.abs(deltaY) > threshold) {
    if (deltaY < 0) {
      showMiniPlayer();
      simulateBackGesture();
    }
  }
});

// Only the header dismisses the sheet so lyrics and the scrubber keep their gestures.
const sheetGesture = new Hammer(document.querySelector(".dontn"));
sheetGesture.get("swipe").set({direction: Hammer.DIRECTION_DOWN});
sheetGesture.on("swipedown", hideMiniPlayer);

function showMiniPlayer() {
  var miniPlayer = document.getElementById("mini-player");
  miniPlayer.classList.add("expanded");
}

// Function to hide the mini player
function hideMiniPlayer() {
  var miniPlayer = document.getElementById("mini-player");
  miniPlayer.classList.remove("expanded");
}
//like button
function addToPlaylistFromVideo() {
  const video = player?.getVideoData?.();
  if (!video?.video_id || !video.title) return musicMessage("Play a song first.");
  const likes = JSON.parse(localStorage.getItem("playlist") || "[]");
  if (likes.some(item => item.videoId === video.video_id)) return musicMessage("Already in Liked Songs.");
  likes.push({videoId:video.video_id, videoTitle:video.title});
  localStorage.setItem("playlist",JSON.stringify(likes));
  displayPlaylist();
  musicMessage("Added to Liked Songs.");
}

function extractPlaylistId(playlistLink) {
  var regex = /[&?](?:list|p)=([a-zA-Z0-9_-]{34})/;
  var match = playlistLink.match(regex);

  if (match && match.length > 1) {
    return match[1];
  }

  return null;
}

//mini player
function updateVideoTitleAndThumbnail(title, videoId) {
  // Find the video title and thumbnail elements in your controls
  var videoTitleElement = document.querySelector(".video-title");
  var videoThumbnailElement = document.querySelector(".video-thumbnail");
  console.log(videoTitleElement);
  // Split the title into words
  var words = title.split(" ");

  // If the title has more than 6 words, truncate it
  if (words.length > 6) {
    title = words.slice(0, 6).join(" ") + "...";
  }

  // Set the new video title and thumbnail
  videoTitleElement.textContent = title;
  videoThumbnailElement.src =
    "https://img.youtube.com/vi/" + videoId + "/mqdefault.jpg";
}

function updateMiniPlayer(videoId, videoTitle) {
  var miniThumbnail = document.querySelector(".video-thumbnail");
  var miniTitle = document.querySelector(".video-title");
  console.log(miniTitle);
  // Split the video title into words and limit to 5 words
  var words = videoTitle.split(" ").slice(0, 5);
  var truncatedTitle = words.join(" ");

  miniThumbnail.src = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
  miniTitle.textContent = truncatedTitle;
}

for (const [field, button] of [["searchInput", "myBtn"], ["playlistLinkInput", "myplist"]]) {
  document.getElementById(field).addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    document.getElementById(button).click();
    event.target.blur();
  });
}

function shareCurrentVideo() {
  var currentVideoId = getCurrentVideoId();
  if (currentVideoId) {
    var videoUrl = `https://www.youtube.com/watch?v=${currentVideoId}`;
    copyToClipboard(videoUrl);
    showAlert("Video link has been copied to the clipboard!");
  } else {
    showAlert("Unable to get the current video ID.");
  }
}

function copyToClipboard(text) {
  navigator.clipboard
    .writeText(text)
    .then(() => {
      console.log("Text copied to clipboard:", text);
    })
    .catch((err) => {
      console.error("Unable to copy to clipboard:", err);
    });
}

function getCurrentVideoId() {
  if (player && player.getVideoData) {
    var videoData = player.getVideoData();
    if (videoData && videoData.video_id) {
      return videoData.video_id;
    }
  }
  return null;
}
function toggleButtonText() {
  var toggleButton = document.getElementById("toggleTopic");
  if (addTopic) {
    toggleButton.innerHTML =
      '<span class="material-symbols-outlined">videocam</span>';
  } else {
    toggleButton.innerHTML =
      '<span class="material-symbols-outlined">music_video</span>';
  }
}
toggleButtonText();

function showAlert(message) {
  var modal = document.getElementById("radixAlert");
  var alertMessage = document.querySelector("#radixAlert .text-sm");
  var closeButton = document.querySelector("#radixAlert button");

  alertMessage.textContent = message;
  modal.classList.remove("hidden");
  modal.style.display = "block";

  closeButton.onclick = function () {
    modal.style.display = "none";
  };

  window.onclick = function (event) {
    if (event.target == modal) {
      modal.style.display = "none";
    }
  };
}

function hideModal() {
  var modal = document.getElementById("radixAlert");
  modal.style.display = "none";
}
