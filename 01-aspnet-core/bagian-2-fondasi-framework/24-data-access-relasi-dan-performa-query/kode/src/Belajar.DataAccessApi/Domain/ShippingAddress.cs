// File: src/Belajar.DataAccessApi/Domain/ShippingAddress.cs
namespace Belajar.DataAccessApi.Domain;

// Value object tanpa identitas. Dipetakan sebagai complex type, bukan tabel sendiri.
public sealed record ShippingAddress(string Street, string City, string PostalCode);
