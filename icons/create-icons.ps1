# PowerShell script to create simple icon PNGs for the extension
# Run this script in the icons folder

Add-Type -AssemblyName System.Drawing

function Create-Icon {
    param (
        [int]$Size,
        [string]$FileName
    )
    
    $bitmap = New-Object System.Drawing.Bitmap($Size, $Size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    
    # Background - red/pink gradient approximation
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(233, 69, 96))
    $graphics.FillRectangle($brush, 0, 0, $Size, $Size)
    
    # Pause bars (white)
    $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    
    $barWidth = [int]($Size * 0.16)
    $barHeight = [int]($Size * 0.44)
    $gap = [int]($Size * 0.12)
    $startX = [int](($Size - ($barWidth * 2 + $gap)) / 2)
    $startY = [int](($Size - $barHeight) / 2)
    
    # Left bar
    $graphics.FillRectangle($whiteBrush, $startX, $startY, $barWidth, $barHeight)
    
    # Right bar
    $graphics.FillRectangle($whiteBrush, $startX + $barWidth + $gap, $startY, $barWidth, $barHeight)
    
    # Save
    $scriptPath = Split-Path -Parent $MyInvocation.ScriptName
    if (-not $scriptPath) { $scriptPath = Get-Location }
    $fullPath = Join-Path $scriptPath $FileName
    $bitmap.Save($fullPath, [System.Drawing.Imaging.ImageFormat]::Png)
    
    # Cleanup
    $graphics.Dispose()
    $bitmap.Dispose()
    $brush.Dispose()
    $whiteBrush.Dispose()
    
    Write-Host "Created: $FileName ($Size x $Size)"
}

Write-Host "Creating extension icons..."
Write-Host ""

Create-Icon -Size 16 -FileName "icon16.png"
Create-Icon -Size 48 -FileName "icon48.png"
Create-Icon -Size 128 -FileName "icon128.png"

Write-Host ""
Write-Host "Done! Icons created in: $(Get-Location)"
