# WearyBird · GitHub Pages

一个受 [Arthals' ink](https://arthals.ink/) 启发的个人主页：极简、留白、以内容为主。使用 **MkDocs + Material for MkDocs** 构建，推送到 GitHub 后由 **GitHub Actions** 自动部署到 **GitHub Pages**。

去掉了参考站点的友链（Links）页面，文字导航只保留 **Blog / Projects / About**，右上角是搜索入口。个人介绍留了位置，直接在两个 Markdown 文件里写即可。

## 快速开始

需要 Python 3.10+。

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
mkdocs serve
```

打开 <http://127.0.0.1:8000> 预览。修改 `docs/` 或 `mkdocs.yml` 后浏览器会自动刷新。

构建静态文件：

```bash
mkdocs build
```

产物在 `site/`，已被 `.gitignore` 忽略。

## 先改这些地方

> 仓库里的 **WearyBird、GitHub 链接、邮箱、学校和项目** 都是示例或占位内容，发布前请逐一替换。

| 想改什么 | 改哪里 |
| --- | --- |
| 站点名称、地址、描述 | `mkdocs.yml` 顶部 `site_name` / `site_url` / `site_description` |
| 首页的名字、头像、所在地、GitHub、邮箱 | `mkdocs.yml` 的 `extra.profile` |
| 首页自我介绍 | `docs/index.md` |
| About 页长介绍 | `docs/about.md` |
| 首页教育经历 | `mkdocs.yml` 的 `extra.education` |
| 首页技能 | `mkdocs.yml` 的 `extra.skills` |
| 项目卡片 | `mkdocs.yml` 的 `extra.projects` |
| 头像 | 替换 `docs/assets/avatar.svg`（也支持 `.jpg` / `.png`，记得同步改 `extra.profile.avatar`） |
| 页脚版权年份 | 自动使用构建时的年份 |

首页的 About 区块会直接渲染 `docs/index.md` 的正文，所以写 Markdown 就可以，不需要改模板。

## 写文章

在 `docs/blog/` 新建一个 `.md` 文件，例如 `my-first-post.md`：

```yaml
---
title: 文章标题
date: 2026-12-07
description: 一句话摘要，会显示在列表、搜索结果和 RSS 里。
tags:
  - 随笔
---

正文从二级标题开始写。
```

规则：

- 文件名会成为 URL，例如 `docs/blog/my-first-post.md` → `/blog/my-first-post/`，建议用简短的英文或拼音。
- **不要在正文里再写一级标题**，页面顶部会自动显示 front matter 里的 `title`。
- 文章会自动出现在博客列表和首页最新文章里，按 `date` 倒序排列。
- 写给未来的草稿：加一行 `draft: true`，它不会出现在列表和 RSS 中。
- 评论、阅读量、友链都没有接入，保持纯静态。

示例文章（`hello-world.md`、`markdown-guide.md`、`deploy-to-github-pages.md`）可以保留作为模板，也可以在开始写自己的内容后删除。

## 部署到 GitHub Pages

### 1. 新建仓库

- 想要 `https://<username>.github.io`：仓库名必须是 `<username>.github.io`。
- 想要项目站点 `https://<username>.github.io/<repo>/`：仓库名随意，但要把 `mkdocs.yml` 的 `site_url` 改成 `https://<username>.github.io/<repo>/`。

把本目录的文件推送到 `main` 分支：

```bash
git init
git add .
git commit -m "init personal site"
git branch -M main
git remote add origin git@github.com:<username>/<repo>.git
git push -u origin main
```

### 2. 打开 Pages

在仓库的 **Settings → Pages → Build and deployment** 中，把 **Source** 设为 **GitHub Actions**。

`.github/workflows/deploy.yml` 会在每次推送到 `main` 时：

1. 安装 `requirements.txt` 中的依赖；
2. 运行 `mkdocs build --strict`；
3. 上传 `site/`；
4. 发布到 Pages。

首次部署完成后，Actions 的运行记录里会显示站点地址。

### 3. 绑定自己的域名（可选）

1. 在 `docs/CNAME` 写入域名，例如 `blog.example.com`；
2. 在域名服务商处添加一条指向 `<username>.github.io` 的 CNAME 记录；
3. 在仓库 **Settings → Pages** 中填写 Custom domain 并开启 HTTPS。

同时把 `site_url` 改成 `https://blog.example.com/`。

## 目录结构

```text
.
├── docs/
│   ├── assets/              # 头像、favicon、图片
│   ├── blog/                # 文章（index.md 是列表页）
│   ├── javascripts/extra.js # 菜单、标签筛选、目录高亮、复制链接、搜索
│   ├── stylesheets/extra.css
│   ├── index.md             # 首页 About 文案
│   ├── about.md
│   ├── projects.md
│   └── search.md            # 搜索页
├── overrides/               # 自定义模板
│   ├── main.html            # 头部、页脚、侧栏的替换
│   ├── home.html
│   ├── blog.html
│   ├── post.html
│   ├── page.html
│   ├── projects.html
│   ├── search.html
│   ├── 404.html
│   └── partials/
├── hooks.py                 # 收集文章、计算阅读时间、生成搜索索引与 feed.xml
├── mkdocs.yml
└── requirements.txt
```

## 设计说明

- **配色**：浅色是略微偏冷的白 `#fcfdfe`，深色是近黑 `#0b0b10`；主色是一点低饱和的蓝绿，用在链接、悬停和顶部渐变上。
- **布局**：首页 70rem 容器，正文区块约 5/6 宽；桌面端 About / Posts / Education / Skills 使用「左侧标签 + 右侧内容」的两栏结构。
- **字体**：`font: false`，不请求 Google Fonts。使用系统无衬线字体（macOS 上为 SF Pro / PingFang SC，Windows 上为 Segoe UI / 微软雅黑），中文和英文都不需要额外加载。
- **阅读体验**：文章页右侧是随滚动高亮的目录，正文限制在舒适的行宽内；移动端目录折叠到标题下方。
- **搜索**：独立的 `/search/` 页面，构建时由 `hooks.py` 生成纯文本索引，做子串匹配。中文不需要浏览器端分词器，英文按空格拆词。
- **没有 Links**：参考站的友链页没有实现，导航和页脚也不留入口。

## 常见问题

**构建失败，提示某篇文章的链接找不到？**

站内链接请写相对于当前 Markdown 文件的路径，并保留 `.md` 后缀，MkDocs 会在构建时把它转换成最终的目录地址。例如在 `docs/blog/hello-world.md` 里链接同目录下的另一篇文章：

```markdown
[另一篇](another-post.md)
```

链接 About 页则写 `[关于](../about.md)`。

**首页没有出现新文章？**

确认 front matter 里的 `date` 格式是 `YYYY-MM-DD`，文件放在 `docs/blog/` 下，并且没有 `draft: true`。

**改了 `site_url` 之后样式或链接坏了？**

MkDocs 的 `| url` 过滤器会自动加前缀，模板里已经处理好了。如果手动在 Markdown 里写了以 `/` 开头的绝对路径，需要改成相对路径。

**想恢复默认的 Material 外观？**

移除 `theme.custom_dir`、`extra_css`、`extra_javascript` 和 `hooks`，并删除对应的覆盖文件即可。但那样会失去现在的首页和文章列表。
