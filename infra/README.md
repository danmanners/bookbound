# Bookbound — Firebase infrastructure (Terraform)

OpenTofu/Terraform configuration for the Bookbound Firebase backend: the GCP
project, Firestore (default database), and App Check enforcement for Firestore
and Identity Toolkit. Applied by **Terrakube** — see `docs/terrakube.md` —
not by running `tofu apply` locally.

## Layout

| File | Purpose |
|---|---|
| `versions.tf` | Required tofu version (>= 1.9) and the `hashicorp/google` provider (~> 8.12) |
| `variables.tf` | `project_id` (required), `create_project`, `location_id`, `app_check_enforcement` |
| `main.tf` | project, Firestore services, database (delete-protected), App Check |
| `outputs.tf` | `project_id`, `firestore_database_name`, `firebase_project_title` |
| `firebase-rules.firestore` | Firestore security rules — **deployed separately** via `firebase deploy --only firestore:rules`, never via terraform |
| `.gitignore` | Terraform state/plans/tfvars never committed; the lockfile IS committed |

## What Terraform does NOT deploy (console/CLI step)

- Firebase **Auth sign-in providers** (enable Email/Password or Email-link;
  add Google later for SSO — M9) — no console-typed Terraform resource for
  these; configure via `gcloud` or the Firebase console
- **Firestore security rules** — deploy with `firebase deploy --only firestore:rules`
- **App Check reCAPTCHA** registration — generate the reCAPTCHA site key in the
  console; wire it in the app's Firebase config (M8)

## Bootstrapping (first run)

1. Terrakube → workspace `Bookbound` → variables to set in the workspace:
   `project_id` = `bookbound-prod` (or your choice); leave `create_project`,
   `location_id`, `app_check_enforcement` at their defaults
2. Run `tofu plan` → review the plan → `tofu apply` (via Terrakube)
3. Deploy the rules file (step above)
4. In the Firebase console, enable Auth providers + App Check reCAPTCHA,
   per `docs/terrakube.md`

After that, everything above runs the same way. **Do not** run
`terraform apply` / `tofu apply` locally — Terrakube is the only writer for
this stack.
