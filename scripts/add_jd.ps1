param(
  [Parameter(Mandatory=$true)][string]$Company,
  [Parameter(Mandatory=$true)][string]$Role,
  [Parameter(Mandatory=$true)][string]$Url
)
$today = Get-Date -Format "yyyy-MM-dd"
$dir = "jds\$today"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

Write-Host "Copy the full Job Description from the browser to your clipboard (Ctrl+C), then press Enter..." -ForegroundColor Cyan
Read-Host | Out-Null
$desc = Get-Clipboard -Raw
if (-not $desc) { Write-Host "Clipboard was empty. Aborted." -ForegroundColor Red; exit 1 }

$jaCount = ([regex]::Matches($desc, '[\u3040-\u30ff\u4e00-\u9faf]')).Count
$lang = if ($jaCount -gt 40) { "JA" } else { "EN" }

$slug = ($Company + "__" + ($Role -replace '[^a-zA-Z0-9]+', '-')).ToLower().Trim('-')
if ($slug.Length -gt 60) { $slug = $slug.Substring(0, 60) }

$obj = [ordered]@{
  date = $today
  source = "manual"
  company = $Company
  title = $Role
  location = "Japan"
  language = $lang
  url = $Url
  meta = "Japan | $Company"
  description = $desc.Trim()
}

$outFile = "$dir\$slug.json"
[System.IO.File]::WriteAllText((Join-Path $PWD $outFile), ($obj | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding $false))

$outFolder = "output/$today/$($slug -replace '__','-')"
Write-Host "`nSaved [$lang] JD to $outFile" -ForegroundColor Green
Write-Host "Paste this in Claude Code (Tab 1, after /clear):" -ForegroundColor Yellow
Write-Host "Read CLAUDE.md, data/profile.json, and $outFile. Detect language ($lang), read the matching master resume, tailor a 1-page ATS resume to $outFolder/resume.md, and save match_report.md to $outFolder/match_report.md."
