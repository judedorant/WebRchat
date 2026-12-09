# WebRchat UI and UX redesign report

## Implementation

WebRchat uses a shared scale for color, type, focus, surfaces and motion. Light, Dark and System are available in account settings. The browser applies the saved preference before React mounts and follows the OS while System is selected. The public pages, account forms, chat, dialogs and menus share the theme.

Wide layouts show the inbox, conversation and optional information panel. On narrow layouts the information panel opens as a keyboard-trapped drawer. The mobile inbox and conversation remain distinct screens. The history scrolls within the workspace, above the composer. Composer spacing accounts for viewport and device insets.

The live timeline groups neighboring messages from the same sender, separates dates and available unread messages, and displays compact times and API-backed receipt states. Replies show the sender and original text or an attachment label. A reply can jump to its original if that message is loaded. React, Reply and More appear on mouse hover or keyboard focus; touch users can reach the same tools directly. The existing send, retry, draft and Reverb flows remain in use. Enter sends from a desktop keyboard, Shift+Enter inserts a newline, and composition events are respected.

The conversation header can search within the current conversation using the existing authorized search API. The details panel shows loaded images, files and links, with safety actions under Privacy and safety. Image previews and downloads still use authenticated attachment URLs. The redesign adds no dependency and requires no schema migration, API contract change, or new backend service.

## Rendered evidence

| View | Before | After |
| --- | --- | --- |
| Desktop workspace | [Before](screenshots/before-desktop.png) | [Light](screenshots/after-desktop.png), [Dark](screenshots/after-dark-desktop.png) |
| Mobile workspace | [Before](screenshots/before-chat-390.png) | [Conversation](screenshots/after-chat-390.png), [Inbox](screenshots/after-mobile-inbox.png), [Drawer](screenshots/after-mobile-details.png) |
| Live messaging and attachments | | [Desktop](screenshots/after-live-rich-chat-desktop.png), [Mobile](screenshots/after-live-rich-chat-mobile.png) |
| Tablet and large desktop | | [768 px](screenshots/after-chat-768.png), [1024 px](screenshots/after-chat-1024.png), [2560 px](screenshots/after-chat-2560.png) |
| Public pages | [Landing](screenshots/before-landing.png), [Roadmap](screenshots/before-roadmap.png) | [Landing](screenshots/after-landing.png), [Roadmap](screenshots/after-roadmap.png) |
| Sign-in and signup | [Login](screenshots/before-login.png), [Signup](screenshots/before-register.png) | [Login](screenshots/after-login.png), [Signup](screenshots/after-register.png), [Dark mobile login](screenshots/after-dark-mobile-login.png) |
| Recovery and reset routes | [Recovery](screenshots/before-recovery.png), [Reset](screenshots/before-reset.png) | [Recovery](screenshots/after-recovery.png), [Reset route](screenshots/after-reset.png) |
| Account settings | [Before](screenshots/before-settings.png) | [Light](screenshots/after-settings.png), [Dark](screenshots/after-dark-settings.png) |

The workspace comparisons use the existing labeled design preview. The live messaging and settings captures use synthetic local accounts. The reset-route screenshot represents opening the route without a token. The browser account scenario exercises the full reset flow with local Mailpit.

Viewport checks measured zero horizontal document overflow and a visible composer at 320 × 568, 360 × 800, 390 × 844, 412 × 915, 768 × 1024, 1024 × 768, 1366 × 768, 1920 × 1080, 2560 × 1440 and 844 × 390. Browser checks also confirmed dark preference persistence and system dark-mode switching. Calculated contrast for the core text pairs ranges from 5.43:1 for secondary light text to 15.03:1 for primary dark text, with 6.87:1 for white text on the outgoing-message green.

## Test results

- Laravel feature and unit suite passed 84 tests and 1,058 assertions using its isolated test database and expected localhost test origin.
- Frontend suite passed 56 tests across 9 files. Oxlint, TypeScript and the Vite production build passed. Initial output was 133.28 kB gzipped JavaScript and 12.36 kB gzipped CSS, with chat tools, group controls, the rich composer and realtime libraries emitted as separate chunks.

- All 12 existing Playwright scenarios reached a passing result across the initial suite and targeted reruns. This covered account access and recovery, authorized direct and group messaging, responsive navigation, scoped and global search, live delivery and reconnect, receipts, attachments, reactions, editing, deletion, reporting, and blocking. The visual review also caught a clipped shared-file label, which was corrected in the live details panel.

## Boundaries and follow-up

- Physical Android keyboard behavior, screen-reader testing across platforms, a full WCAG 2.2 AA audit and production deployment were outside recorded verification.
- Forwarding, pinned threads, direct-thread mute, calls, and cross-history shared-media or link indexes require product and API support. Shared content reflects loaded messages and reply navigation requires the original message in history.
- Existing in-memory draft lifetime and server pagination apply. Large-history virtualization would require profiling representative production data.
- The work was performed in the active local checkout and left running at http://localhost:5174.

## Files changed for this request

- Shared UI and theme — `frontend/index.html`, `frontend/src/index.css`, `frontend/src/App.css`, `frontend/src/theme.css`, `frontend/src/store/preferences.ts`.
- Account UI — `frontend/src/features/auth/AuthPages.tsx`, `frontend/src/features/auth/auth.css`.
- Chat UI — `frontend/src/features/chat/ChatDashboard.tsx`, `ChatTools.tsx`, `ConversationDetails.tsx`, `MessageTimeline.tsx`, `MessageExtras.tsx`, `Modal.tsx`, and `chat.css` in the same directory.
- Updated checks — `frontend/src/features/chat/ChatDashboard.test.tsx`, `frontend/e2e/dashboard.spec.ts`, `frontend/e2e/realtime.spec.ts`, `frontend/e2e/rich-safety.spec.ts`.
- Documentation and visuals — `docs/UI-UX-IMPROVEMENT-PLAN.md`, this report, and `docs/screenshots/`.
