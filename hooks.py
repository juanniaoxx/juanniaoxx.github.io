"""MkDocs hooks: collect blog posts, add metadata, and generate an RSS feed.

The site keeps posts as plain Markdown files under ``docs/blog``.  This hook is
the small amount of glue that turns their front matter into the data used by
the home page, the blog index, the post template, and ``feed.xml``.
"""

from __future__ import annotations

import json
import math
import re
from datetime import date, datetime, time, timezone
from email.utils import format_datetime
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

import yaml

FRONT_MATTER_RE = re.compile(r"\A---\s*\n(.*?)\n---\s*\n", re.DOTALL)
CJK_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
WORD_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9'’\-]*")

TEMPLATES = {
    "index.md": "home.html",
    "blog/index.md": "blog.html",
    "projects.md": "projects.html",
    "about.md": "page.html",
    "search.md": "search.html",
}


def _parse_front_matter(text: str) -> tuple[dict[str, Any], str]:
    match = FRONT_MATTER_RE.match(text)
    if not match:
        return {}, text
    try:
        meta = yaml.safe_load(match.group(1)) or {}
    except yaml.YAMLError:
        meta = {}
    if not isinstance(meta, dict):
        meta = {}
    return meta, text[match.end():]


def _as_date(value: Any, fallback: date) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        value = value.strip()
        for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d"):
            try:
                return datetime.strptime(value, fmt).date()
            except ValueError:
                continue
    return fallback


def _format_date(value: date) -> str:
    return value.strftime("%b %d, %Y").replace(" 0", " ")


def _normalise_tags(value: Any) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        value = [part.strip() for part in value.split(",")]
    if not isinstance(value, (list, tuple)):
        return []
    tags: list[str] = []
    for item in value:
        tag = str(item).strip()
        if tag and tag not in tags:
            tags.append(tag)
    return tags


def _plain_text(markdown: str) -> str:
    text = re.sub(r"```.*?```", " ", markdown, flags=re.DOTALL)
    text = re.sub(r"`[^`]*`", " ", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"^[#>*+\-\s]+", " ", text, flags=re.MULTILINE)
    text = re.sub(r"[_*~|]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _first_heading(markdown: str) -> str | None:
    match = re.search(r"^#\s+(.+?)\s*$", markdown, flags=re.MULTILINE)
    return match.group(1).strip() if match else None


def _first_paragraph(markdown: str) -> str:
    for block in re.split(r"\n\s*\n", markdown):
        block = block.strip()
        if not block:
            continue
        if block.startswith(("<!--", "#", ">", "|", "```", "    ", "- ", "* ", "1. ")):
            continue
        text = _plain_text(block)
        if text:
            return text
    return ""


def _reading_time(markdown: str) -> int:
    """Rough reading time: 350 CJK characters or 220 English words per minute."""
    text = _plain_text(markdown)
    cjk = len(CJK_RE.findall(text))
    words = len(WORD_RE.findall(CJK_RE.sub(" ", text)))
    minutes = cjk / 350 + words / 220
    return max(1, math.ceil(minutes))


def _post_url(src_uri: str, use_directory_urls: bool) -> str:
    without_suffix = src_uri[: -len(".md")] if src_uri.endswith(".md") else src_uri
    if without_suffix.endswith("/index"):
        without_suffix = without_suffix[: -len("index")]
    if use_directory_urls:
        return without_suffix + "/"
    return without_suffix + ".html"


def _page_url(src_uri: str, use_directory_urls: bool) -> str:
    if src_uri == "index.md":
        return ""
    return _post_url(src_uri, use_directory_urls)


def _collect_search_pages(config) -> list[dict[str, Any]]:
    """A plain-text index for the small custom search page.

    Substring matching means Chinese queries work without a client-side
    tokenizer or a heavyweight search dependency.
    """
    docs_dir = Path(config.docs_dir)
    pages: list[dict[str, Any]] = []
    for path in sorted(docs_dir.rglob("*.md")):
        src_uri = path.relative_to(docs_dir).as_posix()
        if src_uri in {"search.md", "404.md"}:
            continue
        text = path.read_text(encoding="utf-8")
        meta, body = _parse_front_matter(text)
        if meta.get("draft"):
            continue

        title = str(meta.get("title") or _first_heading(body) or path.stem)
        description = str(meta.get("description") or _first_paragraph(body)).strip()
        plain = _plain_text(body)
        if len(plain) > 8000:
            plain = plain[:8000]

        page = {
            "title": title,
            "description": description,
            "text": plain,
            "url": _page_url(src_uri, config.use_directory_urls),
            "type": "post" if src_uri.startswith("blog/") and src_uri != "blog/index.md" else "page",
        }
        if page["type"] == "post":
            fallback = datetime.fromtimestamp(path.stat().st_mtime).date()
            published = _as_date(meta.get("date"), fallback)
            page["date"] = published.isoformat()
            page["date_display"] = _format_date(published)
        pages.append(page)
    return pages


def _collect_posts(config) -> list[dict[str, Any]]:
    docs_dir = Path(config.docs_dir)
    blog_dir = docs_dir / "blog"
    posts: list[dict[str, Any]] = []
    if not blog_dir.is_dir():
        return posts

    for path in sorted(blog_dir.glob("*.md")):
        if path.name == "index.md":
            continue
        text = path.read_text(encoding="utf-8")
        meta, body = _parse_front_matter(text)
        src_uri = path.relative_to(docs_dir).as_posix()
        fallback = datetime.fromtimestamp(path.stat().st_mtime).date()
        published = _as_date(meta.get("date"), fallback)
        title = str(meta.get("title") or _first_heading(body) or path.stem)
        description = str(meta.get("description") or _first_paragraph(body)).strip()
        if len(description) > 180:
            description = description[:177].rstrip() + "…"
        post = {
            "title": title,
            "description": description,
            "date": published,
            "date_display": _format_date(published),
            "date_iso": published.isoformat(),
            "year": published.year,
            "url": _post_url(src_uri, config.use_directory_urls),
            "src_uri": src_uri,
            "reading_time": _reading_time(body),
            "tags": _normalise_tags(meta.get("tags")),
            "draft": bool(meta.get("draft", False)),
        }
        posts.append(post)

    posts.sort(key=lambda post: (post["date"], post["title"]), reverse=True)
    return posts


def on_config(config):
    extra = config.extra if config.extra is not None else {}
    all_posts = _collect_posts(config)
    posts = [post for post in all_posts if not post["draft"]]

    extra["all_posts"] = all_posts
    extra["posts"] = posts
    extra["search_pages"] = _collect_search_pages(config)
    extra["build_year"] = datetime.now().year
    extra["post_count"] = len(posts)

    by_year: list[dict[str, Any]] = []
    for post in posts:
        if not by_year or by_year[-1]["year"] != post["year"]:
            by_year.append({"year": post["year"], "posts": []})
        by_year[-1]["posts"].append(post)
    extra["posts_by_year"] = by_year

    counts: dict[str, int] = {}
    for post in posts:
        for tag in post["tags"]:
            counts[tag] = counts.get(tag, 0) + 1
    extra["tag_counts"] = [
        {"name": name, "count": count}
        for name, count in sorted(counts.items(), key=lambda item: (-item[1], item[0].lower()))
    ]

    config.extra = extra
    return config


def on_page_markdown(markdown, page, config, files):
    src_uri = page.file.src_uri
    if src_uri in TEMPLATES:
        page.meta.setdefault("template", TEMPLATES[src_uri])

    if src_uri.startswith("blog/") and src_uri != "blog/index.md":
        page.meta["template"] = "post.html"
        post = next(
            (item for item in config.extra.get("all_posts", []) if item["src_uri"] == src_uri),
            None,
        )
        if post is not None:
            page.meta["date_display"] = post["date_display"]
            page.meta["date_iso"] = post["date_iso"]
            page.meta["year"] = post["year"]
            page.meta["reading_time"] = post["reading_time"]
            page.meta["tags"] = post["tags"]
            if not page.meta.get("description"):
                page.meta["description"] = post["description"]
    return markdown


def on_page_context(context, page, config, nav):
    src_uri = page.file.src_uri
    if not src_uri.startswith("blog/") or src_uri == "blog/index.md":
        return context

    posts = config.extra.get("posts", [])
    for index, post in enumerate(posts):
        if post["src_uri"] != src_uri:
            continue
        context["newer_post"] = posts[index - 1] if index > 0 else None
        context["older_post"] = posts[index + 1] if index + 1 < len(posts) else None
        break
    return context


def on_post_build(config):
    """Write the search index and a small RSS 2.0 feed."""
    # Plain-text index for the custom search page (works for Chinese and English).
    index = {"pages": config.extra.get("search_pages", [])}
    (Path(config.site_dir) / "search-index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    posts = config.extra.get("posts", [])
    site_url = (config.site_url or "").rstrip("/") + "/"
    if not config.site_url:
        return

    def absolute(path: str) -> str:
        return site_url + path.lstrip("/")

    items = []
    for post in posts[:20]:
        published = datetime.combine(post["date"], time.min, tzinfo=timezone.utc)
        items.append(
            "\n".join(
                [
                    "    <item>",
                    f"      <title>{escape(post['title'])}</title>",
                    f"      <link>{escape(absolute(post['url']))}</link>",
                    f"      <guid isPermaLink=\"true\">{escape(absolute(post['url']))}</guid>",
                    f"      <pubDate>{format_datetime(published)}</pubDate>",
                    f"      <description>{escape(post['description'])}</description>",
                    *[
                        f"      <category>{escape(tag)}</category>"
                        for tag in post["tags"]
                    ],
                    "    </item>",
                ]
            )
        )

    feed = "\n".join(
        [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
            "  <channel>",
            f"    <title>{escape(config.site_name)}</title>",
            f"    <link>{escape(site_url)}</link>",
            f"    <description>{escape(config.site_description or '')}</description>",
            f"    <language>zh-CN</language>",
            f"    <lastBuildDate>{format_datetime(datetime.now(timezone.utc))}</lastBuildDate>",
            f'    <atom:link href="{escape(absolute("feed.xml"))}" rel="self" type="application/rss+xml"/>',
            *items,
            "  </channel>",
            "</rss>",
        ]
    )
    (Path(config.site_dir) / "feed.xml").write_text(feed + "\n", encoding="utf-8")
