output "project_id" {
  description = "The GCP project ID hosting the Bookbound Firebase backend"
  value       = local.effective_project
}

output "firestore_database_name" {
  description = "Firestore database name (always the (default) database)"
  value       = google_firestore_database.default.name
}

output "app_check_enforcement" {
  description = "App Check enforcement mode in effect"
  value       = var.app_check_enforcement
}
