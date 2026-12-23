# Infrastructure for the Bookbound Firebase backend.
# Applied via Terrakube (see docs/terrakube.md) — local `tofu plan` is for
# pre-flight checks only, never for applying resources without Terrakube.

terraform {
  required_version = ">= 1.9.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 8.12"
    }
  }
}

provider "google" {
  # Credentials come from the Terrakube executor / workspace — never from
  # env files in this repo. In CI/pre-flight, GOOGLE_APPLICATION_CREDENTIALS
  # or the default credentials of the authenticated gcloud user is used.
  project = var.project_id
}

# Only google_firebase_project (beta resource) uses the beta provider.
provider "google-beta" {
  project = var.project_id
}
