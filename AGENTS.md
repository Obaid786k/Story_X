<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->



# Project rules

This is a finished, working app: a team tool for reading, editing and annotating Hindi
stories. Your job is to change only what the task asks and keep everything else the same.

## How to work
- Read the related files before editing. Search for an existing component, helper or style
  before writing a new one.
- Before coding, list the files you will change and why. Make the smallest change that works.
- Do not refactor, rename, reformat, move or restyle anything the task did not ask for.
- Do not add, remove or upgrade packages without asking.
- If a task conflicts with a rule here, stop and ask. If I approve the change, update this
  file in the same task.
- Never weaken an existing check, message or safety step to make something pass.

## Design (do not change)
- Use only the CSS variables in src/styles/base.css. No hard coded colors in components.
- Every screen must work in all three themes: day, dusk, night.
- Fonts: Rozha One for titles and numbers, Tiro Devanagari Hindi for story text, Mukta for UI.
- The red round badge means "work is pending here". Do not use it as decoration.
- Note colors: fix = red, idea = yellow, ask = blue, voice = green.
- Each story has one of six covers, set through data-cover. Do not add colors outside it.
- No gradients, new shadows, emoji or decorative animation.
- Reuse the parts in src/components/ui.tsx (Sheet, Confirm, Segments, Face, Toasts) and the
  existing classes (.btn, .icon-btn, .input, .block, .chip, .badge).

## Three layouts, one feel
- Mobile: below 720px. Tablet: 720 to 1179px. Laptop: 1180px and up.
  These values are in the CSS and in useDevice() in src/lib/client.ts. Keep them equal.
- Mobile: bottom tabs. In the reader, actions sit in the bottom dock, the paragraph editor is
  full screen, notes and history open as bottom sheets.
- Tablet: left rail, editing in place, notes and history in a right side panel.
- Laptop: cover colored sidebar. In the reader: episode list, page, and notes in the margin
  beside their paragraph. Shortcuts: J, K, E, N, Ctrl+Enter, Esc, double click to edit.
- Every new feature must be designed for all three. No horizontal scrolling from 320px up.
- Every icon button needs an aria-label. Main actions must be at least 44px high.

## Text
- UI text is short, plain, professional English in sentence case: menus, buttons, forms,
  settings, statuses, note kinds, toasts, errors, server messages, dates and aria-labels.
- Hindi in Devanagari stays only where it sets the mood: the app name, the landing page copy
  and its sample story, the tagline on the login cover, the closing line after the last
  episode, and the अ in the text size buttons. Its buttons and instructions are in English.
- Mark Hindi text with lang="hi"; the page itself is lang="en".
- Counts use many() in src/lib/labels.ts: "1 note", "2 notes".
- A button says what it does, and its toast uses the same words.
- Errors say what happened and what to do next. Shared labels live in src/lib/labels.ts.

## User flow (do not change)
- New visitors see /welcome first, then login. Installed apps skip the landing page.
- Login, then the list of stories, then a story, then the reader. With only one story it opens
  directly.
- "Back" returns to where the user came from: story, notes list or activity list.
- Reading mode stays clean. Editing tools appear only in edit mode.
- Reading position is saved and restored.
- Typed text is never lost: keep the drafts on conflict, logout warning, network failure,
  session expiry, deleted paragraph and device rotation.
- Destructive actions need an undo, a confirm step or a second tap.

## Data and server (do not change)
- Every API route uses api(access, handler) from src/lib/server/api.ts, and validates input
  with text(), oneOf() and whole().
- Access is checked on the server for every request with findStory(), findEpisode(),
  checkEpisode() or mayOpen(). No access returns 404, never a hint that the item exists.
- All paragraph changes go through changeBlocks(). Never write blocks directly.
- Every content change is recorded with logChange(), so it can be seen and undone.
- Two people editing the same paragraph: the second save gets 409 and sees both versions.
  Never overwrite silently.
- An episode with status "final" or "published" is locked: see isLocked() in src/lib/labels.ts.
  Nobody, admins included, can edit, add, delete, restore or re-upload its text or change its
  title. The server answers 423 "locked", and changeBlocks() checks this on every retry.
  Reading, progress, notes, replies, history, copy and download still work. An admin can still
  change the episode number or remove the episode.
- Members can switch only between "draft" and "review". Only an admin can set "final" or
  "published", or move an episode out of them. Anything else gets 403.
- After changing notes call bumpNotes() on the server and refreshEpisodes() on the client.
- Stories and episodes are never deleted from the database, only set to active: false.
  One exception: when copying into an existing story fails midway, the documents inserted by
  that same request are removed.
- Existing data must keep working. Database upgrades go in upgrade() in db.ts and must be
  safe to run many times.
- Never send password hashes or secrets to the browser, logs or backups.

## Offline (public/sw.js)
- A new page that must open offline goes into SHELLS. A new API that must work offline goes
  into isStory().
- Logout and a login by a different user must clear stored story data.

## Before saying "done"
- Run: npx tsc --noEmit, then npm run build.
- With npm run demo, check the changed screens at 390px, 820px and 1440px, and in all themes.
- Check the changed flow as admin and as member, and that nearby features still work.
- Report: files changed, what you tested, what you could not test, and anything you were
  unsure about. Do not claim something was tested if it was not.
