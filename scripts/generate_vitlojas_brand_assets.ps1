# Vitlojas Brand Assets Generator
Add-Type -AssemblyName System.Drawing

$brandDir = "d:\Healthcare"

# 1. Vitlojas Square Emblem SVG (Black, White, Neon Yellow)
$svgIcon = @'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="neonPulse" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#CCFF00" />
      <stop offset="100%" stop-color="#A6E600" />
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="6" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <!-- Obsidian Base -->
  <rect width="512" height="512" rx="112" fill="#0B0F17" />
  <rect x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="#1E293B" stroke-width="3" />
  
  <!-- Outer Modern Geometric V-Wings in Crisp White -->
  <path d="M 108 128 L 180 128 L 256 312 L 208 312 Z" fill="#FFFFFF" />
  <path d="M 404 128 L 332 128 L 256 312 L 304 312 Z" fill="#FFFFFF" opacity="0.9" />
  
  <!-- Electric Neon Yellow Vital Pulse Heartbeat Line -->
  <path d="M 152 248 L 210 248 L 234 186 L 256 332 L 278 248 L 360 248" 
        fill="none" 
        stroke="url(#neonPulse)" 
        stroke-width="26" 
        stroke-linecap="round" 
        stroke-linejoin="round" 
        filter="url(#glow)" />
  
  <!-- Apex Diamond Accent in Neon Yellow -->
  <polygon points="256,380 274,398 256,416 238,398" fill="#CCFF00" />
</svg>
'@

# 2. Vitlojas Full Horizontal Logo SVG - Dark Theme
$svgLogoDark = @'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80" width="320" height="80">
  <defs>
    <linearGradient id="pulseDark" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#CCFF00" />
      <stop offset="100%" stop-color="#A6E600" />
    </linearGradient>
  </defs>
  <!-- Icon Mark -->
  <g transform="translate(10, 10)">
    <rect width="60" height="60" rx="16" fill="#0B0F17" stroke="#1E293B" stroke-width="1.5" />
    <!-- V Wings -->
    <path d="M 15 17 L 24 17 L 30 38 L 24 38 Z" fill="#FFFFFF" />
    <path d="M 45 17 L 36 17 L 30 38 L 36 38 Z" fill="#FFFFFF" opacity="0.9" />
    <!-- Neon Heartbeat -->
    <path d="M 19 30 L 25 30 L 27 23 L 30 40 L 33 30 L 41 30" 
          fill="none" 
          stroke="url(#pulseDark)" 
          stroke-width="3.5" 
          stroke-linecap="round" 
          stroke-linejoin="round" />
    <!-- Diamond -->
    <polygon points="30,46 32.5,48.5 30,51 27.5,48.5" fill="#CCFF00" />
  </g>
  
  <!-- Wordmark "VITLOJAS" -->
  <text x="86" y="44" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="28" letter-spacing="1.5" fill="#FFFFFF">
    VITL<tspan fill="#CCFF00">OJAS</tspan>
  </text>
  <text x="88" y="58" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="600" font-size="9" letter-spacing="3" fill="#94A3B8">
    HEALTHCARE MARKETPLACE
  </text>
</svg>
'@

# 3. Vitlojas Full Horizontal Logo SVG - Light Theme
$svgLogoLight = @'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80" width="320" height="80">
  <defs>
    <linearGradient id="pulseLight" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#84CC16" />
      <stop offset="100%" stop-color="#65A30D" />
    </linearGradient>
  </defs>
  <!-- Icon Mark -->
  <g transform="translate(10, 10)">
    <rect width="60" height="60" rx="16" fill="#0B0F17" />
    <!-- V Wings -->
    <path d="M 15 17 L 24 17 L 30 38 L 24 38 Z" fill="#FFFFFF" />
    <path d="M 45 17 L 36 17 L 30 38 L 36 38 Z" fill="#FFFFFF" opacity="0.9" />
    <!-- Neon Heartbeat -->
    <path d="M 19 30 L 25 30 L 27 23 L 30 40 L 33 30 L 41 30" 
          fill="none" 
          stroke="url(#pulseLight)" 
          stroke-width="3.5" 
          stroke-linecap="round" 
          stroke-linejoin="round" />
    <!-- Diamond -->
    <polygon points="30,46 32.5,48.5 30,51 27.5,48.5" fill="#CCFF00" />
  </g>
  
  <!-- Wordmark "VITLOJAS" -->
  <text x="86" y="44" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="28" letter-spacing="1.5" fill="#0B0F17">
    VITL<tspan fill="#65A30D">OJAS</tspan>
  </text>
  <text x="88" y="58" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="600" font-size="9" letter-spacing="3" fill="#64748B">
    HEALTHCARE MARKETPLACE
  </text>
</svg>
'@

# Save SVGs across frontend, admin, and mobile
Set-Content -Path "$brandDir\frontend\public\favicon.svg" -Value $svgIcon -Force
Set-Content -Path "$brandDir\frontend\public\vitlojas-icon.svg" -Value $svgIcon -Force
Set-Content -Path "$brandDir\frontend\public\vitlojas-logo-dark.svg" -Value $svgLogoDark -Force
Set-Content -Path "$brandDir\frontend\public\vitlojas-logo-light.svg" -Value $svgLogoLight -Force

Set-Content -Path "$brandDir\admin\public\favicon.svg" -Value $svgIcon -Force
Set-Content -Path "$brandDir\admin\public\vitlojas-icon.svg" -Value $svgIcon -Force
Set-Content -Path "$brandDir\admin\public\vitlojas-logo-dark.svg" -Value $svgLogoDark -Force
Set-Content -Path "$brandDir\admin\public\vitlojas-logo-light.svg" -Value $svgLogoLight -Force

# Generate High-Resolution PNGs for Mobile and PWA using System.Drawing
function Generate-VitlojasPNG {
    param(
        [string]$outputPath,
        [int]$size = 512,
        [bool]$hasBackground = $true
    )

    $bmp = [System.Drawing.Bitmap]::new($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    $s = [float]($size / 512.0)

    if ($hasBackground) {
        $rectBrush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml("#0B0F17"))
        $g.FillRectangle($rectBrush, 0, 0, $size, $size)
        $rectBrush.Dispose()
    } else {
        $g.Clear([System.Drawing.Color]::Transparent)
    }

    # Left V Wing
    $whiteBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
    [System.Drawing.PointF[]]$leftWing = @(
        [System.Drawing.PointF]::new([float](108 * $s), [float](128 * $s)),
        [System.Drawing.PointF]::new([float](180 * $s), [float](128 * $s)),
        [System.Drawing.PointF]::new([float](256 * $s), [float](312 * $s)),
        [System.Drawing.PointF]::new([float](208 * $s), [float](312 * $s))
    )
    $g.FillPolygon($whiteBrush, $leftWing)

    # Right V Wing (slightly translucent)
    $rightBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(230, 255, 255, 255))
    [System.Drawing.PointF[]]$rightWing = @(
        [System.Drawing.PointF]::new([float](404 * $s), [float](128 * $s)),
        [System.Drawing.PointF]::new([float](332 * $s), [float](128 * $s)),
        [System.Drawing.PointF]::new([float](256 * $s), [float](312 * $s)),
        [System.Drawing.PointF]::new([float](304 * $s), [float](312 * $s))
    )
    $g.FillPolygon($rightBrush, $rightWing)
    $rightBrush.Dispose()
    $whiteBrush.Dispose()

    # Draw Neon Yellow Vital Pulse Heartbeat Line
    $neonColor = [System.Drawing.ColorTranslator]::FromHtml("#CCFF00")
    $neonPen = [System.Drawing.Pen]::new($neonColor, [float](26 * $s))
    $neonPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $neonPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $neonPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

    [System.Drawing.PointF[]]$pulsePoints = @(
        [System.Drawing.PointF]::new([float](152 * $s), [float](248 * $s)),
        [System.Drawing.PointF]::new([float](210 * $s), [float](248 * $s)),
        [System.Drawing.PointF]::new([float](234 * $s), [float](186 * $s)),
        [System.Drawing.PointF]::new([float](256 * $s), [float](332 * $s)),
        [System.Drawing.PointF]::new([float](278 * $s), [float](248 * $s)),
        [System.Drawing.PointF]::new([float](360 * $s), [float](248 * $s))
    )
    $g.DrawLines($neonPen, $pulsePoints)
    $neonPen.Dispose()

    # Draw Diamond Accent
    $diamondBrush = [System.Drawing.SolidBrush]::new($neonColor)
    [System.Drawing.PointF[]]$diamondPoints = @(
        [System.Drawing.PointF]::new([float](256 * $s), [float](380 * $s)),
        [System.Drawing.PointF]::new([float](274 * $s), [float](398 * $s)),
        [System.Drawing.PointF]::new([float](256 * $s), [float](416 * $s)),
        [System.Drawing.PointF]::new([float](238 * $s), [float](398 * $s))
    )
    $g.FillPolygon($diamondBrush, $diamondPoints)
    $diamondBrush.Dispose()

    $g.Dispose()
    $bmp.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "[OK] Generated $outputPath" -ForegroundColor Green
}

# Generate Mobile Assets
Generate-VitlojasPNG -outputPath "$brandDir\mobile\assets\icon.png" -size 512 -hasBackground $true
Generate-VitlojasPNG -outputPath "$brandDir\mobile\assets\splash-icon.png" -size 512 -hasBackground $true
Generate-VitlojasPNG -outputPath "$brandDir\mobile\assets\android-icon-foreground.png" -size 512 -hasBackground $false
Generate-VitlojasPNG -outputPath "$brandDir\mobile\assets\android-icon-background.png" -size 512 -hasBackground $true
Generate-VitlojasPNG -outputPath "$brandDir\mobile\assets\android-icon-monochrome.png" -size 512 -hasBackground $false
Generate-VitlojasPNG -outputPath "$brandDir\mobile\assets\favicon.png" -size 192 -hasBackground $true

# Generate Frontend PWA PNGs
Generate-VitlojasPNG -outputPath "$brandDir\frontend\public\pwa-192.png" -size 192 -hasBackground $true
Generate-VitlojasPNG -outputPath "$brandDir\frontend\public\pwa-512.png" -size 512 -hasBackground $true

Write-Host "All Vitlojas brand assets successfully generated!" -ForegroundColor Cyan
