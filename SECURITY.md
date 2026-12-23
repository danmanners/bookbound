# Security & secret handling

This document is the operational contract for how secrets are kept — and what
happens the moment one leaks. Follow it exactly; it is short enough to
rehearse.

## Threat posture (summary)

The app is a static PWA: **no backend, no accounts in v1, no API keys exist
at all.** The two future credential classes and their posture:

| Credential | Where it lives | Posture |
|---|---|---|
| Firebase client API key | client bundle, **public by design** | identifier, NOT a secret — abuse is gated by HTTP-referrer restrictions + Firebase App Check + per-user Firestore security rules (§10 of the spec) |
| Google OAuth client **ID** (SSO, later) | client bundle, public-by-design | public client (PKCE flow); **no client secret in the browser** |
| Service-account / Admin / anything confidential | **never in the repo, never in the client bundle, never in env files committed** | server-side k8s secrets only; if it ever lands in git → revocation below |

The security guarantees don't rest on the key being "secret." They rest on
rules that fail closed:

1. **Pre-commit hook blocks secrets before they land** (`scripts/hooks/pre-commit`)
2. **gitleaks runs in CI on every push/PR** (`.github/workflows/security.yml`)
3. **`bun pm scan` blocks known-vulnerable dependencies**
4. **Firestore rules deny by default** and partition per-user (post-MVP)
5. **Container runs non-root** (`nginxinc/nginx-unprivileged`, uid 101), read-only fs

## The 2-minute revocation procedure

**If a credential is ever found in a commit, branch, PR, or file history —
regardless of how committed, whether accidental or malicious — revoke it
within 2 minutes of detection.** Detection can be: pre-commit block, gitleaks
CI failure, or a human noticing.

### Within 2 minutes, in order

1. **Stop the bleeding** — revoke/rotate the credential at its source:
   - Firebase/Google API key: Cloud Console → APIs & Services → Credentials →
     the leaked key → **Regenerate / delete** → create replacement key with
     HTTP-referrer restriction + App Check enforced
   - Service account (if one is ever involved): IAM → Service Accounts →
     the leaked account → **Disable + delete + revoke keys**
   - Google OAuth client (SSO): Cloud Console → APIs & Services → Credentials
     → the client → **recreate** (client ID + secret) and redeploy — **no
     client secret exists in the browser**, so a leaked secret means the file
     discipline broke — treat as compromised and revoke immediately
   - Any other in-repo credential: rotate it in the issuing service, then
     confirm it is gone from the key inventory before continuing
2. **Check the rest of the commit/history** — is this the only occurrence?
   `git log -S "<leaked-value>" --all` narrows exposure scope. Never force-push
   to rewrite history just to "clean it": rewriting breaks auditability and
   can leak context — revoke instead; history of a public repo can't be
   sealed by wiping it anyway
3. **Redeploy** — confirm the app still works with the rotated credential
4. **File the incident note** (date, credential class, what was seen, scope,
   actions taken) in this file or the tracker — 2 minutes is the detection-
   to-revocation target, and the post-incident note is how we verify we hit it

### What does NOT happen

- ❌ Never "just delete the commit" — history leaks don't retract; the
  response is rotation
- ❌ Never commit a secret in CI/config just to make a build pass — the
  workflow fails; fix the structure, not the check
- ❌ Never put the credential in a Discord/Slack message to "ask" — notify
  via Slack/DM only if rotation is impossible and someone is available to do
  it, and even then prefer the console path

### Rehearsal

M6 includes one rehearsal of this procedure against a non-production
credential, so the 2-minute figure is measured reality, not a promise.
