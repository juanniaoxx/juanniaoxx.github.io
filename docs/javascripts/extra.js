/* Small, dependency-free enhancements for the custom theme. */
(function () {
  "use strict";

  /* Header: shadow after scrolling, and a compact mobile menu. */
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    var menuButton = header.querySelector(".menu-toggle");
    var nav = header.querySelector("#site-nav");
    if (menuButton && nav) {
      var setOpen = function (open) {
        header.classList.toggle("is-open", open);
        menuButton.setAttribute("aria-expanded", String(open));
        menuButton.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
      };

      menuButton.addEventListener("click", function (event) {
        event.stopPropagation();
        setOpen(!header.classList.contains("is-open"));
      });

      nav.addEventListener("click", function (event) {
        if (event.target.closest("a")) setOpen(false);
      });

      document.addEventListener("click", function (event) {
        if (header.classList.contains("is-open") && !header.contains(event.target)) {
          setOpen(false);
        }
      });

      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") setOpen(false);
      });

      window.addEventListener(
        "resize",
        function () {
          if (window.innerWidth > 860) setOpen(false);
        },
        { passive: true }
      );
    }

    var searchToggle = header.querySelector(".search-toggle");
    if (searchToggle) {
      searchToggle.addEventListener("click", function () {
        if (menuButton) {
          header.classList.remove("is-open");
          menuButton.setAttribute("aria-expanded", "false");
        }
      });
    }
  }

  /* Blog index: filter posts by tag without a page reload. */
  var postItems = Array.prototype.slice.call(document.querySelectorAll(".post-item"));
  var filterButtons = Array.prototype.slice.call(document.querySelectorAll(".tag--filter"));
  if (postItems.length && filterButtons.length) {
    var countLabel = document.getElementById("blog-count");
    var clearButton = document.getElementById("clear-tag");
    var total = postItems.length;
    var activeTag = new URLSearchParams(window.location.search).get("tag");

    var applyFilter = function (tag) {
      var visible = 0;
      postItems.forEach(function (item) {
        var tags = (item.getAttribute("data-tags") || "").split("|");
        var match = !tag || tags.indexOf(tag) !== -1;
        item.hidden = !match;
        if (match) visible += 1;
      });

      document.querySelectorAll("[data-year-group]").forEach(function (group) {
        var hasVisible = group.querySelector(".post-item:not([hidden])");
        group.hidden = !hasVisible;
      });

      filterButtons.forEach(function (button) {
        var isActive = button.getAttribute("data-tag") === tag;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
      });

      if (countLabel) {
        countLabel.textContent = tag
          ? visible + " of " + total + " posts · #" + tag
          : "Showing all " + total + " posts";
      }
      if (clearButton) clearButton.hidden = !tag;

      try {
        var url = new URL(window.location.href);
        if (tag) url.searchParams.set("tag", tag);
        else url.searchParams.delete("tag");
        window.history.replaceState(null, "", url);
      } catch (error) {
        /* history.replaceState can be unavailable in exotic contexts. */
      }
    };

    filterButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var tag = button.getAttribute("data-tag");
        activeTag = activeTag === tag ? null : tag;
        applyFilter(activeTag);
      });
    });

    if (clearButton) {
      clearButton.addEventListener("click", function () {
        activeTag = null;
        applyFilter(null);
      });
    }

    applyFilter(activeTag);
  }

  /* Table of contents: follow the section currently being read. */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc__link"));
  if (tocLinks.length) {
    var decodeHash = function (link) {
      try {
        return decodeURIComponent(link.hash.slice(1));
      } catch (error) {
        return link.hash.slice(1);
      }
    };

    var headings = tocLinks
      .map(function (link) {
        return document.getElementById(decodeHash(link));
      })
      .filter(Boolean);

    var updateToc = function () {
      if (!headings.length) return;
      var current = null;
      headings.forEach(function (heading) {
        if (heading.getBoundingClientRect().top <= 140) current = heading.id;
      });
      tocLinks.forEach(function (link) {
        link.classList.toggle("is-active", decodeHash(link) === current);
      });
    };

    var ticking = false;
    var requestTocUpdate = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        updateToc();
        ticking = false;
      });
    };

    updateToc();
    window.addEventListener("scroll", requestTocUpdate, { passive: true });
    window.addEventListener("resize", requestTocUpdate, { passive: true });
  }

  /* Copy the current article URL. */
  var copyLink = document.getElementById("copy-link");
  if (copyLink && navigator.clipboard) {
    var copyLabel = copyLink.querySelector("span");
    copyLink.addEventListener("click", function () {
      navigator.clipboard
        .writeText(window.location.href)
        .then(function () {
          copyLink.classList.add("is-copied");
          if (copyLabel) copyLabel.textContent = "Copied";
          window.setTimeout(function () {
            copyLink.classList.remove("is-copied");
            if (copyLabel) copyLabel.textContent = "Copy link";
          }, 2000);
        })
        .catch(function () {
          if (copyLabel) copyLabel.textContent = "Copy failed";
        });
    });
  }

  /* Custom search page: substring matching works for Chinese and English. */
  var searchInput = document.getElementById("site-search");
  var searchResults = document.getElementById("search-results");
  if (searchInput && searchResults) {
    var searchMeta = document.getElementById("search-meta");
    var searchHints = document.getElementById("search-hints");
    var indexUrl = searchResults.getAttribute("data-index");
    var base = searchResults.getAttribute("data-base") || "";
    var pages = null;
    var searchTimer = null;

    var escapeHtml = function (value) {
      return String(value).replace(/[&<>"']/g, function (character) {
        return {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[character];
      });
    };

    var highlight = function (text, needle) {
      if (!needle) return escapeHtml(text);
      var lower = text.toLowerCase();
      var target = needle.toLowerCase();
      var cursor = 0;
      var output = "";
      var index = lower.indexOf(target);
      if (index === -1) return escapeHtml(text);
      while (index !== -1) {
        output += escapeHtml(text.slice(cursor, index));
        output += "<mark>" + escapeHtml(text.slice(index, index + needle.length)) + "</mark>";
        cursor = index + needle.length;
        index = lower.indexOf(target, cursor);
      }
      return output + escapeHtml(text.slice(cursor));
    };

    var snippetFor = function (page, query, tokens) {
      var source = page.description && page.description.length > 20 ? page.description : page.text || "";
      var needle = query;
      var index = source.toLowerCase().indexOf(query.toLowerCase());
      if (index === -1 && tokens.length) {
        needle = tokens[0];
        index = source.toLowerCase().indexOf(needle.toLowerCase());
      }
      if (index === -1) {
        source = page.text || source;
        index = source.toLowerCase().indexOf(needle.toLowerCase());
      }
      if (index === -1) {
        return { text: source.slice(0, 150), needle: "" };
      }
      var start = Math.max(0, index - 48);
      var end = Math.min(source.length, start + 170);
      var snippet = source.slice(start, end);
      if (start > 0) snippet = "…" + snippet;
      if (end < source.length) snippet += "…";
      return { text: snippet, needle: needle };
    };

    var setMeta = function (text) {
      if (searchMeta) searchMeta.textContent = text;
    };

    var showEmpty = function (message) {
      searchResults.innerHTML = '<p class="search-empty">' + escapeHtml(message) + "</p>";
    };

    var setQueryInUrl = function (query) {
      try {
        var url = new URL(window.location.href);
        if (query) url.searchParams.set("q", query);
        else url.searchParams.delete("q");
        window.history.replaceState(null, "", url);
      } catch (error) {
        /* ignore */
      }
    };

    var loadIndex = function () {
      if (pages) return Promise.resolve(pages);
      return fetch(indexUrl)
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (data) {
          pages = data.pages || [];
          return pages;
        });
    };

    var runSearch = function () {
      var query = searchInput.value.trim();
      if (!query) {
        setMeta("输入关键词开始搜索");
        if (searchHints) searchHints.hidden = false;
        searchResults.innerHTML = "";
        setQueryInUrl("");
        return;
      }

      setMeta("搜索中…");
      loadIndex()
        .then(function (allPages) {
          var lowerQuery = query.toLowerCase();
          var tokens = lowerQuery.split(/\s+/).filter(Boolean);
          var matches = allPages
            .map(function (page) {
              var title = (page.title || "").toLowerCase();
              var description = (page.description || "").toLowerCase();
              var text = (page.text || "").toLowerCase();
              var haystack = title + " " + description + " " + text;
              var everyToken = tokens.every(function (token) {
                return haystack.indexOf(token) !== -1;
              });
              if (!everyToken) return null;

              var score = 0;
              tokens.forEach(function (token) {
                if (title.indexOf(token) !== -1) score += 40;
                if (description.indexOf(token) !== -1) score += 12;
                if (text.indexOf(token) !== -1) score += 4;
              });
              if (title.indexOf(lowerQuery) !== -1) score += 50;
              if (description.indexOf(lowerQuery) !== -1) score += 20;
              return { page: page, score: score || 1 };
            })
            .filter(Boolean)
            .sort(function (a, b) { return b.score - a.score; })
            .slice(0, 20);

          setQueryInUrl(query);
          if (!matches.length) {
            setMeta("没有找到与「" + query + "」相关的内容");
            showEmpty("没有找到结果。换一个关键词试试。");
            return;
          }

          setMeta("找到 " + matches.length + " 个结果");
          if (searchHints) searchHints.hidden = true;
          searchResults.innerHTML = matches
            .map(function (match) {
              var page = match.page;
              var snippet = snippetFor(page, query, tokens);
              var type = page.type === "post" ? "文章" : "页面";
              if (page.date_display) type += " · " + page.date_display;
              return (
                '<a class="search-result" href="' + escapeHtml(base + page.url) + '">' +
                  '<span class="search-result__type">' + escapeHtml(type) + "</span>" +
                  '<h2 class="search-result__title">' + highlight(page.title, query) + "</h2>" +
                  '<p class="search-result__snippet">' + highlight(snippet.text, snippet.needle) + "</p>" +
                "</a>"
              );
            })
            .join("");
        })
        .catch(function () {
          setMeta("搜索索引加载失败，请刷新页面后重试");
          showEmpty("搜索索引没有加载成功。");
        });
    };

    searchInput.addEventListener("input", function () {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(runSearch, 120);
    });

    searchInput.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        searchInput.value = "";
        runSearch();
      }
    });

    if (searchHints) {
      searchHints.addEventListener("click", function (event) {
        var button = event.target.closest("button[data-query]");
        if (!button) return;
        searchInput.value = button.getAttribute("data-query") || "";
        searchInput.focus();
        runSearch();
      });
    }

    document.addEventListener("keydown", function (event) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (event.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) {
        event.preventDefault();
        searchInput.focus();
      }
    });

    var initialQuery = new URLSearchParams(window.location.search).get("q");
    if (initialQuery) {
      searchInput.value = initialQuery;
      runSearch();
    }
  }

})();
