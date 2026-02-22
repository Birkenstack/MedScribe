# Setup Android SDK and Pixel 7 (API 34) system image + AVD
# Run from PowerShell: .\scripts\setup_pixel7_sdk.ps1
# Requires: ~500 MB disk, internet. Run once and wait for download.

$ErrorActionPreference = "Stop"
$sdkRoot = "$env:LOCALAPPDATA\Android\Sdk"
$zipPath = "$PSScriptRoot\..\android-cmdline-tools.zip"
$cmdlineUrl = "https://dl.google.com/android/repository/commandlinetools-win-14742923_latest.zip"

Write-Host "Android SDK root: $sdkRoot"
New-Item -ItemType Directory -Force -Path $sdkRoot | Out-Null

# 1) Download command-line tools (~150 MB)
if (-not (Test-Path $zipPath) -or (Get-Item $zipPath).Length -lt 140000000) {
    Write-Host "Downloading Android command-line tools (~150 MB)..."
    Invoke-WebRequest -Uri $cmdlineUrl -OutFile $zipPath -UseBasicParsing
}
$sizeMB = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
Write-Host "Downloaded $sizeMB MB"

# 2) Unzip to cmdline-tools/latest (required structure for sdkmanager)
# Zip contains top-level "tools" folder (bin, lib, etc.) -> must go to cmdline-tools/latest
$cmdlineDir = "$sdkRoot\cmdline-tools"
$extractTemp = "$env:TEMP\android-cmdline-extract"
if (Test-Path $extractTemp) { Remove-Item $extractTemp -Recurse -Force }
Expand-Archive -Path $zipPath -DestinationPath $extractTemp -Force
New-Item -ItemType Directory -Force -Path "$cmdlineDir\latest" | Out-Null
if (Test-Path "$extractTemp\tools") {
    Copy-Item -Path "$extractTemp\tools\*" -Destination "$cmdlineDir\latest" -Recurse -Force
} elseif (Test-Path "$extractTemp\cmdline-tools") {
    $inner = Get-ChildItem "$extractTemp\cmdline-tools" -Directory | Select-Object -First 1
    if ($inner) { Copy-Item -Path "$($inner.FullName)\*" -Destination "$cmdlineDir\latest" -Recurse -Force }
    else { Copy-Item -Path "$extractTemp\cmdline-tools\*" -Destination "$cmdlineDir\latest" -Recurse -Force }
} else {
    Get-ChildItem $extractTemp -Directory | Select-Object -First 1 | ForEach-Object { Copy-Item -Path "$($_.FullName)\*" -Destination "$cmdlineDir\latest" -Recurse -Force }
}
Remove-Item $extractTemp -Recurse -Force -ErrorAction SilentlyContinue

$sdkmanager = "$sdkRoot\cmdline-tools\latest\bin\sdkmanager.bat"
if (-not (Test-Path $sdkmanager)) {
    Write-Host "Could not find sdkmanager at $sdkmanager. Check extraction."
    exit 1
}

# 3) Accept licenses and install packages
$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
Write-Host "Installing platform-tools, emulator, platform android-34, and Pixel 7 system image..."
$packages = "platform-tools", "emulator", "platforms;android-34", "system-images;android-34;google_apis;x86_64"
"y`n" * 10 | & $sdkmanager --sdk_root=$sdkRoot --install @packages 2>&1 | Out-Null
& $sdkmanager --sdk_root=$sdkRoot @packages

# 4) Create Pixel 7 AVD (device id pixel_7 = Pixel 7 hardware profile)
$avdmanager = "$sdkRoot\cmdline-tools\latest\bin\avdmanager.bat"
$avdName = "Pixel_7_API_34"
Write-Host "Creating AVD: $avdName (device: pixel_7)..."
$inputNo = "no`n"
$inputNo | & $avdmanager --sdk_root=$sdkRoot create avd -n $avdName -k "system-images;android-34;google_apis;x86_64" -d "pixel_7" -f 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "Trying generic device (pixel) if pixel_7 not found..."
    $inputNo | & $avdmanager --sdk_root=$sdkRoot create avd -n $avdName -k "system-images;android-34;google_apis;x86_64" -d "pixel" -f 2>&1
}

Write-Host ""
Write-Host "Done. Add to your environment: ANDROID_HOME = $sdkRoot"
Write-Host "Start Pixel 7 emulator: $sdkRoot\emulator\emulator.exe -avd $avdName"
Write-Host "Or in Cursor/VS Code: run Flutter/Android and select $avdName"
