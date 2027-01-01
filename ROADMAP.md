# Opening JonesyCo Mail to outside companies

Work happens on the `company-workspaces` branch. `main` is the live site. Do one step at a time, in order, and update this file with every change.

## Decisions already made
- Companies never see or need Resend. JonesyCo Mail handles it for them, through a second Resend account used only for customers. It must never fall back to the account JonesyCo's own brands use.
- Each company sends from its own verified domain.
- Companies add their domain records by copying them, with steps for their provider, so no provider is excluded (Ronnel, 2026-12-29). Automatic connection for GoDaddy and Cloudflare may come later, once we know which providers companies use. A paid service is only worth it if setup slows down paying companies.
- One exception to hiding the provider's name (Ronnel, 2026-12-29): companies may see `resend._domainkey`, the name of one record they must add. Nowhere else.
- The first two or three companies come from the waitlist, by invitation only. Public sign-up and billing come later.
- Everything is published together, once it is tested.

## Steps
- [x] 1. Separate workspaces, logins, roles, invitations, and pausing
- [ ] 2. Sender setup: a company adds its domain, sees the records to add with plain instructions, and checks progress. Its list is created automatically. The customer account key is its own setting.
  - [x] Add a domain, see the records, check progress, start over (`functions/api/_sender.mjs`, `public/sender.js`)
  - [x] Separate customer account setting, with no fallback
  - [x] Show the signing record, steps for each provider, and a message to send to whoever manages the domain (`public/dns-guides.js`)
  - [x] Sender name and address on the company's own domain, for each brand
  - [x] Create each brand's list automatically in the customer account, once the domain works
  - [ ] Try it with the real customer account
- [x] 3. Unsubscribes that affect only the company (and brand) the reader left. Check what name readers see on the unsubscribe page.
  - [x] Our own unsubscribe page and record (`functions/unsubscribe`, `functions/api/_unsubscribe.mjs`). Readers see the newsletter and company name, never the provider or another company. A company with several brands also offers "Stop every newsletter".
  - Why not the provider's page: it covers the whole customer account. It offers to stop everything, can show one company's reader another company's name, and shows the provider's name on the cheaper plan. The provider's docs allow our own link when each email is sent on its own, with two unsubscribe headers (read 2027-01-01).
  - No newsletter carries the link yet, because companies can't send. Connecting it is the first part of step 5.
- [ ] 4. Subscribers for companies: add, import, edit, remove. Every request must prove the contact belongs to that company's list.
  - Decide first where subscribers are kept. In the customer account, one person is a single contact shared by every company, so one company editing a name would change it for another. Keeping them in our own database avoids that, and the lists from step 2 may then not be needed.
  - Adding or importing must not bring back someone who left. If a reader asks to return, their `left:` record is removed.
- [ ] 5. Sending, scheduling, and tests for companies, with monthly limits
  - [ ] Send each reader their own copy (the provider takes up to 100 per request), never as a broadcast. Pass readers through `stillWant`, and use `withLink` and `unsubscribeHeaders` on every copy. Sending must stop if the unsubscribe record can't be read. Check again just before a scheduled send goes out.
- [ ] 6. Invitation and password emails sent automatically, and a "Forgot password" link
- [ ] 7. Stay signed in longer than an hour without losing work
- [ ] 8. JonesyCo controls: usage by company, limits, and an automatic pause when bounces or complaints run high
  - The provider can pause the whole account above 4% bounces or 0.08% spam complaints (docs, 2027-01-01), so one careless company could stop all of them. Pause a company well before that.
- [ ] 9. Drafts of the terms of service, privacy policy, and acceptable use rules, for a lawyer to review
- [ ] 10. Full security check: try to reach one company from another through every route
- [ ] 11. Publish, then one real invitation to a spare email address
- [ ] 12. Invite the first company from the waitlist

## Needs Ronnel
- [ ] Ask the first companies where their domains are managed, and whether they have email there. Namecheap and Wix need extra care.
- [ ] Create the second Resend account for customers (needed to try steps 2 to 5 for real; building can go on without it). Its key goes in Cloudflare as CUSTOMER_RESEND_API_KEY. The provider's docs list 3 domains on the free plan and 10 on Pro, and each company uses one. The free marketing plan also allows only 3 lists and 1,000 contacts across all companies, and each brand uses one list. The paid marketing plan has unlimited lists and starts at $40 a month for 5,000 contacts (provider's pricing page, 2026-12-31). Free is enough to try it. Update 2027-01-01: because of how unsubscribes have to work, companies' newsletters will count against the ordinary email plan, not the marketing plan: free covers 3,000 emails a month and 100 a day, then $20 a month for 50,000. Don't buy the marketing plan
- [ ] Pick the address invitations come from
- [ ] Approve publishing
- [ ] Have a lawyer review the terms and privacy policy

## Log
- 2026-12-28: Step 1 built and tested with stand-in services. Not published. Not yet tried with the real login service.
- 2026-12-29: Step 2, first part. Owners get a Sending domain page to add a domain, copy its records, check progress, or start over. Tested with stand-in services only. Sending stays closed for companies. Next: the sender name and address, then automatic lists.
- 2026-12-29: Ronnel chose guided copy and paste. Added steps for seven providers plus general ones, warnings for Namecheap and Wix, and a message to send to a helper. The steps come from help pages and have not been tried in real provider accounts. Wix may not accept the MX record. Next: the sender name and address, then automatic lists.
- 2026-12-30: Step 2, sender name and address. Owners choose the name and address readers see for each brand, on the Sending domain page. The address always ends in the company's own domain and is cleared if the domain is removed. Names can't contain commas, colons, quotation marks or brackets, because the provider's docs don't say how it handles them. Tested with stand-in services only. Sending stays closed for companies. Next: create each brand's list automatically.
- 2026-12-31: Step 2, automatic lists. When a company's domain is ready, each of its brands gets its own subscriber list in the customer account, and brands added later get one too. The Sending domain page shows whether each list is ready. If making one fails, Check now tries again without making a duplicate. Lists stay when a company changes domains. Tested with stand-in services only. Sending stays closed for companies. The only part of step 2 left is trying it with the real customer account, which waits on Ronnel. Next: step 3, unsubscribes, starting with the note there.
- 2027-01-01: Step 3 finished. Each company's readers get their own unsubscribe page, and leaving affects only that newsletter, or only that company if they choose. Links can't be guessed or changed, don't expire, work while a company is paused, and support the Unsubscribe button in email apps. Tested with stand-in services and in a local browser only; not tried in real email apps. No newsletter carries the link yet. Merged main first. Sending stays closed for companies. Next: step 4, subscribers, starting with where they are kept.
