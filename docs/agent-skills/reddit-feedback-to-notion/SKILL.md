---
name: reddit-feedback-to-notion
description: Capture all visible comments and nested replies from Zey's Reddit posts and publish them cleanly into the Tempo Notion page named "Reddit Comments/Feedback". Use when the user asks to collect Reddit feedback, sync Reddit comments to Notion, archive Reddit replies, or update the Reddit Comments/Feedback page for Tempo.
---

# Reddit Feedback To Notion

## Goal

Collect every readable Reddit comment and nested reply on Zey's posts, grouped by community, and update Notion once with a clean archive. Preserve comment text word for word. Do not paraphrase, invent hidden comments, or drop Zey's replies.

## Defaults

- Reddit account: `u/Technical-Flower-763`
- Notion page title: `Reddit Comments/Feedback`
- Known Notion page ID: `3717ac73-0229-8042-a6c7-fc7fbd51d34f`
- Preferred grouping: community -> post -> full comment thread
- Preferred visual layout: community -> post -> numbered thread blocks with dividers
- Date label: use the user's local current date when available

## Efficient Workflow

1. Verify Reddit access only if needed.
   - If using Composio, search for Reddit tools first and confirm an active `reddit` connection.
   - Use a lightweight authenticated read such as `REDDIT_GET_ME_PREFS` only when connection state is unclear.

2. Discover posts once.
   - Prefer `REDDIT_SEARCH_ACROSS_SUBREDDITS` with `search_query: "author:Technical-Flower-763"`, `sort: "new"`, `limit: 100`, `restrict_sr: false`.
   - Paginate with `after` only if the response says there are more results.
   - Dedupe by post `id`.
   - Keep `subreddit_prefixed`, `title`, `permalink`, `url`, `num_comments`, and `created_utc`.

3. Fetch full comment trees.
   - Do not rely only on Composio `REDDIT_RETRIEVE_POST_COMMENTS` when exact replies matter; that tool can hide nested replies.
   - Fetch each post's Reddit JSON using the permalink:
     `https://www.reddit.com{permalink}.json?limit=500&raw_json=1`
   - If the permalink already starts with `https://`, append `.json?limit=500&raw_json=1` after the post path.
   - Use a normal browser/web fetch or a shell HTTP client with a clear `User-Agent`.

4. Traverse recursively.
   - Comments are `kind: "t1"` under the second listing's `data.children`.
   - Recursively walk `data.replies.data.children` when `replies` is an object.
   - Preserve tree order and depth.
   - Include every readable comment body, including comments by `Technical-Flower-763`.
   - Ignore `kind: "more"` as unreadable, but note its `count` if present.
   - If `num_comments` is greater than the number of readable `t1` comments, add a short note: `Reddit reports N comments; M readable comments/replies were exposed.`

5. Find the Notion page.
   - Search Notion for the literal query `Reddit Comments/Feedback` with a small page size.
   - Prefer the exact page title or the known page ID above.
   - Fetch the page before updating so you know whether content already exists.

6. Update Notion in one write.
   - Use `replace_content` when the user asks for a clean archive or when the page is a dedicated feedback page.
   - Use `insert_content` at the top only if the user asks to preserve historical snapshots.
   - Keep the page scannable: headings, post links, counts/notes, numbered thread blocks, and dividers between threads.
   - Do not create extra pages or databases unless the user asks.

## Notion Format

Use this structure:

```md
# Reddit Comments / Feedback
Captured: YYYY-MM-DD

Organized by community. Comments and replies are copied word for word from the visible Reddit JSON.

# r/community
Post: [Post title](https://www.reddit.com/...)

Visible comments/replies: M

## Thread 1

### Comment 1 - author
> exact comment body

### Reply 1 - Technical-Flower-763
> exact reply body

---

## Thread 2

### Comment 2 - author
> exact comment body
```

For nested replies, keep them directly after their parent in the same thread. Use `### Reply N - author` headings for replies, including Zey's replies. Put `---` between threads and between communities so comments are visually separated in Notion.

## Accuracy Rules

- Keep exact spelling, punctuation, line breaks, and links from Reddit bodies where possible.
- Do not include post body text unless the user asks; this skill is for comments and replies.
- Do not treat Reddit's `num_comments` as proof of readable content. Always report readable comments separately.
- Do not make broad Notion searches or repeated updates. One targeted search, one fetch, one update is the normal path.
