# GCP + Firebase project. Never commit a project ID that isn't yours.
resource "google_project" "this" {
  count        = var.create_project ? 1 : 0
  project_id   = var.project_id
  name         = "Bookbound"
  billing_account = var.billing_account
}

locals {
  effective_project = var.project_id
}

# Enable Firestore, App Check, and Identity Toolkit (Auth) on the project.
resource "google_project_service" "firestore" {
  project              = local.effective_project
  service              = "firestore.googleapis.com"
  disable_on_destroy   = false
}

resource "google_project_service" "app_check" {
  project              = local.effective_project
  service              = "firebaseappcheck.googleapis.com"
  disable_on_destroy   = false
}

resource "google_project_service" "identity_toolkit" {
  project              = local.effective_project
  service              = "identitytoolkit.googleapis.com"
  disable_on_destroy   = false
}

resource "google_project_service" "firebase" {
  project              = local.effective_project
  service              = "firebase.googleapis.com"
  disable_on_destroy   = false
}

# Enable Firebase on the GCP project (beta resource — see provider note).
resource "google_firebase_project" "this" {
  provider = google-beta

  project = local.effective_project

  # Firebase Management API must be enabled before Firebase can be created.
  depends_on = [google_project_service.firebase]
}

# Firestore database — the collection store for books / copies / loans.
# Delete protection + ABORT policy: the data plane refuses destructive changes.
resource "google_firestore_database" "default" {
  project                          = local.effective_project
  name                             = "(default)"
  location_id                      = var.location_id
  type                             = "FIRESTORE_NATIVE"
  app_engine_integration_mode      = "DISABLED"
  delete_protection_state          = "DELETE_PROTECTION_ENABLED"
  deletion_policy                  = "ABORT"

  # Firestore creation requires the API to be enabled first.
  depends_on = [google_project_service.firestore]
}

# App Check enforcement for Firestore and Auth (Identity Toolkit).
# The actual security rules live in ./firebase-rules.firestore — deploy them
# via `firebase deploy --only firestore:rules`, not terraform.
resource "google_firebase_app_check_service_config" "firestore" {
  project          = local.effective_project
  service_id       = "firestore.googleapis.com"
  enforcement_mode = var.app_check_enforcement

  depends_on = [google_project_service.firestore, google_project_service.app_check]
}

resource "google_firebase_app_check_service_config" "auth" {
  project          = local.effective_project
  service_id       = "identitytoolkit.googleapis.com"
  enforcement_mode = var.app_check_enforcement

  depends_on = [google_project_service.identity_toolkit, google_project_service.app_check]
}
