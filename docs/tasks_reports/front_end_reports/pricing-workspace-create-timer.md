# Pricing workspace-create timer cleanup

**Status:** INCOMPLETE — implementation was applied, but automated and visual verification and Git state inspection were unavailable.

## Invariant

A delayed workspace-create callback must not navigate after the pricing dialog closes or its page unmounts, and repeated form submissions must not schedule multiple navigations.

## Implementation

- Tracked the 1500 ms timeout in a ref and clear it during page unmount cleanup.
- Prevented repeated submissions while workspace creation is pending.
- Routed workspace dialog close paths through one handler that cancels the timeout and resets the pending state. This includes the dialog close callback and Cancel control.
- Cleared the timer reference when the timeout fires or is cancelled.

## Verification

- Inspected `src/app/[locale]/pricing/page.tsx` and `src/components/Dialog.tsx`. The dialog can close through Escape, backdrop click, and its close button, so all `onClose` paths use the timer-cancelling handler.
- Typecheck, ESLint, and tests: **NOT RUN**. The shell tool returned `NOT AVAILABLE` for every invocation, including the repository typecheck and focused lint commands.
- Browser visual verification: **NOT RUN**. No running application or screenshot/browser tool was available. The English/Persian and light/dark states were not captured.
- Git branch, worktree status, and diff: **NOT VERIFIED** for the same shell-tool limitation. No commit was created.

## Known limitations

Automated verification, the required four-state visual review, and final Git-state review remain outstanding. The task must not be treated as complete until these checks can be run.