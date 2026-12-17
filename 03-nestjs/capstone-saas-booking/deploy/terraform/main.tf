terraform {
  required_version = ">= 1.9.0"
}

resource "google_artifact_registry_repository" "antrerapi" {
  repository_id = "antrerapi-repo"
  format        = "DOCKER"
  location      = "asia-southeast2"
}

resource "google_sql_database_instance" "postgres" {
  name             = "antrerapi-pg"
  database_version = "POSTGRES_17"
  region           = "asia-southeast2"
}

resource "google_redis_instance" "memorystore" {
  name           = "antrerapi-redis"
  tier           = "BASIC"
  memory_size_gb = 1
  region         = "asia-southeast2"
}

resource "google_secret_manager_secret" "master_key" {
  secret_id = "antrerapi-master-key"
}

resource "google_cloud_run_v2_service" "api" {
  name     = "antrerapi-api"
  location = "asia-southeast2"
}

resource "google_cloud_run_v2_job" "db_migrate" {
  name     = "antrerapi-db-migrate"
  location = "asia-southeast2"
}

resource "google_cloud_run_v2_worker_pool" "workers" {
  name     = "antrerapi-workers"
  location = "asia-southeast2"
}
