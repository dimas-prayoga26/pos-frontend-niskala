# Starts the label printer bridge with Windows (a shortcut in this user's
# Startup folder) and starts it now when it is not running yet.
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$script = Join-Path $dir "label-printer.ps1"
$arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""

$shortcutPath = Join-Path ([Environment]::GetFolderPath("Startup")) "POS Label Printer.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "powershell.exe"
$shortcut.Arguments = $arguments
$shortcut.WindowStyle = 7
$shortcut.Description = "POS: stiker cup langsung ke printer label"
$shortcut.Save()
"Startup shortcut: $shortcutPath"

$running = Get-NetTCPConnection -LocalPort 9180 -State Listen -ErrorAction SilentlyContinue
if ($running) {
  "Already running on 127.0.0.1:9180"
} else {
  Start-Process powershell.exe -ArgumentList $arguments -WindowStyle Hidden
  "Started on 127.0.0.1:9180"
}
