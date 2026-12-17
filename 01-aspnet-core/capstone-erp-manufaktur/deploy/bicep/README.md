# Bicep Azure Container Apps, SQL, Service Bus & Key Vault — Mini ERP (M4)

> [!CAUTION]
> **Peringatan Biaya:** Provisioning Azure Container Apps, Azure SQL, dan Service Bus menimbulkan biaya di langganan Azure Anda. Bila hanya berlatih tanpa langganan Azure, gunakan `--preview` untuk melihat rencana resource tanpa membuatnya.

```powershell
azd provision --preview
# atau untuk menghapus resource lab:
azd down --purge
```

Aplikasi mengakses Azure SQL, Service Bus, dan Key Vault menggunakan `SystemAssigned` Managed Identity tanpa secret di repository.
