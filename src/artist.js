function displayArtistChannel(channelName, channelId, channelImage) {
  var artistChannel = document.getElementById("artistChannel");
  artistChannel.innerHTML = "";

  var channelElement = document.createElement("div");
  channelElement.innerHTML = `
        <img src="${channelImage}" alt="Channel Image" style="width: 75px; height: 75px;">
        <p></p>
        <button class="favoriteButton"><span class="material-symbols-outlined">
        favorite
        </span></button>
        <button class="play-shuffle-button"><span class="material-symbols-outlined">
        shuffle
        </span></button>
    `;

  channelElement.querySelector("p").textContent = channelName.replace(/ - Topic$/, "");
  artistChannel.appendChild(channelElement);

  var favoriteButton = artistChannel.querySelector(".favoriteButton");
  favoriteButton.setAttribute("aria-label","Save artist");
  favoriteButton.setAttribute("aria-pressed", String((JSON.parse(localStorage.getItem("favoriteArtists")) || []).some(a => a.id === channelId)));
  favoriteButton.addEventListener("click", function (event) {
    // Prevent the default behavior of the favorite button
    event.preventDefault();
    // Add the artist to favorites
    addFavoriteArtist(channelName, channelId, channelImage);
    // Stop the propagation of the click event
    event.stopPropagation();
  });

  var playShuffleButton = artistChannel.querySelector(".play-shuffle-button");
  playShuffleButton.addEventListener("click", function (event) {
    event.preventDefault();
    // Add the artist to favorites
    playArtistVideosShuffled(channelId);
    // Stop the propagation of the click event
    event.stopPropagation();

    // Play the artist's videos shuffled
  });

  // Toggle visibility of artistVideos div when artistChannel is clicked
  artistChannel.onclick = async () => {
    const panel = document.getElementById("artistVideos");
    if (panel.style.display !== "none") { panel.style.display = "none"; return; }
    panel.style.display = "block";
    panel.textContent = "Loading songs...";
    try {
      const songs = await artistSongs(channelId);
      if (channelElement.isConnected) displayArtistVideos(songs);
    } catch { panel.textContent = "Couldn't load this artist. Try again later."; }
  };
}

function addFavoriteArtist(channelName, channelId, channelImage) {
  const artists = JSON.parse(localStorage.getItem("favoriteArtists")) || [];
  if (!artists.some(item => item.id === channelId)) {
    artists.push({name:channelName, id:channelId, image:channelImage});
    localStorage.setItem("favoriteArtists", JSON.stringify(artists));
    loadFavoriteArtistsOnLoad();
  }
  document.querySelector("#artistChannel .favoriteButton").setAttribute("aria-pressed", "true");
}

function loadFavoriteArtistsOnLoad() {
  var favoriteArtists = JSON.parse(localStorage.getItem("favoriteArtists")) || [];
  var favoriteArtistsDiv = document.getElementById("favoriteArtists");
  favoriteArtistsDiv.innerHTML = "";

  if (favoriteArtists.length === 0) {
    favoriteArtistsDiv.innerHTML = "<button class='find-artists' onclick='toggleSection(&quot;search&quot;)'><span class='material-symbols-outlined'>person_search</span>Find artists</button>";
  } else {
    for (var i = 0; i < favoriteArtists.length; i++) {
      var artist = favoriteArtists[i];
      var artistDiv = document.createElement("div");
      artistDiv.className = "favorite-artist";

      // Fetch latest channel info
      fetchChannelDetailsAndDisplay(artist, artistDiv);

      favoriteArtistsDiv.appendChild(artistDiv);
    }
  }
}

function fetchChannelDetailsAndDisplay(artist, artistDiv) {
  const image = document.createElement("img");
  image.src = artist.image || "image/songicon.jpg";
  image.alt = artist.name;
  artist.image = image.src;
  artist.name = artist.name.replace(/ - Topic$|VEVO$/, "").trim();
  image.onclick = () => loadFavoriteArtistSongs(artist.id, artist);
  const info = document.createElement("div");
  const name = document.createElement("p");
  name.textContent = artist.name;
  const play = document.createElement("button");
  play.className = "play-artist-videos";
  play.innerHTML = '<span class="material-symbols-outlined">play_arrow</span>';
  play.onclick = () => playFavoriteArtistVideos(artist.id);
  info.append(name,play);
  artistDiv.append(image,info);
}

async function artistSongs(channelId) {
  return rememberVideos(await musicData("search",{type:"video",channelId,videoEmbeddable:"true",maxResults:50}));
}

async function loadFavoriteArtistSongs(channelId, artist) {
  try {
    const songs = await artistSongs(channelId);
    if (document.getElementById("library-section").style.display !== "none")
      displayFavoriteArtistSongs(songs,artist);
  } catch { musicMessage("Artist songs unavailable. Try again later."); }
}

function displayFavoriteArtistSongs(items, artist) {
  window.scrollTo(0,0);
  document.querySelector(".faded").scrollTop = 0;
  // Toggle the visibility of the yourplaylist
  isPlaylistContainerVisible = false;
  togglePlaylistContainerVisibility();

  // Toggle the visibility of the favoriteArtistsContainer
  isFavoriteArtistsContainerVisible = false;
  toggleFavoriteArtistsContainerVisibility();

  var favoriteArtistSongsDiv = document.getElementById("favoriteArtistSongs");
  favoriteArtistSongsDiv.innerHTML =
    '<div class="cut"><button onclick="clearfavsong()"><span class="material-symbols-outlined">keyboard_backspace</span></button><span>Back</span>';

  // Create a container to hold the clicked favorite-artist item
  var clickedArtistContainer = document.createElement("div");
  clickedArtistContainer.className = "favorite-artist2";

  var channelImg = document.createElement("img");
  channelImg.src = artist.image;
  channelImg.alt = "Channel Image";

  // Create a new div to hold the paragraph and play button
  var infoContainer = document.createElement("div");

  var channelParagraph = document.createElement("p");
  channelParagraph.textContent = artist.name;

  // Remove Button
  var removeButton = document.createElement("button");
  removeButton.innerHTML =
    '<span class="material-symbols-outlined">cancel</span>';
  removeButton.className = "remove-btn";

  // Add click event to remove the artist when clicked
  removeButton.addEventListener("click", function () {
    removeFavoriteArtist(artist.id);
  });

  var playButton = document.createElement("button");
  playButton.innerHTML =
    '<span class="material-symbols-outlined">play_arrow</span>';
  playButton.className = "play-artist-videos";
  playButton.title = "Play All Videos";
  playButton.addEventListener("click", function () {
    playFavoriteArtistVideos(artist.id);
  });
  // Append the paragraph and play button to the new div
  infoContainer.appendChild(channelParagraph);
  infoContainer.appendChild(removeButton);
  infoContainer.appendChild(playButton);

  // Append the image and the new div to the main container
  clickedArtistContainer.appendChild(channelImg);
  clickedArtistContainer.appendChild(infoContainer);

  // Append the clicked favorite-artist item to the favoriteArtistSongsDiv
  favoriteArtistSongsDiv.appendChild(clickedArtistContainer);

  // Continue with displaying videos as before
  for (var i = 0; i < items.length; i++) {
    var video = items[i];
    var videoId = video.id.videoId;
    var videoTitle = video.snippet.title;

    var videoDiv = document.createElement("div");
    videoDiv.className = "favorite-artist-song";

    var titleElement = document.createElement("p");
    titleElement.textContent = decodeMusicTitle(videoTitle);

    var videoThumbnail = document.createElement("img");
    videoThumbnail.src = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
    videoThumbnail.loading = "lazy";
    videoThumbnail.alt = "Video Thumbnail";

    videoDiv.appendChild(videoThumbnail);
    videoDiv.appendChild(titleElement);

    // Add click event to play the video when clicked
    videoDiv.addEventListener(
      "click",
      (function (vId) {
        return function () {
          playVideo(vId, items.map(v => v.id.videoId));
        };
      })(videoId)
    );

    favoriteArtistSongsDiv.appendChild(videoDiv);
  }

  // Show the favorite artist's videos container
  favoriteArtistSongsDiv.style.display = "block";
}

loadFavoriteArtistsOnLoad();

function shuffleArray(array) {
  for (var i = array.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
}

function displayArtistVideos(videos) {
  var artistVideos = document.getElementById("artistVideos");
  artistVideos.innerHTML = "<h1>Artist Songs</h1>";

  videos.forEach((video) => {
    var videoTitle = video.snippet.title;
    var videoThumbnail = video.snippet.thumbnails.medium.url;

    var videoElement = document.createElement("div");
    const image = document.createElement("img");
    image.loading = "lazy";
    image.src = videoThumbnail;
    image.alt = "";
    const title = document.createElement("p");
    title.className = "artistVideoTitle";
    title.textContent = decodeMusicTitle(videoTitle);
    videoElement.append(image, title);

    videoElement.addEventListener("click", function () {
      playVideo(video.id.videoId, videos.map(v => v.id.videoId));
    });

    artistVideos.appendChild(videoElement);
  });
}
async function playArtistVideosShuffled(channelId) {
  try {
    const songs = await artistSongs(channelId);
    const ids = songs.map(item => item.id.videoId);
    shuffleArray(ids);
    if (ids.length) playVideo(ids[0],ids);
    else musicMessage("No playable tracks for this artist.");
  } catch { musicMessage("Artist songs unavailable. Try again later."); }
}

function playFavoriteArtistVideos(id) { return playArtistVideosShuffled(id); }

function removeFavoriteArtist(artistId) {
  // Retrieve the list of favorite artists from local storage
  var favoriteArtists =
    JSON.parse(localStorage.getItem("favoriteArtists")) || [];

  // Find the index of the artist to remove
  var indexToRemove = favoriteArtists.findIndex(function (artist) {
    return artist.id === artistId;
  });

  // If the artist is found, remove it from the list
  if (indexToRemove !== -1) {
    favoriteArtists.splice(indexToRemove, 1);

    // Update the local storage with the modified list
    localStorage.setItem("favoriteArtists", JSON.stringify(favoriteArtists));

    // Optionally, you can also update the UI to reflect the removal
    loadFavoriteArtistsOnLoad(); // Reload the favorite artists after removal
  }
  clearfavsong();
}

function clearArtistSearchResults() {
  document.getElementById("artistChannel").innerHTML = "";
  document.getElementById("artistVideos").innerHTML = "";
  document.getElementById("artistSearchInput").value = "";
}
function clearfavsong() {
  document.getElementById("favoriteArtistSongs").innerHTML = "";
  isPlaylistContainerVisible = true;
  togglePlaylistContainerVisibility();
  // Restore the visibility of the favoriteArtistsContainer
  isFavoriteArtistsContainerVisible = true;
  toggleFavoriteArtistsContainerVisibility();
  // Simulate the back gesture
  simulateBackGesture();
}

// You can call simulateBackGesture() when the back gesture is detected, e.g., on swipe or button press
// For example, you can call it in your clearfavsong() function
