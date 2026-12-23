# Keel installer for Windows (runs from source; no Git or GitHub account needed).
# Downloads a tagged release as a zip from GitHub, installs npm packages and the
# Electron runtime, then creates Desktop and Start menu shortcuts.
#
# Kept ASCII-only on purpose: Windows PowerShell 5.1 reads BOM-less scripts with the
# system code page, so non-ASCII text would be garbled. See docs/install.md (Chinese).
#
# Usage (PowerShell):
#   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/BowenShiau/keel/main/scripts/install.ps1))) -Ref v0.3.1
# or, after downloading this file:
#   powershell -ExecutionPolicy Bypass -File install.ps1 [-Ref v0.3.1] [-InstallDir <path>] [-NoShortcut]
# -Ref picks the version to install (any tag from v0.2.0 on), whichever copy of this script you run.
# Its default is the latest release; update it on every release (see CLAUDE.md).
#
# Re-running it updates Keel in place. Your data is not touched: projects.json lives in
# %APPDATA%\keel, and Task files live in your own project folders.

param(
  [string]$Ref = 'v0.3.1',
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\Keel'),
  [switch]$NoShortcut
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'  # Invoke-WebRequest is very slow with the progress bar on 5.1
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$Repo = 'BowenShiau/keel'

function Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Fail($msg) { Write-Host "ERROR: $msg" -ForegroundColor Red; exit 1 }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

# 1. Requirements
Step 'Checking requirements'
if (-not (Has 'node') -or -not (Has 'npm')) {
  Fail 'Node.js (with npm) was not found. Install it first: winget install --id OpenJS.NodeJS.LTS -e   then open a NEW PowerShell window and run this installer again.'
}
Write-Host "    Node.js $(node --version)"
if (Has 'claude') {
  Write-Host "    Claude Code $((claude --version) -join ' ')"
} else {
  Write-Host '    WARNING: Claude Code (claude) was not found. Keel needs it to run sessions:' -ForegroundColor Yellow
  Write-Host '             winget install --id Anthropic.ClaudeCode -e   then run "claude" once to log in.' -ForegroundColor Yellow
}
if (-not (Has 'code')) {
  Write-Host '    Note: VS Code (code) was not found. Only the "Open File" button needs it.' -ForegroundColor DarkGray
}
if (Get-Process -Name electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$InstallDir*" }) {
  Fail "Keel is running from $InstallDir. Close Keel first, then run this installer again."
}

# 2. Download and extract the source for $Ref (a tag such as v0.2.0, or a branch)
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("keel-install-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  $kind = if ($Ref -match '^v\d') { 'tags' } else { 'heads' }
  $url = "https://github.com/$Repo/archive/refs/$kind/$Ref.zip"
  Step "Downloading $url"
  $zip = Join-Path $tmp 'keel.zip'
  try { Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing }
  catch { Fail "Download failed ($($_.Exception.Message)). Check the version name and your network." }
  Expand-Archive -Path $zip -DestinationPath $tmp
  $src = Get-ChildItem $tmp -Directory | Select-Object -First 1
  if (-not $src -or -not (Test-Path (Join-Path $src.FullName 'package.json'))) { Fail 'The downloaded archive does not look like Keel.' }

  # 3. Replace the install folder (only Keel's own files live there)
  Step "Installing to $InstallDir"
  if (Test-Path $InstallDir) {
    if (-not (Test-Path (Join-Path $InstallDir 'package.json'))) {
      Fail "$InstallDir exists but is not a Keel folder. Choose another -InstallDir."
    }
    Remove-Item -Recurse -Force $InstallDir
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $InstallDir) | Out-Null
  Move-Item -Path $src.FullName -Destination $InstallDir
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

# 4. npm packages and the Electron runtime (npm install does not download Electron itself; see docs/setup.md)
Push-Location $InstallDir
try {
  Step 'Installing npm packages (this can take a few minutes)'
  npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Fail 'npm install failed. See the messages above.' }
  Step 'Downloading the Electron runtime'
  node node_modules/electron/install.js
  if ($LASTEXITCODE -ne 0) { Fail 'Electron download failed. See the messages above.' }
} finally {
  Pop-Location
}
$exe = Join-Path $InstallDir 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $exe)) { Fail "Electron was not found at $exe." }

# 5. Shortcuts: Desktop and Start menu
if (-not $NoShortcut) {
  Step 'Creating shortcuts'
  $shell = New-Object -ComObject WScript.Shell
  $targets = @(
    (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Keel.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'Keel.lnk')
  )
  foreach ($lnk in $targets) {
    $s = $shell.CreateShortcut($lnk)
    $s.TargetPath = $exe
    $s.Arguments = "`"$InstallDir`""
    $s.WorkingDirectory = $InstallDir
    $s.Description = 'Keel'
    $s.Save()
    Write-Host "    $lnk"
  }
}

$version = (Get-Content (Join-Path $InstallDir 'package.json') -Raw | ConvertFrom-Json).version
Write-Host ''
Write-Host "Keel $version is installed." -ForegroundColor Green
Write-Host "Start it from the Keel shortcut, or run: & `"$exe`" `"$InstallDir`""
