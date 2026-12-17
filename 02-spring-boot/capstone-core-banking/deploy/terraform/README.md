# Terraform AWS EKS, RDS, MSK & Secrets Manager — Bank Kenari (M4)

> [!CAUTION]
> **Peringatan Biaya:** Menjalankan AWS EKS, RDS PostgreSQL, dan Amazon MSK menimbulkan biaya per jam di akun AWS Anda. Gunakan hanya untuk latihan terencana dan segera hapus seluruh resource setelah selesai.

## Menjalankan & Menghancurkan Resource

```powershell
terraform init
terraform plan
terraform apply
# Wajib jalankan setelah latihan selesai:
terraform destroy
```

Aplikasi membaca secret dari AWS Secrets Manager melalui IAM Role (**IRSA** / EKS Pod Identity) tanpa static key di repository.
