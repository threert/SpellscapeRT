@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -NonInteractive -Command "$r=(Get-Location).Path; $e=Join-Path $r 'app\threert-hybrid.exe'; $p=Get-Process -Name 'threert-hybrid' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $e -and $_.SessionId -eq (Get-Process -Id $PID).SessionId} | Select-Object -First 1; if($p){(New-Object -ComObject WScript.Shell).AppActivate($p.Id) | Out-Null}else{Start-Process -FilePath (Join-Path $r 'SpellscapePlayer.exe') -WorkingDirectory $r}"
