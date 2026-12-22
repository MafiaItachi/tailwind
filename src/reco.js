// -------------- reco.js START --------------

// Helper: Truncate title if too long
function truncateTitle(title, maxLength = 50) {
  return title.length > maxLength ? title.substring(0, maxLength) + "..." : title;
}

// Helper: Similarity check (better algorithm)
function getSimilarity(string1, string2) {
  string1 = string1.toLowerCase().replace(/[^a-z0-9]/g, ""); // Clean
  string2 = string2.toLowerCase().replace(/[^a-z0-9]/g, "");
  let longer = string1.length > string2.length ? string1 : string2;
  let shorter = string1.length > string2.length ? string2 : string1;

  if (longer.length === 0) return 1.0;
  return (longer.length - editDistance(longer, shorter)) / parseFloat(longer.length);
}

// Helper: Edit distance calculation
function editDistance(s1, s2) {
  s1 = s1.toLowerCase();
  s2 = s2.toLowerCase();

  const costs = new Array();
  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i === 0)
        costs[j] = j;
      else {
        if (j > 0) {
          let newValue = costs[j - 1];
          if (s1.charAt(i - 1) !== s2.charAt(j - 1))
            newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
          costs[j - 1] = lastValue;
          lastValue = newValue;
        }
      }
    }
    if (i > 0)
      costs[s2.length] = lastValue;
  }
  return costs[s2.length];
}

// Main Function: Fetch similar songs
function recommendSimilarSongs(videoId) {
  // Reuse catalog entries instead of requesting relatedToVideoId for every play.
  const candidates = [...catalog.values()].filter(v => v.id.videoId !== videoId);
  const artist = catalog.get(videoId)?.snippet.channelId;
  candidates.sort((a,b) => Number(b.snippet.channelId === artist) - Number(a.snippet.channelId === artist));
  displaySimilarRecommendations(candidates.slice(0,15));
}

// Display Function
function displaySimilarRecommendations(videos) {
  var recommendationsDiv = $("#recommendations");
  recommendationsDiv.empty(); // Clear old

  var shownTitles = [];

  videos.forEach((video) => {
    var videoTitle = truncateTitle(video.snippet.title);
    var videoId = video.id.videoId;
    var thumbnailUrl = video.snippet.thumbnails.medium.url;

    // 🚫 Filter non-music videos
    var badWords = ["live", "mms", "news", "viral", "cover", "guitar", "reaction", "shorts", "compilation", "story", "trailer"];
    var titleLower = videoTitle.toLowerCase();
    if (badWords.some(word => titleLower.includes(word))) {
      return; // Skip bad video
    }

    // 🚫 Remove duplicates (very similar titles)
    var isDuplicate = shownTitles.some(
      (title) => getSimilarity(title, videoTitle) > 0.8
    );
    if (isDuplicate) {
      return;
    }

    shownTitles.push(videoTitle);

    var videoContainer = $("<div>")
      .addClass("video-container")
      .click(function () {
        playVideo(videoId);
      })
      .append(
        $("<img>").attr("src", thumbnailUrl).attr("alt", videoTitle),
        $("<div>").text(videoTitle)
      );

    recommendationsDiv.append(videoContainer);
  });

  // Fallback if no good recommendations
  if (shownTitles.length === 0) {
    recommendationsDiv.append("<p>No clean similar songs found.</p>");
  }
}
