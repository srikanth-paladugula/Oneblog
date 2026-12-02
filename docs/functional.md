---
title: OneBlog Functional Documentation
description: Complete functional guide covering every module, workflow, and user capability in OneBlog
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: overview
keywords:
  - oneblog
  - functional documentation
  - rss reader
  - research papers
  - ai summarization
  - bookmarks
---

[![OneBlog](../ui/public/logo.svg)](https://oneblog.srikanthp.com/)

## Overview

OneBlog is a multi-user aggregation and reading platform for engineering blogs, personal sites, and academic research paper feeds. It combines automated content discovery, a distraction-free split-pane reader, embedded PDF viewing for papers, Bring-Your-Own-Key (BYOK) AI summarization, bookmark collections, peer-to-peer blog sharing, and bulk CSV import and export.

## Module Summary

| Module                   | Primary Route                          | Core Capabilities                                                                    |
|--------------------------|----------------------------------------|--------------------------------------------------------------------------------------|
| Authentication & Account | `/login`, `/signup`, `/oauth/callback` | Local signup with email verification, Google and Microsoft OAuth, session rotation   |
| Blogs                    | `/blogs`, `/blogs/:id`                 | Date-grouped feed, list/grid toggle, filters, URL validation, bulk actions, refresh  |
| In-App Reader & Progress | Embedded pane                          | Sanitized HTML rendering, code copy windows, scroll progress, read/unread state      |
| Research Papers          | `/papers`                              | Academic RSS tracking (such as arXiv), inline PDF viewer, mobile abstract fallback   |
| AI Summarization (BYOK)  | Reader & `/settings`                   | Encrypted user API keys, live key testing, custom prompts, cached Markdown summaries |
| Bookmarks                | `/bookmarks`                           | Custom collections, multi-collection membership, three-pane reading workspace        |
| Blog Sharing             | `/blogs?tab=manage`                    | Masked-email user lookup, share messages, Shared Blogs inbox, bulk accept/dismiss    |
| Bulk Import & Export     | `/blogs?tab=manage`                    | CSV drag-and-drop import with real-time SSE progress, selective CSV export           |
| Settings & Admin         | `/settings`                            | Light/dark theme, AI configuration, admin scraping defaults, LLM catalog, deletion   |

## Navigation and Layout

Every authenticated view renders inside a responsive shell featuring a collapsible left sidebar (`Layout` and `Header` components):

* Collapse the sidebar on desktop screens to maximize horizontal reading space while retaining icon tooltips.
* Switch between light and dark themes from the sidebar footer; the selected theme persists across sessions.
* Access the four primary sections from the sidebar: Blogs, Papers, Bookmarks, and Settings.
* View the active user profile card and sign out cleanly from the bottom of the navigation rail.

## 1. Authentication and Account Management

OneBlog supports both email/password accounts and OAuth 2.0 single sign-on while keeping session tokens out of browser JavaScript storage.

![OneBlog Sign-In Page on macOS](./images/oneblog-login-mac.png)

### Local Sign-Up and Email Verification

1. Submit email, password, first name, and optional last name on `/signup`.
2. Passwords are hashed with Argon2 before storage.
3. OneBlog generates a 6-digit verification code valid for 15 minutes and emails it via Resend (or logs it to the server console during local development when no Resend key is set).
4. Enter the code on the verification screen to activate the account; expired codes can be re-issued via the resend flow.

### Sign-In, Lockout Protection, and Session Cookies

* Successful sign-in sets `HttpOnly` JWT `access_token` and `refresh_token` cookies scoped appropriately for the API.
* Refresh tokens are persisted and rotated to maintain active sessions without exposing credentials to client scripts.
* Five consecutive failed password attempts trigger a 15-minute temporary account lockout.

### Google and Microsoft Entra ID OAuth

* Enabled OAuth providers are advertised dynamically through `GET /api/auth/config`, so login buttons appear only for configured providers.
* Users can authenticate via Google (`/api/auth/google`) or Microsoft Entra ID (`/api/auth/microsoft`).
* When an OAuth email matches an existing local account, OneBlog requires a verified link code (`/api/auth/oauth/verify-link`) before linking the provider to prevent unauthorized account takeover.

### Account Deletion

* Users can permanently delete their account from the Danger Zone card on `/settings`.
* Deletion requires typing `DELETE` in the confirmation dialog (plus entering the current password for local accounts).

## 2. Blogs Module

The Blogs section (`/blogs`) is divided into two tabs: **Feed** for daily reading and **Manage** for curating sources and reviewing shared blogs.

### Blog Feed Tab

![OneBlog Blogs Feed on macOS](./images/oneblog-feed-mac.png)

* Posts from all blogs tracked by the current user are grouped chronologically by publication date into collapsible sections showing per-day post counts.
* Switch between compact **List view** and card-based **Grid view** at any time.
* Filter posts by a specific tracked blog using the blog dropdown (with favicons) or narrow by topic using the autocomplete tag filter.
* Navigate across visible posts with the `ArrowDown` and `ArrowUp` keys, and press `Escape` to restore a maximized reader or close the reading panel.
* Pagination adapts automatically to screen size (24 posts per page on desktop, 10 on mobile).

### Blog Management Tab

![OneBlog Manage Blogs View on macOS](./images/oneblog-manage-mac.png)

* Add new blogs through the validation-backed Add Blog form. Before saving, `POST /api/blogs/validate` runs parallel checks for an RSS/Atom feed, an `llms.txt` structured feed, and `robots.txt` access rules for `OneBlog/1.0`.
* When a site is already tracked by another OneBlog user, the platform links the existing blog to your library immediately without duplicating scraped posts.
* Customize how any blog appears in your personal feed using per-user custom titles (`PATCH /api/blogs/:id`).
* Trigger an immediate on-demand scrape on any blog card or on the dedicated Blog Detail page (`/blogs/:id`).
* Remove individual blogs after inspecting deletion impact (`/api/blogs/:id/delete-info`), or switch into **Select** mode to bulk-delete or bulk-share up to 100 blogs at once.

### Blog Detail Page

Clicking a blog opens `/blogs/:id`, which displays the blog header, favicon, description, a manual **Refresh** button, paginated posts scoped solely to that source, and the same resizable split-pane reader.

## 3. In-App Article Reader and Read Progress

Selecting any post opens the `PostReader` side panel beside the feed (or as a slide-over drawer on mobile and tablet viewports).

![OneBlog Split-Pane Article Reader on macOS](./images/oneblog-reader-mac.png)

### Reading Experience

* Drag the vertical resize handle on desktop screens to customize the width ratio between the feed list and the reader; your preferred width persists in local storage.
* Click **Maximize** to expand the reader into a focused full-screen view centered at an optimal reading measure.
* Incoming HTML is sanitized with DOMPurify, relative image and anchor URLs are resolved against the original post origin, and third-party inline styles are stripped so light and dark typography stay consistent.
* Code blocks (`<pre>`) are wrapped in styled code windows equipped with one-click copy buttons.
* Every article provides a direct **Open original** toolbar button linking back to the publisher's site.

### Automatic and Manual Read Progress

* As you scroll through an article, OneBlog calculates your scroll depth (0 to 100%) and persists progress whenever depth advances by at least 5% or reaches 100% (debounced every 3 seconds).
* A top progress bar in the reader reflects current progress in blue/indigo and turns green once completed.
* Toggle any article manually between read and unread from the reader toolbar; marking a post unread temporarily pauses scroll tracking until you switch posts so your explicit action is preserved.

## 4. Research Papers Module

The Papers section (`/papers`) separates academic literature from general blog reading using a dedicated `paper` source type.

![OneBlog Research Papers Feed and Embedded PDF Reader on macOS](./images/oneblog-papers-mac.png)

### Paper Feeds and Management

* Track academic RSS feeds such as arXiv category streams (for example, `https://rss.arxiv.org/rss/cs.ai`) from the **Manage** tab.
* Browse incoming papers in the **Feed** tab with the same date-grouped collapsible sections, feed selector, tag filtering, and list/grid views used for blogs.

### Integrated PDF Paper Reader

* Selecting a paper opens `PaperReader` rather than the HTML blog reader.
* For arXiv papers, abstract links (`/abs/<id>`) are automatically translated into direct PDF URLs (`/pdf/<id>#view=FitH`).
* Desktop browsers display the full PDF inline inside the resizable or maximizable reader pane alongside paper title, authors, publication date, tags, and an **Open PDF in new tab** button.
* On iOS and Android browsers, where inline PDF iframes do not scroll reliably, `PaperReader` automatically renders a prominent **Open Full PDF** action button together with the sanitized abstract.

## 5. AI Summarization (BYOK)

OneBlog provides on-demand article summarization using a Bring-Your-Own-Key (BYOK) model so each user controls their preferred AI provider, model, prompt, and usage costs.

![OneBlog BYOK AI Summarization Settings on macOS](./images/oneblog-ai-settings-mac.png)

### Supported Providers

| Provider         | Built-In Models                                         | Endpoint Mode          |
|------------------|---------------------------------------------------------|------------------------|
| OpenAI           | `gpt-4o`, `gpt-4o-mini`, `gpt-4.1-nano`                 | Managed provider API   |
| Google           | `gemini-2.0-flash`, `gemini-2.5-flash`                  | Managed provider API   |
| Anthropic        | `claude-sonnet-4-20250514`, `claude-3-5-haiku-20241022` | Managed provider API   |
| Groq             | `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`       | Managed provider API   |
| Azure AI Foundry | Any deployed model name                                 | User-supplied endpoint |

### Configuration and Usage

1. Open `/settings` and locate the **AI Summarization** card.
2. Select a provider and model (plus an endpoint URL when using Azure AI Foundry) and enter your API key.
3. Click **Test Key** to verify connectivity without writing to the database (`POST /api/settings/summarization/test`, rate-limited to 5 requests per minute).
4. Save the key. The API encrypts the key with AES-256-GCM before storing it in `UserSetting` and returns only a masked preview to the UI.
5. Optionally tailor the **Summarization Prompt** (10 to 5,000 characters) to control tone, bullet formatting, or technical focus.
6. Inside any `PostReader`, expand the collapsible **AI Summary** box and click **Generate Summary** (rate-limited to 10 requests per minute). Generated summaries render as Markdown and are cached on the post so subsequent readers see an **Available** badge immediately, with an option to **Regenerate**.

## 6. Bookmarks and Collections

The Bookmarks workspace (`/bookmarks`) organizes saved reading lists in a three-pane layout.

![OneBlog Three-Pane Bookmarks Workspace on macOS](./images/oneblog-bookmarks-mac.png)

* Create, rename, and delete named bookmark collections from the left sidebar, where each collection displays its live post count.
* Save any post to one or more collections using the bookmark button in the reader toolbar or post items.
* Browse paginated posts in the middle column and read them side-by-side in the resizable right-hand `PostReader`.
* On compact viewports, the collections sidebar automatically switches to a dropdown selector above the post list.

## 7. Peer-to-Peer Blog Sharing

Users can recommend blogs directly to other registered OneBlog users without exporting files.

![OneBlog Shared Blogs Inbox on macOS](./images/oneblog-shared-mac.png)

### Sending Shares

* Share a single blog directly from its card or select multiple blogs in **Manage** → **Select** mode and click **Share**.
* Search for a recipient by name or email (minimum 2 characters). To protect user privacy, the search endpoint returns masked email addresses (such as `al***@example.com`).
* Include an optional personal message describing the recommendation.

### Receiving and Acting on Shares

* The **Shared Blogs** sub-tab inside Manage Blogs displays a live badge showing the count of pending invitations.
* Each shared card displays the blog title, favicon, description, post count, sender name, date, and message.
* Click **Add to My Blogs** to accept a share (linking the blog into your personal feed) or **Not Interested** to dismiss it.
* Use **Select** mode on the Shared Blogs tab to bulk-accept or bulk-dismiss multiple incoming shares in one action.

## 8. Bulk CSV Import and Export

Manage large reading lists quickly using standard CSV files from **Blogs** → **Manage**.

![OneBlog CSV Import Dialog on macOS](./images/oneblog-import-mac.png)

### CSV Import with Live Streaming Progress

1. Open the **Import** dialog and drag-and-drop or browse for a `.csv` file (maximum 1 MB and 100 rows) containing a `url` column and an optional `title` column.
2. Review the parsed preview table, where invalid URLs are highlighted and individual rows can be removed before starting.
3. Click **Import** to initiate `POST /api/blogs/import`, which deduplicates URLs and returns a short-lived `importId`.
4. The dialog subscribes to `GET /api/blogs/import/:importId/stream` over Server-Sent Events (SSE) and displays a live progress bar plus per-blog statuses (`checking`, `validating`, `scraping`, `added`, `linked`, `skipped`, `error`).
5. When finished, four summary cards report totals for Added (with scraped post counts), Linked (existing global feeds reused), Skipped, and Failed entries.

### Selective CSV Export

* Click **Export** in **Blogs** → **Manage** to open a checklist of your tracked blogs (all selected by default).
* Toggle individual blogs or use **Select All**, then download a dated CSV (`oneblog-sources-YYYY-MM-DD.csv`) preserving your custom titles.

## 9. Settings, Theme, and Administration

The Settings page (`/settings`) consolidates personal preferences, AI configuration, account lifecycle actions, and administrator controls.

![OneBlog Settings and Admin Configuration on macOS](./images/oneblog-settings-mac.png)

| Section                 | Audience   | Capabilities                                                             |
|-------------------------|------------|--------------------------------------------------------------------------|
| AI Summarization Key    | All users  | Configure, test, mask, and update provider, model, endpoint, and API key |
| Summarization Prompt    | All users  | Customize the LLM system instruction (10 to 5,000 characters)            |
| Scraping Configuration  | Admin only | Adjust global default post limit per feed and background scrape interval |
| Model Providers Catalog | Admin only | Add, edit, or remove LLM providers and model IDs shown to all users      |
| Danger Zone             | All users  | Permanently delete the user account and associated personal records      |

## Background Refresh and Scraping Compliance

While users browse, OneBlog runs an automated background scheduler at the configured `SCRAPE_INTERVAL_MINUTES` cadence (default 30 minutes, with a 10-second initial delay after API startup):

* Checks `robots.txt` for `OneBlog/1.0` and honors site-specified `Crawl-Delay` directives between requests.
* Fetches new posts via RSS/Atom feeds, `llms.txt` feeds, or Cheerio HTML scraping when permitted.
* Deduplicates posts by `(blogId, link)` so repeated refreshes never create duplicate entries.
* Backfills up to five empty-content posts per blog per cycle by fetching full article markup and repairing fallback timestamps.
