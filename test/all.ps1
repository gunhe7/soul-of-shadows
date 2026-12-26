# 구슬과 다리와 원판의 규칙을 확인하고, 난이도별 자동 대전을 한꺼번에 돌린다
param([int]$Games = 1)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = Split-Path -Parent $PSScriptRoot
$sets = @(@($Games, '보통', '보통', 11), @($Games, '보통', '보통', 22), @($Games, '어려움', '쉬움', 33), @($Games, '어려움', '보통', 44))
$run = { param($d, $a) [Console]::OutputEncoding = [Text.Encoding]::UTF8; Set-Location $d; node test/selfplay.mjs $a[0] $a[1] $a[2] $a[3]; if ($LASTEXITCODE) { '!! 대전이 멈췄습니다' } }
$jobs = @(Start-Job -ScriptBlock { param($d) [Console]::OutputEncoding = [Text.Encoding]::UTF8; Set-Location $d; node test/orbs.mjs | Select-String '!!|어긋|모두 맞' | ForEach-Object { $_.Line } } -ArgumentList $here)
node (Join-Path $here 'tools/stamp.mjs') --check
node (Join-Path $here 'test/rank.mjs')
$jobs += $sets | ForEach-Object { Start-Job -ScriptBlock $run -ArgumentList $here, $_ }
$jobs | Wait-Job -Timeout 170 | Out-Null
$jobs | Receive-Job
$jobs | Remove-Job -Force
