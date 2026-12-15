Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

# Run from the extracted portfolio. This only rebuilds documentation and hashes.
$portfolioRoot = Split-Path -Parent $PSScriptRoot
$mediaFolder = Join-Path $portfolioRoot '01-sales-finance-reconciliation/media'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$shots = @(
    @{ File = '01-initial-discrepancies.png'; Title = 'Equal totals, three invoice discrepancies' },
    @{ File = '02-correction-request.png'; Title = 'Saved owner and correction request' },
    @{ File = '03-recheck-history.png'; Title = 'Original and corrected evidence with case history' },
    @{ File = '04-excel-output.png'; Title = 'Downloadable Excel reconciliation' },
    @{ File = '05-workflow-overview.png'; Title = 'n8n workflow overview (optional)' }
)
$lines = @('# Live demonstration media', '', 'Screenshots below are recorded from the local workflow using synthetic data.', '')
$included = 0
foreach ($shot in $shots) {
    if (Test-Path -LiteralPath (Join-Path $mediaFolder $shot.File) -PathType Leaf) {
        $lines += '## ' + $shot.Title
        $lines += ''
        $lines += '![' + $shot.Title + '](' + $shot.File + ')'
        $lines += ''
        $included++
    }
}
if ($included -eq 0) {
    $lines += 'No live screenshots have been added to this copy yet. Follow the recording guide; no screenshots are fabricated.'
    $lines += ''
}
$lines += 'The screen recording is distributed through the portfolio release or LinkedIn post. The workflow itself runs locally.'
$lines += ''
[System.IO.File]::WriteAllText((Join-Path $mediaFolder 'README.md'), ($lines -join "`n"), $utf8)

# Refresh the package manifest, omitting private folders and ignored video files.
$entries = @()
foreach ($item in (Get-ChildItem -LiteralPath $portfolioRoot -Recurse -Force -File | Sort-Object FullName)) {
    $relative = $item.FullName.Substring($portfolioRoot.Length + 1).Replace('\', '/')
    if ($relative -eq 'PORTFOLIO_MANIFEST.json') { continue }
    if ($relative -match '(^|/)(\.git|private-data|local-backups|node_modules|__pycache__)(/|$)') { continue }
    if ($item.Extension -in @('.mp4', '.mov', '.pyc')) { continue }
    $entries += [ordered]@{
        path = $relative
        bytes = $item.Length
        sha256 = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
}
$manifest = @{ files = @($entries) } | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText((Join-Path $portfolioRoot 'PORTFOLIO_MANIFEST.json'), ($manifest + "`n"), $utf8)
Write-Output "Prepared gallery with $included screenshot(s) and refreshed the file manifest."
