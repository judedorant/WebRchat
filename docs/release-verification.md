# Phase 9 administration and Phase 10 release verification

## Administration

Use the verified administrator route at `/admin`. The CLI command `php artisan app:grant-admin <email>` grants the role to an existing active, verified account. Ordinary member accounts use the existing signup flow. Administrator access is enforced server-side and grants access to aggregate counts, moderation records, the registration switch, and the moderation audit trail.

- The Reports tab lists records without reasons or snapshots. Open an individual report to review its submitted reason and selected evidence. Opening a report records an audit entry. Review stages are pending, reviewing, resolved, and dismissed. Resolved and dismissed records are final.
- The Members tab allows suspension and reactivation of non-administrators with a reason. Suspension and reactivation revoke the member's sessions. Administrators retain the same conversation membership checks as other accounts.
- The audit trail records actor, action, record, time, and moderator reason. Write concise operational reasons and keep message text in the source report.
- Registration can be opened or closed from the overview. Existing account sign-in and password recovery remain available.

Preview evidence expiration with `docker compose exec backend php artisan app:prune-report-evidence --days=90`. The command counts evidence in closed reports older than the specified review age. After choosing a retention policy and confirming legal or operational holds, run the same command with `--apply` from an approved maintenance job. This clears eligible snapshots while preserving reports and their audit history.

## Verification commands

- Backend suite: `docker compose exec backend php artisan test`. Tests use an isolated SQLite database and expect the default test origin. If the local frontend uses a different port, set `APP_URL`, `FRONTEND_URL`, and `SANCTUM_STATEFUL_DOMAINS` to the original localhost:5173 test values for the test process.
- Frontend: `npm ci`, `npm run lint`, `npm run build`, and `npm run test` from `frontend/`.
- Browser suite: follow the README and set `E2E_BASE_URL`, `E2E_AUTH_BASE_URL`, `E2E_MAILPIT_URL`, and `E2E_REVERB_URL` if local ports differ. The administration scenario uses `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` for a disposable verified administrator. Keep these credentials out of shared logs, revoke the fixture role after testing, and run only against a local environment.
- Bounded readiness load smoke: `node scripts/local-load-smoke.mjs http://localhost:5174`. This drives 120 successful-or-failed readiness requests at six concurrent clients and reports median and p95. Capacity validation also requires representative authenticated message sends, uploads, active WebSocket clients, reconnect waves, and database and queue measurements in an isolated staging environment.
- Production Compose configuration: `docker compose -f compose.production.yaml config --quiet`. Read [deployment](deployment.md) for the production setup.

## Local results

- Laravel passed 87 tests (1,098 assertions), including report scoping, audit records, session revocation, registration gating, and evidence retention.
- Frontend lint, TypeScript/production build, and 56 frontend tests passed. Laravel Pint passed for the new moderation files.
- All 13 browser scenarios passed across the suite and a focused rerun. The combined run passed 12 and timed out waiting for the recovery request in one scenario. Both account scenarios passed in the focused rerun.
- The local readiness load smoke completed 120 requests at concurrency six with zero failures, 142 ms median and 634 ms p95.
- An isolated MySQL container restored a synthetic database row and private file. Both exported artifacts passed checksum verification. The production Compose configuration and backup script syntax passed validation.

## Backup and restore

1. Use a restricted backup destination on encrypted storage, outside the checkout. Store the matching production application key and service configuration separately in the deployment secret manager.
2. Before a consistent snapshot, stop new writes at the ingress, allow in-flight work to finish and pause background writers. Keep MySQL and the backend container available for export.
3. Run `bash scripts/backup-production.sh /path/to/existing-backup-directory`. The script exports MySQL and the private storage tree under a new directory and writes checksums. Redis session, cache and transient queue state are outside this backup. Resume writers after completion.
4. For a restore drill, provision new, isolated MySQL and storage volumes. Verify the checksums with `sha256sum -c SHA256SUMS`. Import `database.sql` into the empty target schema with the MySQL client. Extract `private-storage.tar` under the backend container's `storage/app` directory and assign permissions for the runtime user. Restore the corresponding application key and settings through the secret manager.
5. Verify Laravel readiness, sign in, open an existing conversation, fetch an authorized attachment and confirm an unrelated account cannot fetch it. Run normal smoke tests and record the backup timestamp, restore duration and maintenance outcome. Promote the restored environment only after review.

## Release gates

Production deployment requires a staging recovery drill, representative authenticated load and WebSocket concurrency, TLS and SMTP verification, dependency and upload scanning, monitoring and alerts, and an approved retention policy. Production deployment and production restore have not been performed from this workspace.
