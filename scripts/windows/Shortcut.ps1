# Run from the generated Windows preview folder to install its shortcut.
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
$target = Join-Path $PSScriptRoot 'Play.cmd'
$player = Join-Path $PSScriptRoot 'SpellscapePlayer.exe'
$game = Join-Path $PSScriptRoot 'app\threert-hybrid.exe'
foreach ($file in $target,$player,$game) {
    if (!(Test-Path -LiteralPath $file)) { throw "Missing $file" }
}
$link = Join-Path $desktop 'SpellscapeRT 1.1 - ThreeRT.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
if ((Test-Path $link) -and $shortcut.TargetPath -ne $target) {
    throw 'An unrelated shortcut already uses this name.'
}
$shortcut.TargetPath = $target
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.WindowStyle = 7
$icon = Join-Path $PSScriptRoot 'app\ThreeRT.ico'
if (Test-Path $icon) { $shortcut.IconLocation = $icon + ',0' }
$shortcut.Description = 'SpellscapeRT 1.1 | Shift+J - Spell reel, M - Music, N - Effects'
$shortcut.Save()
if ($shell.CreateShortcut($link).TargetPath -ne $target) { throw 'Shortcut verification failed.' }
Write-Output $link
