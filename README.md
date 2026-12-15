# FieldNotes CMS

A local headless blog editor for technical writing. Draft changes in one tab while a separate JSON consumer keeps reading the published revision. This independent, AI-assisted project models Sitecore concepts without requiring a vendor SDK, credentials or a running Sitecore instance.

## Run locally

Use Node.js 24. No package installation is needed.

```sh
node --test
node server.mjs
```

Open http://127.0.0.1:3100 and save the sample article. Publish it, change the heading and save again. Compare the two responses before publishing version 2.

```sh
curl http://127.0.0.1:3100/api/posts/publishing-basics
curl http://127.0.0.1:3100/api/draft/publishing-basics
```

To resume after a restart, enter the same slug and choose **Load draft**. Published article buttons only change the preview.

## Content architecture

| Concept | Implementation |
| --- | --- |
| Template | Each Hero, Paragraph, Quote or Code item has a named text field. |
| Datasource | A rendering references an item ID scoped to its revision. |
| Placeholder | The main array preserves the order of renderings. |
| Delivery | A published pointer selects an immutable SQLite revision. |
| Presentation | Browser components resolve items and assign textContent so code samples remain inert. |

## HTTP contract

All writes use application/json. Slugs use lowercase ASCII letters, digits and hyphens. Each document starts with exactly one Hero.

- POST /api/draft/:slug accepts the current version and ordered blocks. Use version 0 for creation.
- GET /api/draft/:slug returns the latest saved layout.
- POST /api/publish/:slug accepts the current version and promotes it.
- GET /api/posts lists published slugs and versions.
- GET /api/posts/:slug delivers a published layout.

Example draft body

```json
{"version":0,"blocks":[{"type":"Hero","text":"Editing safely"},{"type":"Paragraph","text":"Each save creates a revision."}]}
```

A stale writer receives HTTP 409. Copy any unsaved text before reloading. Invalid layouts return 422. The test suite uses isolated in-memory databases.

## Scope and next steps

Single-process, loopback-only development server. Content persists in ~/.fieldnotes.sqlite. Anyone with local access can edit. Keep it off public networks. The API uses a custom layout format. A real Sitecore integration would need a tested adapter. Planned improvements include revision comparison, rollback and authenticated author roles.
