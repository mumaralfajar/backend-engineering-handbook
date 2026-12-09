# File: tools/show-plan.ps1
# Menjalankan tools/stock-card.sql di container lokal, lalu meringkas operator plan dan logical reads.
param([string]$Database = 'BelajarModul24_Demo')

$ErrorActionPreference = 'Stop'
$container = if ($env:SQLSERVER_CONTAINER) { $env:SQLSERVER_CONTAINER } else { 'belajar-backend-sqlserver-1' }
$saPassword = if ($env:MSSQL_SA_PASSWORD) { $env:MSSQL_SA_PASSWORD } else { 'Belajar#Sql2025' }
$script = Get-Content (Join-Path $PSScriptRoot 'stock-card.sql') -Raw
# Password sa ini hanya untuk container belajar lokal dari folder infra/.
$output = $script | docker exec -i $container /opt/mssql-tools18/bin/sqlcmd `
    -C -S localhost -U sa -P $saPassword -d $Database -b -I -y 0 2>&1
if ($LASTEXITCODE -ne 0) { throw "sqlcmd gagal: $($output -join "`n")" }

foreach ($line in $output) {
    if ($line -match '\|--(?<op>[A-Za-z ]+)\(') {
        $operator = $Matches.op
        $index = if ($line -match 'OBJECT:\((?:\[[^\]]+\]\.){3}\[(?<name>[^\]]+)\]') { " [$($Matches.name)]" } else { '' }
        "operator: $operator$index"
    }
    elseif ($line -match "Table 'StockMovements'.*?logical reads (?<reads>\d+)") {
        "logical reads: $($Matches.reads)"
    }
}
