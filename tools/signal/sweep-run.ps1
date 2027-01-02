# 데이터 압축지도 — 방향별 신호 수집 지킴이(2026-10-10 · 소유자 「계속 다운을 받도록 하고」)
#   돌고 있지 않으면 띄운다: ① 잔여시간 훑기 ② 신호 상태 훑기(2분 30초 늦게 — 두 API 의 5분 제한이 따로라 번갈아)
#   Claude Code 세션이 꺼져 있어도 돈다(이 PC 가 켜져 있는 동안) · 15분마다 data/sigdir-seoul.json 만 자동 커밋·푸시(열쇠 검사 통과 때만)
#   ③ (2026-10-14) Fusion 지금 한 줄 → 새 닻(spat-bake.py fusion · 둘째 열쇠 · 07~22시 1분에 한 번 · 하루 900 · 원자료 .._API키\out	datausion\)
#   켜기 = tools\home\신호수집_켜기.bat · 끄기 = tools\home\신호수집_끄기.bat · 기록 = ..\07_API키\out\tdata\sweep_t.log · sweep_p.log
#   (2026-12-31) 두 PC(집 PC · 항시컴)가 번갈아 맡는다 — 인자 없이 부르면 「맡은 PC」 지킴이(sweep-guard.py)만 띄우고, 수집기는 지킴이가 이 PC 가 맡았을 때 -Run 으로 띄운다
#     -Run = 수집기 넷을 띄움(지킴이가 부른다) · -Halt = 수집기만 멈춤(지킴이가 내려놓을 때) · -Stop = 지킴이와 수집기 모두 멈춤 · -Count = 도는 수집기 수
#     누가 맡았나 = py -3.12 -X utf8 tools\signal\sweep-guard.py status · 지킴이 기록 = ..\07_API키\out\tdata\guard.log
#     -Guard = 지킴이만 껐다 켠다(수집기는 그대로 — 지킴이 코드를 고친 뒤)
param([switch]$Stop, [switch]$Run, [switch]$Halt, [switch]$Count, [switch]$Guard)
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$log = Join-Path (Split-Path -Parent $root) '07_API키\out\tdata'
$all = Get-CimInstance Win32_Process | Where-Object { ($_.CommandLine -like '*spat-bake.py*sweep*' -or $_.CommandLine -like '*spat-bake.py*fusion*') -and $_.Name -notlike 'powershell*' -and $_.Name -notlike 'bash*' }
# (2027-01-02) 이름을 $guard 로 두면 안 된다 — PowerShell 은 대소문자를 가리지 않아 위의 -Guard 스위치와 같은 변수가 된다(v2.460.4 에서 지킴이가 없어도 「돌고 있다」로 끝나고, -Guard 는 옛 지킴이를 못 끄고 하나 더 띄웠다)
$gps = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*sweep-guard.py*' -and $_.CommandLine -notlike '*status*' -and $_.Name -notlike 'powershell*' -and $_.Name -notlike 'bash*' }
if ($Count) { Write-Output ("수집기 " + @($all).Count); exit 0 }
if ($Stop -or $Halt) {
  if ($Stop) { $gps | ForEach-Object { Stop-Process -Id $_.ProcessId -Force } }
  $all | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  Write-Output ("멈춤 " + @($all).Count + "개")
  exit 0
}
if (-not $Run) {
  if (-not (Test-Path $log)) { New-Item -ItemType Directory -Force $log | Out-Null }
  if (@($gps).Count -and -not $Guard) { Write-Output '지킴이가 돌고 있다'; exit 0 }
  if ($Guard) { $gps | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; Start-Sleep -Seconds 2 }
  Start-Process -WindowStyle Hidden -FilePath 'py' -ArgumentList @('-3.12', '-X', 'utf8', '-u', 'tools\signal\sweep-guard.py') -WorkingDirectory $root -RedirectStandardOutput (Join-Path $log 'guard.log') -RedirectStandardError (Join-Path $log 'guard.err')
  Write-Output '지킴이를 띄웠다(이 PC 가 맡을 차례면 지킴이가 수집기를 띄운다)'
  exit 0
}
$hasP = @($all | Where-Object { $_.CommandLine -like '*--api p*' }).Count
$hasT = @($all | Where-Object { $_.CommandLine -like '*sweep*' -and $_.CommandLine -notlike '*--api p*' -and $_.CommandLine -notlike '*--api f*' }).Count
$hasH = @($all | Where-Object { $_.CommandLine -like '*sweep*' -and $_.CommandLine -like '*--api f*' }).Count
$hasF = @($all | Where-Object { $_.CommandLine -like '*fusion*' }).Count
if (-not $hasF) {
  Start-Process -WindowStyle Hidden -FilePath 'py' -ArgumentList @('-3.12', '-X', 'utf8', '-u', 'tools\signal\spat-bake.py', 'fusion') -WorkingDirectory $root -RedirectStandardOutput (Join-Path $log 'fusion.log') -RedirectStandardError (Join-Path $log 'fusion.err')
  Write-Output 'Fusion 닻 수집을 띄웠다'
}
$base = @('-3.12', '-X', 'utf8', '-u', 'tools\signal\spat-bake.py', 'sweep', '--list', '..\07_API키\out\tdata\list_near.txt')
if (-not $hasH) {
  # (2026-10-14) 셋째 역사 훑기 = 잔여+상태 역사(v2xSignalPhaseTimingFusionInformation · 5분 제한이 따로)
  Start-Process -WindowStyle Hidden -FilePath 'py' -ArgumentList ($base + @('--api', 'f')) -WorkingDirectory $root -RedirectStandardOutput (Join-Path $log 'sweep_f.log') -RedirectStandardError (Join-Path $log 'sweep_f.err')
  Write-Output '잔여+상태 훑기를 띄웠다'
}
if (-not $hasT) {
  Start-Process -WindowStyle Hidden -FilePath 'py' -ArgumentList $base -WorkingDirectory $root -RedirectStandardOutput (Join-Path $log 'sweep_t.log') -RedirectStandardError (Join-Path $log 'sweep_t.err')
  Write-Output '잔여시간 훑기를 띄웠다'
}
if (-not $hasP) {
  # (2026-10-15) 150초 기다림 뺌 — PC 켤 때 예약 작업이 기다리는 사이 끝나 상태 훑기만 안 떴다(06:43 부팅). 5분 제한은 API·열쇠마다 따로라 같이 떠도 된다
  # 기다리는 사이 다른 지킴이가 이미 띄웠으면 그만둔다(2026-10-10 다시 띄우다 상태 훑기가 둘이 됐다)
  $dup = @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*spat-bake.py*sweep*--api p*' -and $_.Name -notlike 'powershell*' -and $_.Name -notlike 'bash*' }).Count
  if ($dup) { Write-Output '신호 상태 훑기는 이미 돌고 있다'; exit 0 }
  Start-Process -WindowStyle Hidden -FilePath 'py' -ArgumentList ($base + @('--api', 'p')) -WorkingDirectory $root -RedirectStandardOutput (Join-Path $log 'sweep_p.log') -RedirectStandardError (Join-Path $log 'sweep_p.err')
  Write-Output '신호 상태 훑기를 띄웠다'
}
if ($hasT -and $hasP) { Write-Output '둘 다 돌고 있다' }
