# Draws the FieldTrack app icons (blue tile, white map pin) into public\icons. No Node.js required.
#   powershell -ExecutionPolicy Bypass -File scripts\make-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path (Split-Path $PSScriptRoot -Parent) 'public\icons'
New-Item -ItemType Directory -Force $outDir | Out-Null
$brand = [System.Drawing.Color]::FromArgb(255, 29, 78, 216)

function New-RoundedRect([float]$X, [float]$Y, [float]$W, [float]$H, [float]$R) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $R * 2
  $p.AddArc($X, $Y, $d, $d, 180, 90)
  $p.AddArc($X + $W - $d, $Y, $d, $d, 270, 90)
  $p.AddArc($X + $W - $d, $Y + $H - $d, $d, $d, 0, 90)
  $p.AddArc($X, $Y + $H - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Save-Icon([int]$Size, [string]$Name, [double]$Pad, [bool]$Rounded, [bool]$Badge) {
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $blue = New-Object System.Drawing.SolidBrush $brand

  if (-not $Badge) {
    if ($Rounded) { $g.FillPath($blue, (New-RoundedRect 0 0 $Size $Size ($Size * 0.22))) }
    else { $g.FillRectangle($blue, 0, 0, $Size, $Size) }
  }

  # Pin: a circle of radius s with a point 2.75 s below its top.
  $inner = $Size * (1 - 2 * $Pad)
  $s = [float]($inner / 2.75)
  $cx = [float]($Size / 2)
  $top = [float](($Size - 2.75 * $s) / 2)
  $g.FillEllipse($white, $cx - $s, $top, 2 * $s, 2 * $s)
  $pts = [System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new($cx - 0.866 * $s, $top + 1.5 * $s),
    [System.Drawing.PointF]::new($cx + 0.866 * $s, $top + 1.5 * $s),
    [System.Drawing.PointF]::new($cx, $top + 2.75 * $s)
  )
  $g.FillPolygon($white, $pts)

  $r = [float](0.42 * $s)
  if ($Badge) {
    $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
    $hole = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::Transparent)
  } else {
    $hole = $blue
  }
  $g.FillEllipse($hole, $cx - $r, $top + $s - $r, 2 * $r, 2 * $r)

  $bmp.Save((Join-Path $outDir $Name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

Save-Icon 192 'icon-192.png' 0.2 $true $false
Save-Icon 512 'icon-512.png' 0.2 $true $false
Save-Icon 512 'icon-512-maskable.png' 0.3 $false $false  # full bleed; pin stays inside the safe zone
Save-Icon 180 'apple-touch-icon.png' 0.2 $false $false   # iOS rounds the corners itself
Save-Icon 72 'badge-72.png' 0.1 $false $true             # Android status-bar badge: white on transparent
Write-Host "Icons written to $outDir"
