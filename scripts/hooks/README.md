# Hooks

Local pre-commit gate — **does not trust discipline, blocks content**.

Enable (once per clone):

```sh
git config core.hooksPath scripts/hooks
```

What it does (fails the commit, in <1s):

1. Rejects staged env files, private keys, and service-account JSON — pattern match
2. Greps staged text files for high-signal secret patterns (private-key headers,
   AWS access keys, Google API keys, Slack tokens, OAuth tokens, Anthropic keys)

gitleaks (pre-commit + CI) remains the authoritative scan — see SECURITY.md.
