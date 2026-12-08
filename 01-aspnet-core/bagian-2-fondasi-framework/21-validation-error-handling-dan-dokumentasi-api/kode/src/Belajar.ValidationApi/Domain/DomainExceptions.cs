// File: src/Belajar.ValidationApi/Domain/DomainExceptions.cs
namespace Belajar.ValidationApi.Domain;

public abstract class ManufacturingDomainException(
    string errorCode,
    string message) : Exception(message)
{
    public string ErrorCode { get; } = errorCode;
}

public sealed class DomainNotFoundException(string resource, string key)
    : ManufacturingDomainException(
        "RESOURCE_NOT_FOUND",
        $"{resource} dengan kunci '{key}' tidak ditemukan.")
{
    public string Resource { get; } = resource;
    public string Key { get; } = key;
}

public sealed class DomainConflictException(string resource, string key)
    : ManufacturingDomainException(
        "RESOURCE_CONFLICT",
        $"{resource} dengan kunci '{key}' sudah terdaftar.")
{
    public string Resource { get; } = resource;
    public string Key { get; } = key;
}

public sealed class BusinessRuleViolationException(string errorCode, string message)
    : ManufacturingDomainException(errorCode, message);
