# JonesyCo Mail v0.5 — hosted edition

A public marketing homepage and private, Netlify-ready newsletter administration app for the JonesyCo portfolio. Reuses the existing JonesyCo Mail Supabase data and Resend account. No real secrets are included.

## Architecture
- Netlify static hosting for the public homepage (/), branded login (/login), dashboard (/app) and editor. The homepage links to the login and does not disclose workspace data.
- Netlify Function at /api/* for all protected workspace, subscriber and campaign operations.
- Supabase Auth for hosted email/password login. A secure, HTTP-only cookie stores the short-lived access token. Each API call verifies identity and the administrator's Supabase UUID. No public signup or self-service password reset is provided in this release.
- Existing private public.jonesyco_mail_workspace table for settings/drafts/history, with optimistic concurrency checks.
- Resend broadcast API and per-brand segment IDs. Delivery is disabled by default.

This is an internal portfolio release, not a production multi-tenant B2B service. All approved administrator IDs can access all JonesyCo brands. Do not grant any external business access until tenant-specific data isolation, membership roles, individual sender credentials or suitable provider account separation, consent and unsubscribe isolation, audit and abuse controls, MFA, account recovery, and a security review have been completed. Each brand must have its own segment and consent model.

## 1. Prepare Supabase
In the existing jonesyco-mail project:
1. Confirm schema.sql was already run. It creates the same private table and restricts access to service_role. Do not delete existing data.
2. Under Authentication > Users, create a new user with your JonesyCo email and a strong, unique password. Mark confirmed only if you own the email. Copy the user's UUID (not an API key).
3. Disable public signups in the Auth settings.
4. In Settings > API Keys, obtain the publishable key (sb_publishable_...) and secret key (sb_secret_...). The existing SUPABASE_SERVICE_ROLE_KEY variable accepts the newer secret key. Get the project URL from Connect.
5. Stop using the old local live editor while the hosted app is in use; simultaneous writes from the local v0.2 backend do not use the hosted concurrency checks.

## 2. Prepare hosting
Extract this ZIP to a NEW folder. Do not overwrite the local v0.2 folder or upload its .env. Use a new private GitHub repository. Upload only the extracted files, including hidden .gitignore and .env.example (no real .env). Import the repository in Netlify. Set build command to npm run build and publish directory to public. Functions are discovered through netlify.toml. No dependencies are required. A drag-and-drop of only public would not deploy the serverless API.

Alternatively use Netlify CLI from this new folder: netlify login; netlify init; set variables in the Netlify dashboard; netlify deploy --prod. Link only the new site, not an existing website. The .netlify folder is gitignored.

If Netlify reports production deploys are paused due to insufficient credits, wait for the next billing cycle or choose a paid plan only if desired. The app itself does not bypass plan limits. Do not purchase anything just to test this without reviewing the cost.

## 3. Configure environment
Netlify > Project configuration > Environment variables. Add these site-specific variables to the production context (Functions scope where available). Mark keys as sensitive. Avoid granting preview or branch deployments access to production secrets.
- SUPABASE_URL: full HTTPS project URL (no trailing path)
- SUPABASE_PUBLISHABLE_KEY: sb_publishable_... (Auth only)
- SUPABASE_SERVICE_ROLE_KEY: sb_secret_... (server only)
- RESEND_API_KEY: your existing full-access Resend key (server only)
- ADMIN_USER_IDS: the user UUID from Auth > Users. Comma-separated for additional trusted JonesyCo admins only.
- APP_ORIGIN: exact HTTPS production site origin, e.g. https://jonesyco-mail.netlify.app, no path or trailing slash. If adding a custom domain, set this to the new exact HTTPS origin; only one origin is allowed.
- SEND_ENABLED: false

Do not set ADMIN_USER, ADMIN_PASSWORD, PORT or LIVE for the hosted release. Do not upload local .env to GitHub or to the public folder.

Redeploy after configuration. Open the chosen HTTPS address, select Sign in, and sign in with your Supabase email and password. Supabase access tokens expire, so re-login may be needed within an hour. There is no hosted refresh-token storage in this release.

## 4. Check the deployment
- Verify sign-in and sign-out, workspace list, brand settings and saving/reopening a newsletter draft. An unauthorized user must be denied.
- Add a single-recipient, opted-in test segment in Resend. Use this segment and set sender address to your verified sending domain. Use a valid postal address and check unsubscribe link before sending.
- In Netlify set SEND_ENABLED=true, redeploy and submit only the test email. Check actual delivery and unsubscribe behavior in Resend. Only then switch the intended audience. No live send has been tested by the developer.
- For a custom domain, choose a distinct name such as mail.jonesycoent.com (separate from mail.ronnvoyage.com used for email sending) and follow Netlify's exact domain instructions. Update APP_ORIGIN and redeploy. Keep existing DNS/email records intact.
- If a campaign reaches Submitting or Needs review, examine Resend before retrying; no automatic retry sends duplicate broadcasts.

## Local checks
Run npm test and npm run build. Tests invoke the serverless handler with a mocked Supabase and Resend API to confirm access checking, secure cookie behavior, blocked cross-origin requests, saving drafts, default send block, and duplicate-send prevention. Netlify build/deploy, provider connectivity, and browser presentation require verification on the actual site.

## Future B2B
A separate client/tenant data model and provider-level suppression isolation are prerequisites before allowing external customers. Add per-tenant user membership, roles, billing, branded templates and custom domains, consent/subscription preference handling, event ingestion, monitoring, support and security validation. This version intentionally does not offer B2B registration or per-client access.

## Waitlist
The homepage form posts to /api/waitlist/join. Each person is one row in jonesyco_mail_workspace with an id of waitlist:<hash of the email>, so no database change is needed. Administrators see, download, and remove entries under Waitlist in the workspace. The form accepts at most 60 new people an hour to limit abuse. It does not send any email.

## Public website
The public homepage introduces JonesyCo Mail, includes an illustrative workflow preview and has a waitlist form and no signup. The workspace is restricted to approved JonesyCo users. See PHOTO-CREDITS.md for photo sources and instructions to host local copies.

## Visual email builder
Create campaign or Templates opens the 13-layout gallery. A template with a brand id, such as The Ronn Voyage Dispatch, appears only for that brand. Pick a design, enter your subject, then drag a block into a column or click the block palette. Select a block to edit its properties; use Sections to insert or edit named rows. Styles adjusts the whole email. Move/duplicate/delete controls support operation without dragging. Preview displays the generated email HTML. Existing legacy drafts are translated to blocks when opened and retain their original content. Save draft before sending. Save as template creates a reusable copy under the current brand. Templates use the existing JSONB workspace table and require no new schema.

The builder accepts public HTTPS images and links only; it does not accept arbitrary HTML, embed live video, or implement survey/e-commerce integrations. Video and social blocks are links. The business footer and unsubscribe placeholder are generated server-side and cannot be removed. Drafts require an explicit Save draft; the editor warns before leaving an unsaved design. Real email-client rendering, live Netlify auth, and Resend delivery have not been verified. Sending stays disabled by default.

Do not use an old release to edit campaigns stored in this version: old versions do not understand the new design field.

## Photo and logo uploads
Uploads need a Cloudflare R2 bucket bound to this Pages project as PHOTOS (Settings > Bindings > Add > R2 bucket). Redeploy after adding it. Without it, the rest of the workspace works and the Photos page says storage is not connected.
- Photos are shrunk in the browser to 1400 px wide, or 600 px for logos, which also removes location data. The server accepts JPG, PNG and GIF up to 5 MB and checks the file's contents.
- Each brand can store 500 MB and 1,000 photos, for up to 9 JonesyCo brands. Each outside company can store 100 MB in total, for up to 50 companies. That keeps the total under R2's 10 GB free allowance.
- Photos are public at /photos/<brand>/<id>, because email readers load them without signing in. Deleting one removes it from emails already sent.
- The Netlify function does not support uploads.

## Subscribers
The Audience page adds, edits, imports, unsubscribes, resubscribes and removes people through the Resend contacts API, so RESEND_API_KEY needs full access. Remove affects one brand's segment. Unsubscribe is global in Resend and stops every brand. Adding or importing never turns emails back on for someone who unsubscribed.

## Companies
Each outside company has its own row (workspace:<uuid>) in the same private table. A signed-in person's member row (member:<user id>) decides which workspace they use; a request can never choose one. JonesyCo administrators (ADMIN_USER_IDS) use the main row and are the only people who see Companies and Waitlist. They cannot open a company's newsletters.
- Owners do everything in their company. Editors write and design, but cannot send, manage subscribers or people, or change Brand settings.
- Invitation and password links work once. Only a hash of each link is stored. Invitations last 7 days and password links 24 hours.
- Companies cannot send, test or manage subscribers yet. The server refuses those requests until each company has its own sender. Do not remove that check: it keeps companies away from JonesyCo's email account.
- No schema change is needed. Creating logins uses the Supabase Auth admin API with SUPABASE_SERVICE_ROLE_KEY.

## Company sending domains
Each company owner can set up one domain under Sending domain. It is kept as `sender` in the company's own row, and the domain ID never leaves the server.
- CUSTOMER_RESEND_API_KEY is the key for the second Resend account, used only for outside companies. It needs full access. Without it, or if it matches RESEND_API_KEY, domain setup stays closed. It never falls back to RESEND_API_KEY.
- Companies must never see the provider's name, except in `resend._domainkey`, the name of one record they must add. `senderView` holds back any other record that contains it.
- Each brand's sender name and address are kept as `from` on the brand. The server builds the address from the company's own domain, so a request can only choose the part before the @. Removing the domain clears them.
- Each brand's subscriber list is made automatically once the domain is verified, and kept as `list` on the brand. It is separate from `segment`, which always means a list in JonesyCo's own account. Use `list` only with CUSTOMER_RESEND_API_KEY. The ID never leaves the server, and removing a domain keeps the list.
- Steps for each domain provider are in public/dns-guides.js. Keep the warnings about existing email.
- A verified domain does not open sending, tests or subscribers. The server still refuses those for companies.

## Unsubscribing from a company's newsletters
Outside companies do not use the provider's unsubscribe page, because it covers the whole customer account. Each reader gets their own link to /unsubscribe/<token>, a page with no sign-in and no scripts.
- Opening a link changes nothing. Pressing a button does, and so does the one-click request from an email app.
- The brand and address in a link are encrypted with that company's own secret, kept as `leave` in its row. Never send it to the browser, and never change or delete it, or links in newsletters already sent stop working.
- Each unsubscribe is a row with an id of left:<company>:<brand or all>:<hash of the email>. It holds no address.
- Every future send must use `stillWant`, `withLink` and `unsubscribeHeaders` from functions/api/_unsubscribe.mjs. JonesyCo's own brands still use the provider's page.
- The Netlify function does not support this page.
