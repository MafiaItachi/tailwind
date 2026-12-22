function cancelSuggestions() {
  document.getElementById("suggestionsBox").replaceChildren();
}

// Suggest known songs locally, even while offline.
function fetchSuggestions(query) {
  cancelSuggestions();
  const term = query.trim().toLowerCase();
  if (term.length < 2) return;
  displaySuggestions([...catalog.values()].filter(v =>
    v.snippet.title.toLowerCase().includes(term)).slice(0,5));
}

function displaySuggestions(suggestions) {
  var suggestionsBox = document.getElementById('suggestionsBox');
  suggestionsBox.innerHTML = '';

  suggestions.forEach(suggestion => {
    var suggestionDiv = document.createElement('div');
    suggestionDiv.className = 'suggestion';

    // Create an img element for the thumbnail
    var thumbnail = document.createElement('img');
    thumbnail.src = suggestion.snippet.thumbnails.default.url;
    thumbnail.alt = suggestion.snippet.title;
    thumbnail.className = 'suggestion-thumbnail';

    // Use truncateTitle to process the title
    var title = suggestion.snippet.title;
    var truncatedTitle = truncateTitle(title);

    // Create a span element for the title
    var titleSpan = document.createElement('span');
    titleSpan.innerText = truncatedTitle;

    // Append thumbnail and title to the suggestion div
    suggestionDiv.appendChild(thumbnail);
    suggestionDiv.appendChild(titleSpan);

    // Set the search input value to the truncated title on click
    suggestionDiv.onclick = function() {
      document.getElementById('searchInput').value = truncatedTitle;
      suggestionsBox.innerHTML = '';
      document.getElementById("myBtn").click();
    };

    suggestionsBox.appendChild(suggestionDiv);
  });
}
