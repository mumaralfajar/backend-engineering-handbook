int StatusForCompanyAccess(string docCompany, string userCompany) =>
    docCompany == userCompany ? 200 : 404;

if (StatusForCompanyAccess("JRF", "JRF") != 200) throw new Exception("Company sama harus 200");
if (StatusForCompanyAccess("ROTAN", "JRF") != 404) throw new Exception("Lintas company wajib 404, bukan 403");

Console.WriteLine("LULUS CompanyScopeFilter");
