# YouTube Autoplay Blocker - Windows Notification Server
# This script runs a tiny HTTP server that receives notification requests
# and shows proper Windows toast notifications

Add-Type -AssemblyName System.Windows.Forms

$port = 9876
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

Write-Host ""
Write-Host "=======================================" -ForegroundColor Cyan
Write-Host " YouTube Autoplay Blocker" -ForegroundColor Cyan  
Write-Host " Notification Server" -ForegroundColor Cyan
Write-Host "=======================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Listening on port $port..." -ForegroundColor Green
Write-Host "Keep this window open for Windows notifications to work." -ForegroundColor Yellow
Write-Host "Press Ctrl+C to stop." -ForegroundColor Gray
Write-Host ""

try {
    $listener.Start()
    
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        # Add CORS headers
        $response.Headers.Add("Access-Control-Allow-Origin", "*")
        $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type")
        
        if ($request.HttpMethod -eq "OPTIONS") {
            $response.StatusCode = 200
            $response.Close()
            continue
        }
        
        if ($request.Url.AbsolutePath -eq "/notify") {
            # Read the request body
            $reader = New-Object System.IO.StreamReader($request.InputStream)
            $body = $reader.ReadToEnd()
            $reader.Close()
            
            try {
                $data = $body | ConvertFrom-Json
                $title = if ($data.title) { $data.title } else { "YouTube Autoplay Blocked" }
                $message = if ($data.message) { $data.message } else { "A video was stopped" }
                $url = if ($data.url) { $data.url } else { "Unknown URL" }
                
                # Extract video ID from URL for shorter display
                $videoId = ""
                if ($url -match "v=([a-zA-Z0-9_-]+)") {
                    $videoId = $matches[1]
                } elseif ($url -match "shorts/([a-zA-Z0-9_-]+)") {
                    $videoId = "short: " + $matches[1]
                }
                
                # Build notification text with title and video ID
                $notificationText = "$message"
                if ($videoId) {
                    $notificationText = "$message [$videoId]"
                }
                
                # Show Windows Toast Notification
                $balloon = New-Object System.Windows.Forms.NotifyIcon
                $balloon.Icon = [System.Drawing.SystemIcons]::Warning
                $balloon.BalloonTipIcon = [System.Windows.Forms.ToolTipIcon]::Warning
                $balloon.BalloonTipTitle = "YouTube Autoplay BLOCKED"
                $balloon.BalloonTipText = $notificationText
                $balloon.Visible = $true
                $balloon.ShowBalloonTip(10000)
                
                # Also play a sound
                [System.Media.SystemSounds]::Exclamation.Play()
                
                # Log to console with full details
                $timestamp = Get-Date -Format "HH:mm:ss"
                Write-Host ""
                Write-Host "[$timestamp] " -NoNewline -ForegroundColor Gray
                Write-Host "VIDEO BLOCKED!" -ForegroundColor Red
                Write-Host "  Title: " -NoNewline -ForegroundColor Cyan
                Write-Host $message -ForegroundColor White
                Write-Host "  URL:   " -NoNewline -ForegroundColor Cyan
                Write-Host $url -ForegroundColor Yellow
                Write-Host ""
                
                # Clean up after a delay (in background)
                Start-Job -ScriptBlock {
                    Start-Sleep -Seconds 15
                } | Out-Null
                
                $responseText = '{"success": true}'
                $response.StatusCode = 200
            }
            catch {
                $responseText = '{"success": false, "error": "' + $_.Exception.Message + '"}'
                $response.StatusCode = 500
            }
        }
        elseif ($request.Url.AbsolutePath -eq "/ping") {
            $responseText = '{"status": "ok"}'
            $response.StatusCode = 200
        }
        elseif ($request.Url.AbsolutePath -eq "/restart") {
            Write-Host ""
            Write-Host "Restart requested - restarting server..." -ForegroundColor Yellow
            $responseText = '{"status": "restarting"}'
            $response.StatusCode = 200
            
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($responseText)
            $response.ContentType = "application/json"
            $response.ContentLength64 = $buffer.Length
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            
            # Start new instance and exit
            Start-Process -FilePath "powershell" -ArgumentList "-ExecutionPolicy Bypass -File `"$PSScriptRoot\notification-server.ps1`""
            $listener.Stop()
            exit
        }
        else {
            $responseText = '{"error": "Not found"}'
            $response.StatusCode = 404
        }
        
        $buffer = [System.Text.Encoding]::UTF8.GetBytes($responseText)
        $response.ContentType = "application/json"
        $response.ContentLength64 = $buffer.Length
        $response.OutputStream.Write($buffer, 0, $buffer.Length)
        $response.Close()
    }
}
catch {
    Write-Host "Error: $_" -ForegroundColor Red
}
finally {
    $listener.Stop()
    Write-Host "Server stopped." -ForegroundColor Yellow
}
