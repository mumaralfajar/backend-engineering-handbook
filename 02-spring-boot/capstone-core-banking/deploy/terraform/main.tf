terraform {
  required_version = ">= 1.9.0"
}

resource "aws_vpc" "kenari_vpc" {
  cidr_block = "10.20.0.0/16"
}

resource "aws_eks_cluster" "kenari_eks" {
  name     = "kenari-corebanking-eks"
  role_arn = "arn:aws:iam::123456789012:role/eks-cluster-role"
  vpc_config {
    subnet_ids = []
  }
}

resource "aws_db_instance" "kenari_rds" {
  identifier     = "kenari-corebanking-pg"
  engine         = "postgres"
  engine_version = "17"
  instance_class = "db.t4g.medium"
}

resource "aws_msk_cluster" "kenari_msk" {
  cluster_name           = "kenari-kafka-msk"
  kafka_version          = "3.9.0"
  number_of_broker_nodes = 2
}

resource "aws_secretsmanager_secret" "db_secret" {
  name = "kenari/corebanking/db-credentials"
}
