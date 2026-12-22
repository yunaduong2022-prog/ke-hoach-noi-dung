# MIN Workspace V2.3 — Social Intelligence

Content > Social Intelligence: six accounts, dated initial follower snapshots, manual post records, read-only sync, AI Studio review. Existing checklist remains separate. Missing metrics are not zero. Sync is on demand; no background scheduler, OAuth login or automatic token refresh. The first page only is fetched; a paginated response is incomplete. Counts are recorded posts, not proof of absence. AI reviews require existing AI backend or manual prompt workflow.

## Deploy the separate Social Worker
Use `MIN_Workspace_V23_Deploy_Social.ps1` (Node 22+, Cloudflare account), or from `social-worker`: `npx wrangler@4 login`, `npx wrangler@4 deploy`, `npx wrangler@4 secret put WORKSPACE_TOKEN` (64 hex random characters). Configure credentials using Cloudflare dashboard Workers > min-workspace-social-v23 > Settings > Variables and Secrets, or `npx wrangler@4 secret put NAME`. Never commit keys, tokens, or screenshots of secrets. Enter Worker root URL and Workspace token in Content. Credentials are kept only in the page session.

| Channel | Server secret(s) | Requirements |
|---|---|---|
| YouTube | YOUTUBE_API_KEY | Google Cloud project, YouTube Data API v3 enabled, restrict key to that API. Public channel/video data only. |
| TikTok | TIKTOK_ACCESS_TOKEN, optional TIKTOK_OPEN_ID | Approved Display API app, owner grants user.info.basic, video.list, optional user.info.stats; manually renew token. Verify correct owner. |
| Facebook Page | META_PAGE_ID, META_PAGE_TOKEN | Page access token with pages_read_engagement and required Page role; optional META_GRAPH_VERSION (server variable). |
| Instagram | IG_USER_ID, IG_ACCESS_TOKEN | Professional account and Instagram Login API access, instagram_business_basic, approved permissions as applicable. |
| Threads | THREADS_ACCESS_TOKEN | Threads API app and threads_basic access, token for nhiduong.vpbanks. No follower/engagement metrics in this adapter. |
| Facebook personal | none | Manual only, no unsupported scraping. |

All provider credentials require user consent/setup in their respective developer portals. No credentials are in the source. Live API calls have not been tested. Private videos, watch time, retention, audience insights, comments text and automatic posting are not included. For API approval and setup consult official docs. Keep the old V2.2 AI worker intact; Social is separate and does not require OpenAI billing.

Docs: https://developers.google.com/youtube/v3 ; https://developers.tiktok.com/doc/display-api-get-started ; https://developers.facebook.com/docs/graph-api/ ; https://developers.facebook.com/docs/instagram-platform/ ; https://developers.facebook.com/docs/threads/
