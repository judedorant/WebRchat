# WebRchat UI and UX improvement plan

## Repository audit

- [x] Reviewed the React 19 and TypeScript frontend, Vite build, Zustand stores, and Laravel API routes. The local stack uses MySQL, Redis, Reverb, and Mailpit.
- [x] Identified public landing and roadmap pages, authentication and recovery, account settings, administration access, and the direct and group chat workspace.
- [x] Reviewed cookie-only SPA authentication, message membership checks and private attachment endpoints. The current working tree contains earlier signup, composer and message-action changes.
- [x] Identified duplicated theme values, small chat typography, oversized sidebar gaps, an oversized workspace component, and raw reply identifiers. Existing history pagination, draft management, Reverb reconnection and responsive navigation provide the foundation.
- [x] Reviewed supported message, group, notification, search, attachment and safety actions. Forwarding, pinning, direct-thread mute, server-wide shared-media search and calls lack existing application contracts.

## Implementation checklist

- [x] Capture the running baseline.
- [x] Centralize light, dark and system themes and apply consistent type, focus and interaction styles.
- [x] Refine the chat shell, browsing controls, details drawer, header and responsive composer.
- [x] Improve live message grouping, dates, replies, state feedback and private media presentation.
- [x] Align authentication, account settings and secondary dialogs with the shared theme.
- [x] Run automated checks and verify desktop, tablet and mobile browser layouts.
- [x] Save screenshots and record results, unsupported features and device-verification limits.
