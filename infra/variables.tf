variable "project_id" {
  type        = string
  description = "GCP project ID that will host the Firebase project and Firestore database (e.g. 'bookbound-prod'). Must be unique across Google Cloud."

  validation {
    condition     = length(var.project_id) >= 6 && length(var.project_id) <= 30
    error_message = "Project ID must be 6-30 chars: letters/digits/-; lowercase."
  }
}

variable "create_project" {
  type        = bool
  default     = true
  description = "Create the GCP project if it does not exist. Set false to reuse an existing project (then creds in Terrakube must manage it, and create_project=false means the google_project resource is skipped)."
}

variable "location_id" {
  type        = string
  default     = "nam5"
  description = "Firestore location — northAmerica (nam5) is the cheap/default region for a single-user app."
}

variable "billing_account" {
  type        = string
  default     = null
  description = "Billing account to attach to the new project. Only needed when create_project=true on a non-org project. Omit to let the project inherit the default; you will need to associate a billing account in the console if creation fails."
}

variable "app_check_enforcement" {
  type        = string
  default     = "ENFORCED"
  description = "App Check enforcement for Firestore and Identity Toolkit (Auth). Keep ENFORCED for production; UNENFORCED temporarily while App Check client wiring rolls out."

  validation {
    condition     = contains(["ENFORCED", "UNENFORCED"], var.app_check_enforcement)
    error_message = "Must be ENFORCED or UNENFORCED."
  }
}
