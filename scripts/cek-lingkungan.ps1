<#
.SYNOPSIS
    Memeriksa tool yang dibutuhkan materi belajar backend (ASP.NET Core, Spring Boot, NestJS).

.DESCRIPTION
    Skrip ini hanya MEMBACA keadaan sistem: tidak menginstal, tidak mengubah
    environment variable, dan tidak menyalakan atau menghentikan apa pun.

    Untuk setiap tool, skrip melaporkan versi yang terdeteksi, versi minimum,
    status (OK / PERLU UPDATE / TIDAK ADA / GAGAL / PERINGATAN), apakah tool itu
    wajib, dan kapan tool itu mulai dibutuhkan (fase penulisan di SILABUS.md).

    Exit code 0 bila semua pemeriksaan wajib lulus, 1 bila ada yang kurang.

    Kompatibel dengan PowerShell 7 (pwsh) dan Windows PowerShell 5.1.
    Pesan sengaja ditulis dengan karakter ASCII saja agar aman di PS 5.1.

.PARAMETER Track
    Track yang dipelajari: Semua (default), AspNetCore, SpringBoot, atau NestJS.
    Tool yang hanya dipakai track lain tetap diperiksa, tetapi tidak dianggap wajib.

.PARAMETER TanpaOpsional
    Lewati pemeriksaan tool fase lanjut (kubectl, helm, kind, k6, terraform,
    az, azd, aws, gcloud, ollama). Berguna bila Anda ingin hasil lebih cepat.

.EXAMPLE
    pwsh -NoProfile -File .\scripts\cek-lingkungan.ps1

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\cek-lingkungan.ps1 -Track SpringBoot
#>
[CmdletBinding()]
param(
    [ValidateSet('Semua', 'AspNetCore', 'SpringBoot', 'NestJS')]
    [string]$Track = 'Semua',

    [switch]$TanpaOpsional
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------------------
# Versi minimum yang dipakai materi. Ubah di sini bila baseline berubah.
# ---------------------------------------------------------------------------
$Min = @{
    Git       = '2.40'
    Docker    = '27.0'
    Compose   = '2.20'
    DotnetSdk = '10.0'
    Java      = 25
    Maven     = '3.9.0'
    Node      = 26
    Pnpm      = '10.0'
    Kubectl   = '1.30'
    Helm      = '3.15'
    Kind      = '0.25'
    K6        = '1.0'
    Terraform = '1.9'
    Az        = '2.60'
    Azd       = '1.10'
    Aws       = '2.15'
    Gcloud    = '500.0'
    Ollama    = '0.5'
}

# Singkatan track: A = ASP.NET Core, S = Spring Boot, N = NestJS
$TrackCode = @{ Semua = '*'; AspNetCore = 'A'; SpringBoot = 'S'; NestJS = 'N' }[$Track]

$Results = New-Object System.Collections.Generic.List[object]
$Notes = New-Object System.Collections.Generic.List[string]

# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------

function Find-App {
    # Mengembalikan path executable pertama di PATH (hanya .exe/.cmd/.bat, bukan .ps1).
    param([string]$Name)
    $cmd = Get-Command -Name $Name -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($cmd) { return $cmd.Source }
    return $null
}

function Invoke-Tool {
    # Menjalankan sebuah program dengan batas waktu, menangkap stdout + stderr.
    # Mengembalikan $null bila program tidak ditemukan.
    param(
        [string]$Name,
        [string[]]$Arguments = @(),
        [int]$TimeoutSec = 30,
        [string]$Path
    )

    if (-not $Path) { $Path = Find-App $Name }
    if (-not $Path -or -not (Test-Path -LiteralPath $Path)) { return $null }

    $quoted = foreach ($a in $Arguments) {
        if ($a -match '[\s"]') { '"' + ($a -replace '"', '\"') + '"' } else { $a }
    }
    $argLine = ($quoted -join ' ')

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $ext = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()
    if ($ext -eq '.cmd' -or $ext -eq '.bat') {
        $psi.FileName = $env:ComSpec
        $psi.Arguments = '/d /c ""' + $Path + '" ' + $argLine + '"'
    } else {
        $psi.FileName = $Path
        $psi.Arguments = $argLine
    }
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.RedirectStandardInput = $true
    $psi.CreateNoWindow = $true
    # Hanya berlaku untuk proses anak ini, tidak mengubah environment sistem.
    $psi.EnvironmentVariables['CLOUDSDK_CORE_DISABLE_PROMPTS'] = '1'
    $psi.EnvironmentVariables['DOTNET_NOLOGO'] = '1'
    $psi.EnvironmentVariables['DOTNET_CLI_TELEMETRY_OPTOUT'] = '1'

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    try {
        [void]$proc.Start()
    } catch {
        return [pscustomobject]@{ Path = $Path; ExitCode = -1; Output = "$($_.Exception.Message)"; TimedOut = $false }
    }
    $proc.StandardInput.Close()
    $outTask = $proc.StandardOutput.ReadToEndAsync()
    $errTask = $proc.StandardError.ReadToEndAsync()

    $timedOut = $false
    if (-not $proc.WaitForExit($TimeoutSec * 1000)) {
        $timedOut = $true
        try { $proc.Kill() } catch { }
        [void]$proc.WaitForExit(5000)
    } else {
        $proc.WaitForExit()
    }

    $out = ''
    try { $out = $outTask.Result + "`n" + $errTask.Result } catch { }
    $code = -1
    if (-not $timedOut) { $code = $proc.ExitCode }
    $proc.Dispose()

    return [pscustomobject]@{ Path = $Path; ExitCode = $code; Output = $out; TimedOut = $timedOut }
}

function Get-VersionText {
    # Mengambil angka versi pertama (mis. 2.45.1) dari sebuah teks.
    param([string]$Text, [string]$Pattern = '(\d+(\.\d+){1,3})')
    if (-not $Text) { return $null }
    $m = [regex]::Match($Text, $Pattern)
    if ($m.Success) { return $m.Groups[1].Value }
    return $null
}

function ConvertTo-Version {
    param([string]$Text)
    if (-not $Text) { return $null }
    $m = [regex]::Match($Text, '\d+(\.\d+){0,3}')
    if (-not $m.Success) { return $null }
    $v = $m.Value
    if ($v -notmatch '\.') { $v = "$v.0" }
    try { return [version]$v } catch { return $null }
}

function Test-MinVersion {
    param([string]$Found, [string]$Minimum)
    $f = ConvertTo-Version $Found
    $m = ConvertTo-Version $Minimum
    if (-not $f -or -not $m) { return $false }
    return ($f -ge $m)
}

function Get-JavaMajor {
    # Mengambil major version dari output 'java -version'.
    # "1.8.0_401" -> 8, "25.0.4" -> 25, "21" -> 21
    param([string]$Text)
    if (-not $Text) { return $null }
    $m = [regex]::Match($Text, 'version "([^"]+)"')
    if (-not $m.Success) { return $null }
    $parts = $m.Groups[1].Value -split '[\.\-_+]'
    $first = 0
    if (-not [int]::TryParse($parts[0], [ref]$first)) { return $null }
    if ($first -eq 1 -and $parts.Count -gt 1) {
        $second = 0
        if ([int]::TryParse($parts[1], [ref]$second)) { return $second }
    }
    return $first
}

function Get-FullPathSafe {
    param([string]$Path)
    if (-not $Path) { return $null }
    try { return [System.IO.Path]::GetFullPath($Path).TrimEnd('\') } catch { return $Path }
}

function Test-IsRequired {
    param([bool]$Wajib, [string[]]$Tracks)
    if (-not $Wajib) { return $false }
    if ($TrackCode -eq '*') { return $true }
    return ($Tracks -contains $TrackCode)
}

function Add-Result {
    param(
        [string]$Check,
        [string]$Found,
        [string]$Minimum,
        [string]$Status,
        [bool]$Wajib,
        [string]$Fase,
        [string[]]$Tracks
    )
    if (-not $Found) { $Found = '-' }
    if (-not $Minimum) { $Minimum = '-' }
    $required = Test-IsRequired -Wajib $Wajib -Tracks $Tracks
    $trackText = ($Tracks | ForEach-Object {
            switch ($_) { 'A' { 'ASP' } 'S' { 'Spring' } 'N' { 'Nest' } default { $_ } }
        }) -join ','
    if ($Tracks.Count -eq 3) { $trackText = 'Semua' }
    $Results.Add([pscustomobject]@{
            Check    = $Check
            Found    = $Found
            Minimum  = $Minimum
            Status   = $Status
            Required = $required
            Fase     = $Fase
            Track    = $trackText
        })
}

function Add-Note {
    param([string]$Text)
    $Notes.Add($Text)
}

function Format-Cell {
    param([string]$Text, [int]$Width)
    if ($null -eq $Text) { $Text = '' }
    if ($Text.Length -gt $Width) { $Text = $Text.Substring(0, $Width - 2) + '..' }
    return $Text.PadRight($Width)
}

# Pemeriksaan versi sederhana: jalankan perintah, ambil versi, bandingkan.
function Test-SimpleTool {
    param(
        [string]$Check,
        [string]$Name,
        [string[]]$Arguments,
        [string]$Minimum,
        [bool]$Wajib,
        [string]$Fase,
        [string[]]$Tracks,
        [string]$Pattern = '(\d+(\.\d+){1,3})',
        [int]$TimeoutSec = 30,
        [string]$Hint
    )
    $r = Invoke-Tool -Name $Name -Arguments $Arguments -TimeoutSec $TimeoutSec
    if ($null -eq $r) {
        Add-Result -Check $Check -Found '' -Minimum $Minimum -Status 'TIDAK ADA' -Wajib $Wajib -Fase $Fase -Tracks $Tracks
        if ($Hint -and (Test-IsRequired -Wajib $Wajib -Tracks $Tracks)) { Add-Note "${Check}: tidak ditemukan di PATH. $Hint" }
        return
    }
    if ($r.TimedOut) {
        Add-Result -Check $Check -Found '(timeout)' -Minimum $Minimum -Status 'GAGAL' -Wajib $Wajib -Fase $Fase -Tracks $Tracks
        Add-Note "${Check}: perintah '$Name $($Arguments -join ' ')' tidak selesai dalam $TimeoutSec detik."
        return
    }
    $ver = Get-VersionText -Text $r.Output -Pattern $Pattern
    if (-not $ver) {
        Add-Result -Check $Check -Found '(tak terbaca)' -Minimum $Minimum -Status 'GAGAL' -Wajib $Wajib -Fase $Fase -Tracks $Tracks
        Add-Note "${Check}: versi tidak bisa dibaca dari output '$Name $($Arguments -join ' ')'."
        return
    }
    $status = 'OK'
    if ($Minimum -and -not (Test-MinVersion -Found $ver -Minimum $Minimum)) { $status = 'PERLU UPDATE' }
    Add-Result -Check $Check -Found $ver -Minimum $Minimum -Status $status -Wajib $Wajib -Fase $Fase -Tracks $Tracks
}

# ---------------------------------------------------------------------------
# Header
# ---------------------------------------------------------------------------
$shellEdition = 'Desktop'
if ($PSVersionTable.ContainsKey('PSEdition')) { $shellEdition = $PSVersionTable.PSEdition }
Write-Host ''
Write-Host '=== Cek lingkungan materi backend (ASP.NET Core / Spring Boot / NestJS) ==='
Write-Host ("PowerShell {0} ({1}) | Track: {2}" -f $PSVersionTable.PSVersion, $shellEdition, $Track)
Write-Host 'Skrip ini hanya membaca keadaan sistem. Tidak ada yang diubah.'
Write-Host 'Sedang memeriksa, mohon tunggu...'
Write-Host ''

$All = @('A', 'S', 'N')

# ---------------------------------------------------------------------------
# Tools umum (wajib sejak awal)
# ---------------------------------------------------------------------------
Test-SimpleTool -Check 'Git' -Name 'git' -Arguments @('--version') -Minimum $Min.Git `
    -Wajib $true -Fase 'Fase 0' -Tracks $All -Hint 'Pasang: winget install -e --id Git.Git'

# VS Code: cukup ada. 'code --version' baris pertama berisi versi.
Test-SimpleTool -Check 'VS Code (code)' -Name 'code' -Arguments @('--version') -Minimum '' `
    -Wajib $true -Fase 'Fase 0' -Tracks $All -Hint 'Pasang: winget install -e --id Microsoft.VisualStudioCode, lalu buka terminal baru.'

# Docker CLI
$dockerPath = Find-App 'docker'
if (-not $dockerPath) {
    Add-Result -Check 'Docker CLI' -Found '' -Minimum $Min.Docker -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks $All
    Add-Result -Check 'Docker engine (info)' -Found '' -Minimum '' -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks $All
    Add-Result -Check 'Docker Compose v2' -Found '' -Minimum $Min.Compose -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks $All
    Add-Note 'Docker: tidak ditemukan. Pasang Docker Desktop (winget install -e --id Docker.DockerDesktop) dengan backend WSL2.'
} else {
    Test-SimpleTool -Check 'Docker CLI' -Name 'docker' -Arguments @('--version') -Minimum $Min.Docker `
        -Wajib $true -Fase 'Fase 0' -Tracks $All

    $info = Invoke-Tool -Name 'docker' -Arguments @('info', '--format', '{{.ServerVersion}}') -TimeoutSec 30
    $serverVer = $null
    if ($info -and -not $info.TimedOut -and $info.ExitCode -eq 0) {
        $serverVer = Get-VersionText -Text $info.Output
    }
    if ($serverVer) {
        Add-Result -Check 'Docker engine (info)' -Found $serverVer -Minimum '' -Status 'OK' -Wajib $true -Fase 'Fase 0' -Tracks $All
    } else {
        Add-Result -Check 'Docker engine (info)' -Found 'tidak jalan' -Minimum '' -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks $All
        Add-Note 'Docker engine: "docker info" gagal. Jalankan Docker Desktop dan tunggu sampai statusnya "Engine running", lalu ulangi.'
    }

    $compose = Invoke-Tool -Name 'docker' -Arguments @('compose', 'version', '--short') -TimeoutSec 30
    $composeVer = $null
    if ($compose -and -not $compose.TimedOut -and $compose.ExitCode -eq 0) {
        $composeVer = Get-VersionText -Text $compose.Output
    }
    if (-not $composeVer) {
        Add-Result -Check 'Docker Compose v2' -Found '' -Minimum $Min.Compose -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks $All
        Add-Note 'Docker Compose v2: perintah "docker compose" tidak tersedia. Materi memakai "docker compose" (v2), bukan "docker-compose" (v1).'
    } else {
        $st = 'OK'
        if (-not (Test-MinVersion -Found $composeVer -Minimum $Min.Compose)) { $st = 'PERLU UPDATE' }
        Add-Result -Check 'Docker Compose v2' -Found $composeVer -Minimum $Min.Compose -Status $st -Wajib $true -Fase 'Fase 0' -Tracks $All
    }
}

# ---------------------------------------------------------------------------
# .NET SDK 10
# ---------------------------------------------------------------------------
$sdks = Invoke-Tool -Name 'dotnet' -Arguments @('--list-sdks') -TimeoutSec 30
if ($null -eq $sdks) {
    Add-Result -Check '.NET SDK 10.x' -Found '' -Minimum $Min.DotnetSdk -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('A')
    if (Test-IsRequired -Wajib $true -Tracks @('A')) { Add-Note '.NET SDK: "dotnet" tidak ditemukan. Pasang: winget install -e --id Microsoft.DotNet.SDK.10' }
} else {
    $list = @()
    foreach ($line in ($sdks.Output -split "`r?`n")) {
        $v = Get-VersionText -Text $line -Pattern '^\s*(\d+\.\d+\.\d+)'
        if ($v) { $list += $v }
    }
    $sdk10 = $list | Where-Object { $_ -match '^10\.' } |
        Sort-Object { ConvertTo-Version $_ } -Descending | Select-Object -First 1
    if ($sdk10) {
        Add-Result -Check '.NET SDK 10.x' -Found $sdk10 -Minimum $Min.DotnetSdk -Status 'OK' -Wajib $true -Fase 'Fase 0' -Tracks @('A')
    } else {
        $highest = $list | Sort-Object { ConvertTo-Version $_ } -Descending | Select-Object -First 1
        $found = 'tidak ada 10.x'
        if ($highest) { $found = "tertinggi $highest" }
        Add-Result -Check '.NET SDK 10.x' -Found $found -Minimum $Min.DotnetSdk -Status 'PERLU UPDATE' -Wajib $true -Fase 'Fase 0' -Tracks @('A')
        if (Test-IsRequired -Wajib $true -Tracks @('A')) { Add-Note '.NET SDK: SDK 10.x belum terpasang. Pasang: winget install -e --id Microsoft.DotNet.SDK.10' }
    }
}

# ---------------------------------------------------------------------------
# Java: JAVA_HOME, java di PATH, javac, dan Maven
# ---------------------------------------------------------------------------
$javaReq = Test-IsRequired -Wajib $true -Tracks @('S')
$javaHome = $env:JAVA_HOME
$javaHomeExe = $null
$javaHomeMajor = $null

$userJavaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User')
$machineJavaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'Machine')

if (-not $javaHome) {
    Add-Result -Check 'JAVA_HOME' -Found 'tidak di-set' -Minimum "$($Min.Java)" -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    if ($javaReq) { Add-Note 'JAVA_HOME: belum di-set. Set ke folder JDK 25 (lihat SETUP.md bagian konfigurasi JDK).' }
} else {
    $javaHomeExe = Join-Path $javaHome 'bin\java.exe'
    if (-not (Test-Path -LiteralPath $javaHomeExe)) {
        Add-Result -Check 'JAVA_HOME' -Found 'path salah' -Minimum "$($Min.Java)" -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        Add-Note "JAVA_HOME: '$javaHome' tidak berisi bin\java.exe. Arahkan JAVA_HOME ke folder root JDK (bukan ke folder bin)."
        $javaHomeExe = $null
    } else {
        $r = Invoke-Tool -Path $javaHomeExe -Arguments @('-version') -TimeoutSec 30
        if ($r) { $javaHomeMajor = Get-JavaMajor $r.Output }
        if (-not $javaHomeMajor) {
            Add-Result -Check 'JAVA_HOME' -Found '(tak terbaca)' -Minimum "$($Min.Java)" -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        } elseif ($javaHomeMajor -lt $Min.Java) {
            Add-Result -Check 'JAVA_HOME' -Found "Java $javaHomeMajor" -Minimum "$($Min.Java)" -Status 'PERLU UPDATE' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
            if ($javaReq) { Add-Note "JAVA_HOME: menunjuk ke Java $javaHomeMajor ($javaHome). Ganti ke folder JDK 25." }
        } else {
            Add-Result -Check 'JAVA_HOME' -Found "Java $javaHomeMajor" -Minimum "$($Min.Java)" -Status 'OK' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        }
    }
    # Terminal lama: nilai JAVA_HOME di proses ini beda dengan yang tersimpan.
    $stored = $userJavaHome
    if (-not $stored) { $stored = $machineJavaHome }
    if ($stored -and ((Get-FullPathSafe $stored) -ne (Get-FullPathSafe $javaHome))) {
        Add-Note "JAVA_HOME: nilai di terminal ini ('$javaHome') berbeda dengan yang tersimpan ('$stored'). Tutup terminal ini (dan VS Code bila terminalnya di VS Code), lalu buka terminal baru."
    }
}

# java di PATH
$javaPathExe = Find-App 'java'
$javaPathMajor = $null
if (-not $javaPathExe) {
    Add-Result -Check 'java di PATH' -Found '' -Minimum "$($Min.Java)" -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    if ($javaReq) { Add-Note 'java: tidak ditemukan di PATH. Tambahkan %JAVA_HOME%\bin ke PATH user.' }
} else {
    $r = Invoke-Tool -Path $javaPathExe -Arguments @('-version') -TimeoutSec 30
    if ($r) { $javaPathMajor = Get-JavaMajor $r.Output }
    if (-not $javaPathMajor) {
        Add-Result -Check 'java di PATH' -Found '(tak terbaca)' -Minimum "$($Min.Java)" -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    } else {
        $st = 'OK'
        if ($javaPathMajor -lt $Min.Java) { $st = 'PERLU UPDATE' }
        Add-Result -Check 'java di PATH' -Found "Java $javaPathMajor" -Minimum "$($Min.Java)" -Status $st -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    }

    # Konsistensi dengan JAVA_HOME
    if ($javaHomeExe) {
        $samePath = ((Get-FullPathSafe $javaPathExe) -eq (Get-FullPathSafe $javaHomeExe))
        if (-not $samePath) {
            $sameMajor = ($javaPathMajor -and $javaHomeMajor -and ($javaPathMajor -eq $javaHomeMajor))
            if ($sameMajor) {
                Add-Result -Check 'java == JAVA_HOME' -Found 'beda folder' -Minimum '' -Status 'PERINGATAN' -Wajib $false -Fase 'Fase 0' -Tracks @('S')
                Add-Note "PERINGATAN java: 'java' di PATH ($javaPathExe) bukan dari JAVA_HOME ($javaHome), walau major version sama."
            } else {
                Add-Result -Check 'java == JAVA_HOME' -Found 'TIDAK KONSISTEN' -Minimum '' -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
                if ($javaReq) {
                    Add-Note "PERINGATAN java: 'java' di PATH = Java $javaPathMajor ($javaPathExe), sedangkan JAVA_HOME = Java $javaHomeMajor."
                }
            }
        } else {
            Add-Result -Check 'java == JAVA_HOME' -Found 'konsisten' -Minimum '' -Status 'OK' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        }
    }

    # Deteksi folder launcher Oracle yang sering mendahului PATH user.
    $allJava = @(Get-Command -Name 'java' -CommandType Application -All -ErrorAction SilentlyContinue |
            ForEach-Object { $_.Source })
    $oracleLauncher = $allJava | Where-Object { $_ -match '\\Oracle\\Java\\java(8)?path' } | Select-Object -First 1
    if ($oracleLauncher -and $javaReq) {
        $first = $allJava | Select-Object -First 1
        $launcherDir = Get-FullPathSafe (Split-Path -Parent $oracleLauncher)
        $machineDirs = @(([Environment]::GetEnvironmentVariable('Path', 'Machine') -split ';') |
                Where-Object { $_ } |
                ForEach-Object { Get-FullPathSafe ([Environment]::ExpandEnvironmentVariables($_)) })
        $scopeText = 'PATH'
        if ($machineDirs -contains $launcherDir) { $scopeText = 'PATH sistem (Machine), yang selalu dibaca sebelum PATH user' }
        if ($first -eq $oracleLauncher) {
            Add-Note "java: '$oracleLauncher' ada di $scopeText dan menjadi 'java' pertama. Ini penyebab umum 'java' tetap versi lama. Lihat SETUP.md (jebakan Oracle javapath)."
        } else {
            Add-Note "java: launcher Oracle '$oracleLauncher' masih ada di PATH (saat ini tidak di urutan pertama)."
        }
    }
}

# Bila JAVA_HOME / java belum 25, cari JDK 25+ yang mungkin sudah terpasang (hanya membaca folder).
if ($javaReq -and ((-not $javaHomeMajor) -or ($javaHomeMajor -lt $Min.Java) -or (-not $javaPathMajor) -or ($javaPathMajor -lt $Min.Java))) {
    $roots = @(
        (Join-Path $env:USERPROFILE '.jdks'),
        (Join-Path $env:ProgramFiles 'Eclipse Adoptium'),
        (Join-Path $env:ProgramFiles 'Java'),
        (Join-Path $env:ProgramFiles 'Microsoft'),
        (Join-Path $env:ProgramFiles 'Amazon Corretto'),
        (Join-Path $env:ProgramFiles 'Zulu')
    )
    $candidates = @()
    foreach ($root in $roots) {
        if (-not (Test-Path -LiteralPath $root)) { continue }
        foreach ($dir in (Get-ChildItem -LiteralPath $root -Directory -ErrorAction SilentlyContinue)) {
            $release = Join-Path $dir.FullName 'release'
            $javac = Join-Path $dir.FullName 'bin\javac.exe'
            if (-not (Test-Path -LiteralPath $release) -or -not (Test-Path -LiteralPath $javac)) { continue }
            $content = Get-Content -LiteralPath $release -ErrorAction SilentlyContinue | Out-String
            $m = [regex]::Match($content, 'JAVA_VERSION="(\d+)')
            if ($m.Success -and ([int]$m.Groups[1].Value -ge $Min.Java)) { $candidates += ("{0} (Java {1})" -f $dir.FullName, $m.Groups[1].Value) }
        }
    }
    if ($candidates.Count -gt 0) {
        Add-Note ("JDK {0}+ sudah ada di disk: {1}. Arahkan JAVA_HOME ke JDK 25 (LTS) di antaranya (lihat SETUP.md)." -f $Min.Java, ($candidates -join '; '))
    } else {
        Add-Note ("JDK {0}+ tidak ditemukan di lokasi umum. Pasang: winget install -e --id EclipseAdoptium.Temurin.25.JDK" -f $Min.Java)
    }
}

# javac di PATH
$javacExe = Find-App 'javac'
if ($javacExe) {
    $r = Invoke-Tool -Path $javacExe -Arguments @('-version') -TimeoutSec 30
    $javacVer = $null
    if ($r) { $javacVer = Get-VersionText -Text $r.Output -Pattern 'javac\s+(\d+(\.\d+)*)' }
    if ($javacVer) {
        $javacMajor = [int](($javacVer -split '\.')[0])
        if ($javacMajor -eq 1) { $javacMajor = [int](($javacVer -split '\.')[1]) }
        $st = 'OK'
        if ($javacMajor -lt $Min.Java) { $st = 'PERLU UPDATE' }
        Add-Result -Check 'javac di PATH' -Found "javac $javacMajor" -Minimum "$($Min.Java)" -Status $st -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        if ($javaPathMajor -and $javacMajor -ne $javaPathMajor -and $javaReq) {
            Add-Note "PERINGATAN javac: javac ($javacMajor) dan java ($javaPathMajor) berasal dari JDK berbeda."
        }
    } else {
        Add-Result -Check 'javac di PATH' -Found '(tak terbaca)' -Minimum "$($Min.Java)" -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    }
} else {
    Add-Result -Check 'javac di PATH' -Found '' -Minimum "$($Min.Java)" -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    if ($javaReq) { Add-Note 'javac: tidak ditemukan di PATH. Kemungkinan yang terpasang hanya JRE, atau %JAVA_HOME%\bin belum ada di PATH.' }
}

# Maven
$mvn = Invoke-Tool -Name 'mvn' -Arguments @('-v') -TimeoutSec 60
if ($null -eq $mvn) {
    Add-Result -Check 'Maven (mvn)' -Found '' -Minimum $Min.Maven -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    Add-Result -Check 'Java yang dipakai mvn' -Found '' -Minimum "$($Min.Java)" -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    if ($javaReq) { Add-Note 'Maven: "mvn" tidak ditemukan. Project materi membawa Maven Wrapper (mvnw.cmd), tetapi mvn global tetap dipakai di modul awal. Lihat SETUP.md.' }
} else {
    $mvnVer = Get-VersionText -Text $mvn.Output -Pattern 'Apache Maven\s+(\d+(\.\d+)+)'
    $mvnJava = Get-VersionText -Text $mvn.Output -Pattern 'Java version:\s*(\d+(\.\d+)*)'
    if ($mvnVer) {
        $st = 'OK'
        if (-not (Test-MinVersion -Found $mvnVer -Minimum $Min.Maven)) { $st = 'PERLU UPDATE' }
        Add-Result -Check 'Maven (mvn)' -Found $mvnVer -Minimum $Min.Maven -Status $st -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    } else {
        Add-Result -Check 'Maven (mvn)' -Found '(gagal jalan)' -Minimum $Min.Maven -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        if ($javaReq) { Add-Note 'Maven: "mvn -v" gagal. Biasanya karena JAVA_HOME salah atau tidak di-set.' }
    }
    if ($mvnJava) {
        $mj = [int](($mvnJava -split '\.')[0])
        if ($mj -eq 1) { $mj = [int](($mvnJava -split '\.')[1]) }
        $st = 'OK'
        if ($mj -lt $Min.Java) { $st = 'PERLU UPDATE' }
        Add-Result -Check 'Java yang dipakai mvn' -Found "Java $mj" -Minimum "$($Min.Java)" -Status $st -Wajib $true -Fase 'Fase 0' -Tracks @('S')
        if ($st -ne 'OK' -and $javaReq) { Add-Note "Maven: mvn memakai Java $mj. mvn mengikuti JAVA_HOME, jadi perbaiki JAVA_HOME ke JDK 25." }
    } else {
        Add-Result -Check 'Java yang dipakai mvn' -Found '(tak terbaca)' -Minimum "$($Min.Java)" -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('S')
    }
}

# ---------------------------------------------------------------------------
# Node.js dan pnpm
# ---------------------------------------------------------------------------
$node = Invoke-Tool -Name 'node' -Arguments @('--version') -TimeoutSec 30
if ($null -eq $node) {
    Add-Result -Check 'Node.js' -Found '' -Minimum "$($Min.Node)" -Status 'TIDAK ADA' -Wajib $true -Fase 'Fase 0' -Tracks @('N')
    if (Test-IsRequired -Wajib $true -Tracks @('N')) { Add-Note 'Node.js: tidak ditemukan. Pasang lewat nvm-windows lalu "nvm install 26" dan "nvm use 26".' }
} else {
    $nodeVer = Get-VersionText -Text $node.Output -Pattern 'v?(\d+\.\d+\.\d+)'
    if (-not $nodeVer) {
        Add-Result -Check 'Node.js' -Found '(tak terbaca)' -Minimum "$($Min.Node)" -Status 'GAGAL' -Wajib $true -Fase 'Fase 0' -Tracks @('N')
    } else {
        $major = [int](($nodeVer -split '\.')[0])
        if ($major -lt $Min.Node) {
            Add-Result -Check 'Node.js' -Found $nodeVer -Minimum "$($Min.Node)" -Status 'PERLU UPDATE' -Wajib $true -Fase 'Fase 0' -Tracks @('N')
            if (Test-IsRequired -Wajib $true -Tracks @('N')) { Add-Note "Node.js: versi $nodeVer. Materi memakai Node.js 26 LTS (nvm install 26; nvm use 26)." }
        } else {
            # Status LTS dibaca langsung dari runtime (process.release.lts), bukan dari
            # ganjil/genapnya angka versi: mulai Node.js 27 setiap major menjadi LTS
            # pada Oktober setelah rilisnya. Nilainya nama kode LTS, atau 'undefined'.
            $lts = Invoke-Tool -Name 'node' -Arguments @('-p', 'process.release.lts') -TimeoutSec 30
            $ltsName = ''
            if ($null -ne $lts -and $lts.Output) { $ltsName = ([string]$lts.Output).Trim() }
            if ($ltsName -eq 'undefined') {
                Add-Result -Check 'Node.js' -Found "$nodeVer (Current)" -Minimum "$($Min.Node)" -Status 'PERINGATAN' -Wajib $true -Fase 'Fase 0' -Tracks @('N')
                Add-Note "PERINGATAN Node.js: $nodeVer belum berstatus LTS (masih Current). Materi memakai Node.js 26 LTS."
            } else {
                Add-Result -Check 'Node.js' -Found $nodeVer -Minimum "$($Min.Node)" -Status 'OK' -Wajib $true -Fase 'Fase 0' -Tracks @('N')
            }
        }
    }
}

Test-SimpleTool -Check 'pnpm' -Name 'pnpm' -Arguments @('--version') -Minimum $Min.Pnpm `
    -Wajib $true -Fase 'Fase 0' -Tracks @('N') -Hint 'Pasang: winget install -e --id pnpm.pnpm (lihat SETUP.md).'

# ---------------------------------------------------------------------------
# Tools fase lanjut (opsional saat ini)
# ---------------------------------------------------------------------------
if (-not $TanpaOpsional) {
    Test-SimpleTool -Check 'k6' -Name 'k6' -Arguments @('version') -Minimum $Min.K6 `
        -Wajib $false -Fase 'Fase 5' -Tracks $All -Pattern 'v?(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'kubectl' -Name 'kubectl' -Arguments @('version', '--client') -Minimum $Min.Kubectl `
        -Wajib $false -Fase 'Fase 6' -Tracks $All -Pattern 'Client Version:\s*v?(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'Helm' -Name 'helm' -Arguments @('version', '--short') -Minimum $Min.Helm `
        -Wajib $false -Fase 'Fase 6' -Tracks $All -Pattern 'v?(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'kind' -Name 'kind' -Arguments @('version') -Minimum $Min.Kind `
        -Wajib $false -Fase 'Fase 6' -Tracks $All -Pattern 'kind v?(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'Terraform' -Name 'terraform' -Arguments @('version') -Minimum $Min.Terraform `
        -Wajib $false -Fase 'Fase 6' -Tracks @('S', 'N') -Pattern 'Terraform v?(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'Azure CLI (az)' -Name 'az' -Arguments @('version', '--output', 'json') -Minimum $Min.Az `
        -Wajib $false -Fase 'Fase 6' -Tracks @('A') -Pattern '"azure-cli"\s*:\s*"(\d+\.\d+\.\d+)' -TimeoutSec 90
    Test-SimpleTool -Check 'Azure Dev CLI (azd)' -Name 'azd' -Arguments @('version') -Minimum $Min.Azd `
        -Wajib $false -Fase 'Fase 6' -Tracks @('A') -Pattern '(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'AWS CLI (aws)' -Name 'aws' -Arguments @('--version') -Minimum $Min.Aws `
        -Wajib $false -Fase 'Fase 6' -Tracks @('S') -Pattern 'aws-cli/(\d+\.\d+\.\d+)'
    Test-SimpleTool -Check 'Google Cloud CLI' -Name 'gcloud' -Arguments @('version') -Minimum $Min.Gcloud `
        -Wajib $false -Fase 'Fase 6' -Tracks @('N') -Pattern 'Google Cloud SDK\s+(\d+\.\d+\.\d+)' -TimeoutSec 90
    # Ollama: LLM lokal untuk modul 49 dan capstone M5 (ASP.NET Core, Spring Boot)
    Test-SimpleTool -Check 'Ollama' -Name 'ollama' -Arguments @('--version') -Minimum $Min.Ollama `
        -Wajib $false -Fase 'Fase 7' -Tracks @('A', 'S') -Pattern '(\d+\.\d+\.\d+)'
}

# ---------------------------------------------------------------------------
# Tabel hasil
# ---------------------------------------------------------------------------
$w = @{ Check = 24; Found = 17; Minimum = 9; Status = 13; Wajib = 6; Fase = 7; Track = 12 }
$header = (Format-Cell 'Pemeriksaan' $w.Check) + ' ' + (Format-Cell 'Terdeteksi' $w.Found) + ' ' +
    (Format-Cell 'Minimum' $w.Minimum) + ' ' + (Format-Cell 'Status' $w.Status) + ' ' +
    (Format-Cell 'Wajib' $w.Wajib) + ' ' + (Format-Cell 'Kapan' $w.Fase) + ' ' + 'Track'
Write-Host $header
Write-Host ('-' * ($header.Length + 6))

foreach ($r in $Results) {
    $wajibText = 'tidak'
    if ($r.Required) { $wajibText = 'ya' }
    $line = (Format-Cell $r.Check $w.Check) + ' ' + (Format-Cell $r.Found $w.Found) + ' ' +
        (Format-Cell $r.Minimum $w.Minimum) + ' '
    Write-Host $line -NoNewline

    $color = 'Gray'
    switch ($r.Status) {
        'OK' { $color = 'Green' }
        'PERINGATAN' { $color = 'Yellow' }
        'PERLU UPDATE' { if ($r.Required) { $color = 'Red' } else { $color = 'Yellow' } }
        'TIDAK ADA' { if ($r.Required) { $color = 'Red' } else { $color = 'DarkGray' } }
        'GAGAL' { if ($r.Required) { $color = 'Red' } else { $color = 'Yellow' } }
    }
    Write-Host (Format-Cell $r.Status $w.Status) -ForegroundColor $color -NoNewline
    Write-Host (' ' + (Format-Cell $wajibText $w.Wajib) + ' ' + (Format-Cell $r.Fase $w.Fase) + ' ' + $r.Track)
}

# ---------------------------------------------------------------------------
# Catatan dan ringkasan
# ---------------------------------------------------------------------------
if ($Notes.Count -gt 0) {
    Write-Host ''
    Write-Host 'Catatan:'
    foreach ($n in $Notes) { Write-Host ("  - " + $n) }
}

$failed = @($Results | Where-Object { $_.Required -and $_.Status -ne 'OK' -and $_.Status -ne 'PERINGATAN' })
$warned = @($Results | Where-Object { $_.Status -eq 'PERINGATAN' })
$optionalMissing = @($Results | Where-Object { -not $_.Required -and $_.Status -ne 'OK' -and $_.Status -ne 'PERINGATAN' })

Write-Host ''
Write-Host 'Keterangan "Kapan": fase penulisan materi di SILABUS.md (Fase 0-1 = sejak awal, Fase 5-6 = Bagian IV-V).'
Write-Host ''
if ($failed.Count -eq 0) {
    Write-Host ("HASIL: semua pemeriksaan wajib lulus ({0} peringatan, {1} pemeriksaan non-wajib belum siap)." -f $warned.Count, $optionalMissing.Count) -ForegroundColor Green
    exit 0
} else {
    Write-Host ("HASIL: {0} pemeriksaan wajib belum lulus: {1}" -f $failed.Count, (($failed | ForEach-Object { $_.Check }) -join ', ')) -ForegroundColor Red
    Write-Host 'Perbaiki sesuai catatan di atas dan SETUP.md, lalu buka terminal baru dan jalankan skrip ini lagi.'
    exit 1
}
