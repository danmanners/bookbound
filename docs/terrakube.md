# Terrakube — wiring this repo into your IaC pipeline

The `infra/` directory in this repo is the **only** source of truth for the
Firebase backend. It is applied by Terrakube — **not** by running
`tofu apply` locally. This document is the step-by-step instructions to wire
this repo into your Terrakube install.

For reference: Terrakube is an open-source IaC automation and collaboration
tool (organizations, workspaces, teams, runs, plan/apply/destroy, a private
registry for Terraform modules, VCS integration for GitHub / GitLab /
Bitbucket / Azure DevOps, and OPA policy checks). Its UI can run your
configuration from anywhere; state is stored by Terrakube, not locally.

## Before you start

- Terrakube running in your cluster (Helm chart) or locally (Docker Compose)
- A GCP service account to let the Terrakube executor manage the Firebase
  backend — give it just enough permissions to create the project, enable the
  Firestore / App Check / Identity Toolkit services, and manage App Check
  configs (a **custom role** in GCP beats "Project Editor"; see the GCP docs).
  The service account credentials go into Terrakube as workspace/organization
  credentials or via Terrakube's credential mechanism — **never** into this
  repo
- Sign in to Terrakube (UI) and confirm you are in the right organization

## Setup steps

### 1. (Recommended) Connect the GitHub VCS provider

For a private repo you must use this path; for this public repo you may use
the simpler "Git URL" connection in Step 2. Either way Terrakube needs a way
to clone this repo:

1. Settings → **VCS Providers** → add **GitHub** (or the GitHub App if you
   want webhooks / auto-runs on push — see Terrakube docs `github-app.md`)
2. The simplest reliable setup for a public repo: set the workspace's source
   as a raw repository URL — no OAuth app needed

### 2. Create the workspace

Workspaces → **New workspace**:

1. **Choose IaC type**: *Terraform* — OpenTofu is supported by the same
   workflow; the workspace runs whichever IaC type you selected, so pick
   Terraform (the unified OpenTofu-compatible CLI is the executor default)
2. **Choose type**: *Version control workflow*
3. **Connect to VCS**: *Git* — or the GitHub provider if you enabled it above
4. **Choose a repository**: `https://github.com/danmanners/bookbound.git`
5. **Configure settings**:
   - Workspace name: `bookbound`
   - **Branch**: `main` (required)
   - **Working directory**: `infra` (the IaC lives here — do not point at
     the repo root)
   - **Default template**: *Plan and Apply*
6. Create the workspace

### 3. Set the workspace variables

Workspace → Variables — these mirror the variables in `infra/variables.tf`:

| Variable | Value | Notes |
|---|---|---|
| `project_id` | `bookbound-prod` (or your choice) | required |
| `create_project` | `true` | set `false` only to reuse an existing project |
| `location_id` | `nam5` | northAmerica default; change to match your data |
| `app_check_enforcement` | `ENFORCED` | set `UNENFORCED` only while App Check smoke-testing; flip to `ENFORCED` after |
| `billing_account` | leave empty | only for projects created in a billing-enabled org that needs an explicit account |

Terrakube stores workspace variables encrypted in its own database — they are
**never** committed to this repo. Do not commit `infra/terraform.tfvars`; it
is gitignored by design.

### 4. Plan and apply

1. Click **Run now** (or let the schedule/webhook trigger the run)
2. Review the plan carefully: project → Firestore services → firebase project
   → Firestore database → App Check configs
3. Approve the apply when the plan looks right (the default *Plan and Apply*
   template may pause for approval)
4. Watch the run complete; confirm state shows the new resources

### 5. Console-side steps after the first successful apply

Terraform does not deploy all of Firebase — these are the console/CLI steps,
and they are documented in `infra/README.md`:

1. **Deploy the security rules**:
   `firebase deploy --only firestore:rules` with `infra/firebase-rules.firestore`
   as the rules file (M8, or as soon as the workspace is live)
2. **Firebase Auth**: enable Email/Password (or Email-link) sign-in methods;
   enable the **Google** provider later for SSO (M9)
3. **App Check reCAPTCHA**: register a reCAPTCHA v3 site key in the console
   and wire it into the app config (M8)
4. **Verify in GCP console** that the project exists, Firestore is in place,
   and App Check is enforced for `firestore.googleapis.com` and
   `identitytoolkit.googleapis.com`

## Secrets and credentials (non-negotiable)

- The service account that the executor uses lives in **Terrakube** (workspace
  credentials or your organization credentials, following Terrakube's own
  credential setup) — never in this repo
- We never commit `terraform.tfvars`, `.env`, service-account JSON, or API
  keys — the repo is public on purpose and stays that way; the pre-commit
  hook and gitleaks CI scan keep it secret-free (see `SECURITY.md`)
- If you ever need a credential in CI, use a **Terrakube API token** or
  Federated Identity for CI jobs, not an in-repo secret

## Verification & troubleshooting

- `tofu validate` in `infra/` — catches config errors; does not touch GCP
- `tofu plan` against a local `gcloud auth` session — shows the pending
  changes before apply; still requires the same permissions
- The workspace run failing at the service-enablement step usually means the
  service account lacks permission to enable APIs; check the GCP console
- Workspace still cloning the repo: check the GitHub access and that the
  workspace's working directory `infra` matches the repo layout

## Note on this repo being public

The repo is public. Nothing secret is committed to it (`.gitignore` +
gitleaks + the pre-commit hook enforce it), so public is fine — and required
for the simple Git-URL connection in Step 2. If you ever change this to
private, switch to the GitHub App connection (step 1).
