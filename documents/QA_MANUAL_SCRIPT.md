# OmniChat Manual QA Script

Hand-driven pass for everything no test or key can cover alone. Run against a
dev server (`pnpm dev`) with a scratch account. Each step states the action,
the expected result, and what was last measured live (Oct 2026).

## 0. Setup

```bash
pnpm dev --port 3000   # :3000 matches the default NEXTAUTH_URL; any other
                       # port makes auth redirects point at :3000 (correct
                       # behavior, wrong env for your browser)
```

Register or sign in. Dev auto-creates the account on first credentials sign-in.

## 1. Auth screens (unauthenticated)

- [ ] `/login` renders centered card, no horizontal overflow at 500/768/1440.
- [ ] No OAuth buttons when no OAuth env is set (server decides, not the client).
- [ ] Wrong password → generic error with `role=alert`, no enumeration.
- [ ] `/register`, `/verify-email` render and wrap cleanly at the same widths.
- [ ] Lighthouse `/login`: a11y 100, best practices 100, SEO 100.

## 2. Chat shell (fresh account)

- [ ] `/chat` shows empty state, composer with hint, `Connect a provider` (no key yet).
- [ ] Sidebar opens over a blurred backdrop on narrow widths; closes via backdrop, X, and `Close sidebar` label.
- [ ] Closed sidebar is absent from the tab order (Tab never lands in it).

## 3. Models and provider keys (`/settings/models`)

- [ ] Default model card: provider and model are the shared Select, not a native one.
- [ ] 9 provider cards, first-run 3-step CTA at 0 connected.
- [ ] Fake key → inline per-card error, stays unconnected, siblings unaffected.
- [ ] Saved-but-unverified key shows "Stored, not verified" + Verify button.

## 4. Projects (`/settings/projects` + sidebar)

- [ ] Create → row appears, toast.
- [ ] Rename → prefilled, Save disabled while unchanged, duplicate name keeps the
      dialog open with the server reason.
- [ ] Delete → names the subject, restores the empty state.
- [ ] Move up/down → the order changes and the buttons at the ends are disabled.

## 5. Long thread, search and bookmarks (needs 20+ messages; seed or chat)

- [ ] Opening shows the latest 20 + `Load older messages`.
- [ ] One click prepends the older window; the button vanishes at the start.
- [ ] Network tab shows one transcript read per open (a storm of identical
      `?limit=20` reads means the load-effect regression is back).
- [ ] The next older page is fetched while you read the current one (one
      request ahead) — the following click lands without a wait.
- [ ] The transcript is grouped by day with a sticky date separator; the
      separator shows the reader's local date.
- [ ] Scrolling a long thread stays smooth; off-screen rows are skipped by
      the browser and come back without a layout jump.
- [ ] The search button in the chat header opens the conversation panel; a
      word from the thread finds its message.
- [ ] Results are paged — a long thread shows `Load more`, and the next
      page continues where the last one stopped.
- [ ] Clicking a result opens the window around that message and puts the
      reader on it.
- [ ] The bookmark button on a message marks it; the Bookmarks tab lists it,
      and unmarking removes it from the list.

## 6. Settings sections

- [ ] The nav lists General, Interface, Models, Chats, Personalization, Account, About;
      Privacy hangs under General and Projects under Chats.
- [ ] `/settings/general`: document language applies at once, chat defaults save when dirty.
- [ ] `/settings/interface`: the theme applies at once, Save stays disabled until it changes.
- [ ] `/settings/personalization`: the system prompt and the welcome message save together.
- [ ] `/settings/preferences` and `/settings/providers` still land on General and Models.

## 7. Command palette

- [ ] `Ctrl+K` (`Cmd+K` on macOS) opens the palette from any page; the field is focused.
- [ ] Typing narrows the list; the first match is selected.
- [ ] Arrow keys move the selection, Enter runs it, Escape closes without running.
- [ ] `/` focuses the chat search; a plain letter typed into the composer is never stolen.
- [ ] "Regenerate the last answer" re-asks the last question in the open conversation.

## 8. Export

- [ ] Sidebar thread menu → Export downloads `<slug>.json` with turns in order.
- [ ] Archived row Export does the same; wrong-user id → 404 shape, no leak.

## 9. Metrics (needs `METRICS_TOKEN`)

- [ ] No token → 404; wrong bearer → 404; correct → 200 Prometheus text.
- [ ] After traffic: `http_requests_total`, `auth_attempts_total`,
      `rate_limit_rejections_total`, `chat_messages_total` all present.

## Out of scope for this script

Real-provider streaming quality, true sub-500px devices, touch handling,
multi-user load. Those need a key, a phone, and a staging host respectively.

Sign-in, the command palette, the settings taxonomy and the API guards are
covered automatically by the Playwright suite (`pnpm test:e2e`), which runs
against the real app with its own database. This script is for what a
browser-only pass still has to look at.
