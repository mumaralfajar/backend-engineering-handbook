# Fungsi bantu untuk buat-latihan.ps1, periksa-latihan.ps1, dan skrip solusi.
# Hanya memakai ASCII supaya terbaca sama di Windows PowerShell 5.1 dan PowerShell 7.

$ErrorActionPreference = 'Stop'

# Menjalankan git dan berhenti bila git gagal.
function Invoke-Git {
    $hadEditor = Test-Path Env:GIT_EDITOR
    $oldEditor = $env:GIT_EDITOR
    try {
        # Pastikan GIT_EDITOR dari shell induk (mis. GIT_EDITOR=false) tidak mengalahkan core.editor lokal.
        $env:GIT_EDITOR = 'true'
        & git @args
        if ($LASTEXITCODE -ne 0) {
            throw "Perintah gagal (exit $LASTEXITCODE): git $($args -join ' ')"
        }
    }
    finally {
        if ($hadEditor) {
            $env:GIT_EDITOR = $oldEditor
        }
        else {
            Remove-Item Env:GIT_EDITOR -ErrorAction SilentlyContinue
        }
    }
}

# Menulis file UTF-8 tanpa BOM. Default line ending LF.
function Write-TextFile {
    param(
        [string]$Path,
        [string[]]$Lines,
        [string]$Eol = "`n"
    )
    $text = ($Lines -join $Eol) + $Eol
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $text, $encoding)
}

# Semua pengaturan ditulis ke .git/config milik repository latihan (--local).
# Config global dan system Anda tidak disentuh.
function Set-LatihanConfig {
    param([string]$Repo, [string]$Name = 'Budi Santoso', [string]$Email = 'budi.santoso@example.com')

    $settings = [ordered]@{
        'user.name'           = $Name
        'user.email'          = $Email
        'core.autocrlf'       = 'false'
        'core.eol'            = 'lf'
        'core.safecrlf'       = 'false'
        'core.editor'         = 'true'
        'core.hooksPath'      = '.git/hooks'
        'commit.gpgsign'      = 'false'
        'tag.gpgsign'         = 'false'
        'merge.ff'            = 'true'
        'merge.conflictstyle' = 'merge'
        'pull.rebase'         = 'false'
        'rebase.autosquash'   = 'false'
        'rerere.enabled'      = 'false'
    }
    foreach ($key in $settings.Keys) {
        Invoke-Git -C $Repo config --local $key $settings[$key]
    }
}

# Commit dengan tanggal tetap, sehingga hash-nya sama di komputer mana pun.
function New-FixedCommit {
    param([string]$Repo, [string]$Message, [string]$Date)

    $oldAuthor = $env:GIT_AUTHOR_DATE
    $oldCommitter = $env:GIT_COMMITTER_DATE
    try {
        $env:GIT_AUTHOR_DATE = $Date
        $env:GIT_COMMITTER_DATE = $Date
        Invoke-Git -C $Repo add -A
        Invoke-Git -C $Repo commit -q -m $Message
    }
    finally {
        $env:GIT_AUTHOR_DATE = $oldAuthor
        $env:GIT_COMMITTER_DATE = $oldCommitter
    }
}

function Get-DefaultLatihanRoot {
    return (Join-Path ([System.IO.Path]::GetTempPath()) 'belajar-git-f03')
}
