# Create startup shortcut for YouTube Autoplay Blocker notification server

$WshShell = New-Object -ComObject WScript.Shell
$StartupFolder = [Environment]::GetFolderPath('Startup')
$ShortcutPath = Join-Path $StartupFolder "YouTube Autoplay Blocker.lnk"

$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "C:\_CODE\youtube-autoplay-blocker\Start-NotificationServer.bat"
$Shortcut.WorkingDirectory = "C:\_CODE\youtube-autoplay-blocker"
$Shortcut.Description = "YouTube Autoplay Blocker Notification Server"
$Shortcut.WindowStyle = 7  # Minimized
$Shortcut.Save()

Write-Host ""
Write-Host "Startup shortcut created successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "Location: $ShortcutPath" -ForegroundColor Cyan
Write-Host ""
Write-Host "The notification server will now start automatically when you log in."
