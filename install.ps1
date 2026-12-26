# OVO Lab single-binary launcher installer (Windows PowerShell)
# Usage: irm https://roy-tong.github.io/ovo/install.ps1 | iex
$ErrorActionPreference = "Stop"

$OvoHome = if ($env:OVO_HOME) { $env:OVO_HOME } else { Join-Path $HOME ".ovo" }
$OvoBin = Join-Path $OvoHome "bin"
$Repo = if ($env:OVO_LAUNCHER_REPO) { $env:OVO_LAUNCHER_REPO } else { "roy-tong/ovo-lab" }
$Version = if ($env:OVO_LAUNCHER_VERSION) { $env:OVO_LAUNCHER_VERSION } else { "latest" }
$DryRun = $env:OVO_INSTALL_DRY_RUN -eq "1"

$Arch = switch ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLower()) {
  "arm64" { "aarch64" }
  "x64"   { "x86_64" }
  default { throw "Unsupported architecture: $_" }
}

$Target = "${Arch}-pc-windows-msvc"
$Asset = "ovo-${Target}.zip"
$BaseUrl = if ($Version -eq "latest") {
  "https://github.com/${Repo}/releases/latest/download"
} else {
  "https://github.com/${Repo}/releases/download/${Version}"
}

if ($DryRun) {
  Write-Output "DRY_RUN target=$Target asset=$Asset url=$BaseUrl/$Asset dest=$OvoBin\ovo.exe"
  exit 0
}

$Tmp = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ("ovo-" + [guid]::NewGuid().ToString("N")))
try {
  New-Item -ItemType Directory -Force -Path $OvoBin | Out-Null
  $ZipPath = Join-Path $Tmp.FullName $Asset
  $SumPath = Join-Path $Tmp.FullName "SHA256SUMS"
  Write-Host "Downloading $Asset..."
  Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/$Asset" -OutFile $ZipPath
  Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/SHA256SUMS" -OutFile $SumPath

  $ExpectedLine = Get-Content $SumPath | Where-Object { $_ -match "\s+\*?$([regex]::Escape($Asset))$" } | Select-Object -First 1
  if (-not $ExpectedLine) {
    throw "Checksum entry for $Asset not found in SHA256SUMS."
  }
  $Expected = ($ExpectedLine -split "\s+")[0].ToLower()
  $Actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
  if ($Actual -ne $Expected) {
    throw "SHA-256 mismatch (expected $Expected, got $Actual)."
  }

  Expand-Archive -Path $ZipPath -DestinationPath $Tmp.FullName -Force
  Copy-Item -Path (Join-Path $Tmp.FullName "ovo.exe") -Destination (Join-Path $OvoBin "ovo.exe") -Force

  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if ($UserPath -notlike "*$OvoBin*") {
    [Environment]::SetEnvironmentVariable("Path", "$OvoBin;$UserPath", "User")
  }

  & (Join-Path $OvoBin "ovo.exe") doctor --fix | Out-Null
  Write-Host "Installed OVO launcher to $OvoBin\ovo.exe"
  Write-Host "Next: ovo install all && ovo connect"
} finally {
  Remove-Item -Recurse -Force $Tmp.FullName -ErrorAction SilentlyContinue
}
