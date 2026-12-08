<#
.SYNOPSIS
  Memeriksa hasil latihan 1-5 modul F03. Hanya membaca, tidak mengubah apa pun.
.EXAMPLE
  .\periksa-latihan.ps1 -Latihan 1
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateRange(1, 5)]
    [int]$Latihan,

    [string]$Root
)

. (Join-Path $PSScriptRoot 'lib.ps1')
if (-not $Root) { $Root = Get-DefaultLatihanRoot }

$script:failed = 0
function Test-Rule {
    param([string]$Label, [bool]$Ok)
    if ($Ok) { Write-Host "[ok]    $Label" }
    else {
        Write-Host "[gagal] $Label"
        $script:failed++
    }
}

function Get-GitLines {
    return @(Invoke-Git @args)
}

$scenario = @{ 1 = 'dasar'; 2 = 'konflik'; 3 = 'konflik'; 4 = 'eol'; 5 = 'remote' }[$Latihan]
$base = Join-Path $Root $scenario
$repo = if ($Latihan -eq 5) { Join-Path $base 'andi' } else { Join-Path $base 'repo' }
if (-not (Test-Path (Join-Path $repo '.git'))) {
    throw "Repository latihan belum ada. Jalankan: .\buat-latihan.ps1 -Skenario $scenario"
}

$status = Get-GitLines -C $repo status --porcelain
Test-Rule 'Working tree bersih (tidak ada perubahan yang belum di-commit)' ($status.Count -eq 0)

switch ($Latihan) {
    1 {
        $subjects = Get-GitLines -C $repo log --format=%s
        $tracked = Get-GitLines -C $repo ls-files
        Test-Rule 'Ada 2 commit baru (total 4)' ($subjects.Count -eq 4)
        Test-Rule 'menu.txt berisi harga 19000' ((Get-Content (Join-Path $repo 'menu.txt')) -contains 'Kopi susu;19000')
        Test-Rule 'jam-buka.txt sudah masuk repository' ($tracked -contains 'jam-buka.txt')
        Test-Rule '.env tidak masuk repository' ($tracked -notcontains '.env')

        $newCount = [Math]::Max($subjects.Count - 2, 0)
        $oneFileEach = $newCount -gt 0
        $conventional = $newCount -gt 0
        for ($i = 0; $i -lt $newCount; $i++) {
            $files = Get-GitLines -C $repo show --name-only --format= "HEAD~$i"
            if ($files.Count -ne 1) { $oneFileEach = $false }
            if ($subjects[$i] -notmatch '^(feat|fix|docs|chore|refactor|test)(\([a-z0-9-]+\))?!?: .+') { $conventional = $false }
        }
        Test-Rule 'Setiap commit baru hanya berisi satu urusan (satu file)' $oneFileEach
        Test-Rule 'Pesan commit baru mengikuti Conventional Commits' $conventional
    }
    { $_ -eq 2 -or $_ -eq 3 } {
        $branch = (Get-GitLines -C $repo branch --show-current) -join ''
        $menu = Get-Content (Join-Path $repo 'menu.txt')
        Test-Rule 'menu.txt berisi "Kopi susu gula aren;20000"' ($menu -contains 'Kopi susu gula aren;20000')
        Test-Rule 'menu.txt tidak lagi berisi penanda conflict' (@($menu -match '^(<<<<<<<|=======|>>>>>>>)').Count -eq 0)
        Test-Rule 'menu.txt tetap berisi 4 baris menu' (@($menu).Count -eq 4)

        $parents = ((Get-GitLines -C $repo rev-list --parents -n 1 HEAD) -join '').Split(' ').Count - 1
        if ($Latihan -eq 2) {
            Test-Rule 'Anda berada di branch main' ($branch -eq 'main')
            Test-Rule 'Commit terakhir adalah merge commit (2 parent)' ($parents -eq 2)
        }
        else {
            Test-Rule 'Anda berada di branch feature/harga-baru' ($branch -eq 'feature/harga-baru')
            $merges = Get-GitLines -C $repo log --merges --format=%h
            Test-Rule 'Riwayat lurus (tidak ada merge commit)' ($merges.Count -eq 0)
            $behind = (Get-GitLines -C $repo rev-list --count HEAD..main) -join ''
            $ahead = (Get-GitLines -C $repo rev-list --count main..HEAD) -join ''
            Test-Rule 'Branch berada tepat 1 commit di depan main' ($behind -eq '0' -and $ahead -eq '1')
        }
    }
    4 {
        $tracked = Get-GitLines -C $repo ls-files
        Test-Rule '.gitattributes sudah di-commit' ($tracked -contains '.gitattributes')
        $eol = Get-GitLines -C $repo ls-files --eol
        Test-Rule 'Tidak ada file CRLF di dalam repository (i/crlf)' (@($eol -match '^i/(crlf|mixed)').Count -eq 0)
        $sh = (Get-GitLines -C $repo check-attr eol jalankan.sh) -join ''
        Test-Rule 'jalankan.sh diwajibkan LF oleh .gitattributes' ($sh -match 'eol: lf$')
        $crInSh = [System.IO.File]::ReadAllText((Join-Path $repo 'jalankan.sh')).Contains("`r")
        Test-Rule 'jalankan.sh di working tree sudah LF' (-not $crInSh)
    }
    5 {
        $server = Join-Path $base 'server.git'
        $local = (Get-GitLines -C $repo rev-parse HEAD) -join ''
        $remote = (Get-GitLines -C $server rev-parse main) -join ''
        $subjects = Get-GitLines -C $server log --format=%s main
        Test-Rule 'main di server sama dengan main milik Andi' ($local -eq $remote)
        Test-Rule 'Commit Sari masih ada di server' ($subjects -contains 'docs: tambah jam buka')
        Test-Rule 'Commit Andi sudah ada di server' ($subjects -contains 'feat(diskon): tambah diskon pelajar')
        $merges = Get-GitLines -C $server log --merges --format=%h main
        Test-Rule 'Riwayat di server lurus (tidak ada merge commit)' ($merges.Count -eq 0)
    }
}

if ($script:failed -gt 0) {
    Write-Host "BELUM LULUS: $($script:failed) pemeriksaan gagal."
    exit 1
}
Write-Host 'LULUS'
exit 0
