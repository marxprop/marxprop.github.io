// Repository cards: colours the language dot and refreshes the numbers from
// GitHub's public API. If the request fails (offline, rate limit), the values
// written into the page at build time from _data/github_stats.yml stay as they are.
(function () {
  const LANGUAGE_COLORS = {
    Python: "#3572A5",
    "Jupyter Notebook": "#DA5B0B",
    JavaScript: "#f1e05a",
    TypeScript: "#3178c6",
    "C++": "#f34b7d",
    C: "#555555",
    "C#": "#178600",
    Go: "#00ADD8",
    Rust: "#dea584",
    Shell: "#89e051",
    HTML: "#e34c26",
    Dart: "#00B4AB",
  };

  function compact(n) {
    return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n);
  }

  function setIconText(element, iconClass, text) {
    const icon = document.createElement("i");
    icon.className = iconClass;
    element.replaceChildren(icon, document.createTextNode(" " + text));
  }

  function setLanguage(element, language) {
    if (!language) return;
    const dot = document.createElement("span");
    dot.className = "repo-card-lang-dot";
    dot.style.backgroundColor = LANGUAGE_COLORS[language] || "#858585";
    element.replaceChildren(dot, document.createTextNode(language));
  }

  async function getJson(url) {
    const response = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error("GitHub API returned " + response.status);
    return response.json();
  }

  document.querySelectorAll(".repo-card-lang-dot[data-language]").forEach((dot) => {
    dot.style.backgroundColor = LANGUAGE_COLORS[dot.dataset.language] || "#858585";
  });

  document.querySelectorAll(".repo-card[data-repo]").forEach(async (card) => {
    try {
      const repo = await getJson("https://api.github.com/repos/" + card.dataset.repo);
      if (repo.description) card.querySelector(".repo-card-description").textContent = repo.description;
      setLanguage(card.querySelector(".repo-card-language"), repo.language);
      setIconText(card.querySelector(".repo-card-stars"), "fa-regular fa-star", compact(repo.stargazers_count));
      setIconText(card.querySelector(".repo-card-forks"), "fa-solid fa-code-branch", compact(repo.forks_count));
    } catch (error) {
      // Keep the values rendered at build time.
    }
  });

  document.querySelectorAll(".repo-card[data-github-user]").forEach(async (card) => {
    try {
      const user = await getJson("https://api.github.com/users/" + card.dataset.githubUser);
      if (user.bio) card.querySelector(".repo-card-description").textContent = user.bio;
      setIconText(card.querySelector(".repo-card-repos"), "fa-solid fa-book", compact(user.public_repos) + " repos");
      setIconText(card.querySelector(".repo-card-followers"), "fa-solid fa-users", compact(user.followers) + " followers");
    } catch (error) {
      // Keep the values rendered at build time.
    }
  });
})();
