<#
.SYNOPSIS
  Membuat repository Git latihan untuk modul F03 di folder sementara.
.EXAMPLE
  .\buat-latihan.ps1 -Skenario dasar
.EXAMPLE
  .\buat-latihan.ps1 -Skenario konflik -Root D:\latihan-git
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('dasar', 'cabang', 'konflik', 'eol', 'remote', 'review')]
    [string]$Skenario,

    [string]$Root
)

. (Join-Path $PSScriptRoot 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }
$Root = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Root)

# Pengaman: jangan membuat repository di dalam repository lain atau di folder materi.
$cursor = $Root
while ($cursor) {
    if ((Test-Path (Join-Path $cursor '.git')) -or (Test-Path (Join-Path $cursor 'PANDUAN-PENULISAN.md'))) {
        throw "Folder '$Root' berada di dalam repository atau folder materi. Pilih folder lain."
    }
    $cursor = Split-Path $cursor -Parent
}

$base = Join-Path $Root $Skenario
$marker = Join-Path $base '.belajar-f03'

# Windows tidak bisa menghapus folder yang sedang menjadi lokasi terminal.
$here = (Get-Location).ProviderPath + [System.IO.Path]::DirectorySeparatorChar
if ($here.StartsWith($base + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Terminal Anda sedang berada di dalam '$base'. Pindah dulu (misalnya: cd `$HOME), lalu jalankan lagi."
}

# Folder lama hanya dihapus bila memang dibuat oleh skrip ini (ada file penanda).
if (Test-Path $base) {
    if (-not (Test-Path $marker)) {
        throw "Folder '$base' sudah ada dan bukan buatan skrip ini. Skrip tidak akan menghapusnya."
    }
    Remove-Item -Recurse -Force $base
}
New-Item -ItemType Directory -Force $base | Out-Null
Write-TextFile -Path $marker -Lines @('Dibuat oleh buat-latihan.ps1. Aman dihapus.')

$repo = Join-Path $base 'repo'
Invoke-Git init -q -b main $repo
Set-LatihanConfig -Repo $repo

$templat = Join-Path $PSScriptRoot 'templat'
function Copy-Templat {
    param([string]$Source, [string]$Target)
    $lines = Get-Content (Join-Path $templat $Source)
    Write-TextFile -Path (Join-Path $repo $Target) -Lines $lines
}

function Set-RepoFile {
    param([string]$Name, [string[]]$Lines, [string]$Eol = "`n")
    Write-TextFile -Path (Join-Path $repo $Name) -Lines $Lines -Eol $Eol
}

$menuAwal = @('Kopi susu;18000', 'Teh manis;8000', 'Roti bakar;15000')

if ($Skenario -eq 'eol') {
    # Repository lama tanpa .gitattributes: file CRLF ikut tersimpan di riwayat.
    Set-RepoFile 'README.md' @('# Warung Contoh') "`r`n"
    Set-RepoFile 'menu.txt' $menuAwal "`r`n"
    Set-RepoFile 'jalankan.sh' @('#!/bin/sh', 'cat menu.txt') "`r`n"
    New-FixedCommit $repo 'chore: impor file dari laptop Windows' '2026-01-05T09:00:00+07:00'
}
else {
    Set-RepoFile 'README.md' @('# Warung Contoh', '', 'Daftar menu untuk latihan Git.')
    Set-RepoFile 'menu.txt' $menuAwal
    Copy-Templat 'gitignore.txt' '.gitignore'
    Copy-Templat 'gitattributes.txt' '.gitattributes'
    New-FixedCommit $repo 'chore: inisialisasi daftar menu' '2026-01-05T09:00:00+07:00'

    Set-RepoFile 'menu.txt' ($menuAwal + 'Pisang goreng;12000')
    New-FixedCommit $repo 'feat(menu): tambah pisang goreng' '2026-01-05T10:00:00+07:00'
}

$menu = $menuAwal + 'Pisang goreng;12000'

switch ($Skenario) {
    'dasar' {
        # Perubahan yang belum di-commit: dua urusan berbeda plus satu file rahasia.
        Set-RepoFile 'menu.txt' (@('Kopi susu;19000') + $menu[1..3])
        Set-RepoFile 'jam-buka.txt' @('Senin-Sabtu 07.00-21.00')
        Set-RepoFile '.env' @('DB_PASSWORD=ganti-dengan-secret-anda')
    }
    'cabang' {
        Invoke-Git -C $repo switch -q -c feature/diskon
        Set-RepoFile 'diskon.txt' @('PELAJAR;10')
        New-FixedCommit $repo 'feat(diskon): tambah diskon pelajar' '2026-01-06T09:00:00+07:00'
        Set-RepoFile 'diskon.txt' @('PELAJAR;10', 'LANSIA;15')
        New-FixedCommit $repo 'feat(diskon): tambah diskon lansia' '2026-01-06T10:00:00+07:00'

        Invoke-Git -C $repo switch -q main
        Set-RepoFile 'README.md' @('# Warung Contoh', '', 'Daftar menu untuk latihan Git.', '', 'Buka setiap hari kerja.')
        New-FixedCommit $repo 'docs: tambah info hari buka' '2026-01-06T11:00:00+07:00'
    }
    'konflik' {
        Invoke-Git -C $repo switch -q -c feature/harga-baru
        Set-RepoFile 'menu.txt' (@('Kopi susu;20000') + $menu[1..3])
        New-FixedCommit $repo 'feat(menu): naikkan harga kopi susu' '2026-01-06T09:00:00+07:00'

        Invoke-Git -C $repo switch -q main
        Set-RepoFile 'menu.txt' (@('Kopi susu gula aren;18000') + $menu[1..3])
        New-FixedCommit $repo 'feat(menu): ganti nama kopi susu' '2026-01-06T10:00:00+07:00'
    }
    'review' {
        Invoke-Git -C $repo switch -q -c feature/menu-baru
        Set-RepoFile 'menu.txt' (@('Kopi susu;1800') + $menu[1..3] + 'Es jeruk;10000' + 'Teh manis;9000')
        Set-RepoFile '.env' @('DB_PASSWORD=ganti-dengan-secret-anda')
        Invoke-Git -C $repo add -f .env
        New-FixedCommit $repo 'update' '2026-01-06T09:00:00+07:00'
        Invoke-Git -C $repo switch -q main
    }
    'remote' {
        # server.git berperan sebagai "GitHub": bare repository di folder lokal.
        $server = Join-Path $base 'server.git'
        Invoke-Git clone -q --bare $repo $server
        Invoke-Git -C $server config --local core.hooksPath hooks
        Remove-Item -Recurse -Force $repo

        $people = @(
            @{ Folder = 'andi'; Name = 'Andi Wijaya'; Email = 'andi@example.com' },
            @{ Folder = 'sari'; Name = 'Sari Lestari'; Email = 'sari@example.com' }
        )
        foreach ($person in $people) {
            $clone = Join-Path $base $person.Folder
            Invoke-Git clone -q -c core.autocrlf=false -c core.eol=lf $server $clone
            Set-LatihanConfig -Repo $clone -Name $person.Name -Email $person.Email
            # URL relatif supaya keluaran git push sama di komputer mana pun.
            Invoke-Git -C $clone remote set-url origin ../server.git
        }

        $andi = Join-Path $base 'andi'
        $sari = Join-Path $base 'sari'

        Write-TextFile -Path (Join-Path $sari 'jam-buka.txt') -Lines @('Senin-Sabtu 07.00-21.00')
        New-FixedCommit $sari 'docs: tambah jam buka' '2026-01-07T09:00:00+07:00'
        Invoke-Git -C $sari push -q origin main

        Write-TextFile -Path (Join-Path $andi 'diskon.txt') -Lines @('PELAJAR;10')
        New-FixedCommit $andi 'feat(diskon): tambah diskon pelajar' '2026-01-07T10:00:00+07:00'
    }
}

$location = if ($Skenario -eq 'remote') { $base } else { $repo }
Write-Host "Skenario '$Skenario' siap di: $location"
