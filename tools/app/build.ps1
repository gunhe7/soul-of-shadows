# 윈도우용 설치 파일을 만든다: dist\SoulOfShadows-Setup.exe 와, 켜져 있는 게임이 새 버전을 알아보는 목록 app.json
# 게임은 C++ 로 만든 것(native)이고, 설치 창만 윈도우에 들어 있는 C# 컴파일러로 만든다. 버전은 native\src\care.cpp 의 VERSION 을 따른다
param([switch]$Quick) # -Quick: 꾸러미(game.pak)를 다시 굽지 않는다
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = $PSScriptRoot; $root = Split-Path (Split-Path $here); $out = Join-Path $root 'dist'; $tmp = Join-Path $out 'tmp'; $made = Join-Path $root 'native\build'
$utf = New-Object Text.UTF8Encoding($false)
$version = [regex]::Match([IO.File]::ReadAllText((Join-Path $root 'native\src\care.cpp')), 'VERSION = "([\d.]+)"').Groups[1].Value
if (!$version) { throw '버전을 읽지 못했습니다' }
$news = @([IO.File]::ReadAllLines((Join-Path $here 'news.txt'), $utf) | Where-Object { $_.Trim() }) # 첫 줄은 버전, 그다음은 업데이트 창에 보일 바뀐 점 한 줄씩
if ($news[0] -ne $version) { throw "tools\app\news.txt 의 첫 줄이 $version 이 아닙니다. 바뀐 점을 새로 적으세요" }
$news = @($news | Select-Object -Skip 1)
New-Item -ItemType Directory -Force $tmp, $made | Out-Null
Add-Type -AssemblyName System.Drawing

# 아이콘: 앱 아이콘 그림을 윈도우가 쓰는 크기마다 줄여 한 파일에 담는다
$ico = Join-Path $tmp 'icon.ico'
$src = [Drawing.Image]::FromFile((Join-Path $root 'assets\icons\icon-512.png'))
$pics = foreach ($s in 16, 20, 24, 32, 40, 48, 64, 128, 256) {
  $b = New-Object Drawing.Bitmap $s, $s
  $g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($src, 0, 0, $s, $s); $g.Dispose()
  $m = New-Object IO.MemoryStream; $b.Save($m, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
  , @($s, $m.ToArray())
}
$src.Dispose()
$w = New-Object IO.BinaryWriter ([IO.File]::Create($ico))
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pics.Count)
$at = 6 + 16 * $pics.Count
foreach ($p in $pics) { $w.Write([byte]($p[0] % 256)); $w.Write([byte]($p[0] % 256)); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$p[1].Length); $w.Write([uint32]$at); $at += $p[1].Length }
foreach ($p in $pics) { $w.Write([byte[]]$p[1]) }
$w.Dispose()

# 게임: 아이콘, 이름, 버전을 넣어 묶는다
Copy-Item (Join-Path $here 'app.manifest') $tmp
$nums = $version.Replace('.', ',') + ',0'
$rc = "1 ICON `"icon.ico`"`n1 24 `"app.manifest`"`n1 VERSIONINFO`nFILEVERSION $nums`nPRODUCTVERSION $nums`nFILEOS 0x40004`nFILETYPE 1`n{`n BLOCK `"StringFileInfo`"`n {`n  BLOCK `"041204B0`"`n  {`n   VALUE `"FileDescription`", `"Soul of Shadows`"`n   VALUE `"ProductName`", `"Soul of Shadows`"`n   VALUE `"CompanyName`", `"Soul of Shadows`"`n   VALUE `"FileVersion`", `"$version`"`n   VALUE `"ProductVersion`", `"$version`"`n  }`n }`n BLOCK `"VarFileInfo`" { VALUE `"Translation`", 0x412, 0x4B0 }`n}`n"
[IO.File]::WriteAllText((Join-Path $tmp 'app.rc'), $rc, $utf)
$zig = node (Join-Path $root 'native\tools\build.mjs') --where
Push-Location $tmp
try { & $zig rc app.rc app.res; $bad = $LASTEXITCODE } finally { Pop-Location }
if ($bad) { throw '게임의 아이콘과 버전을 만들지 못했습니다' }
Copy-Item (Join-Path $tmp 'app.res') $made -Force
if (!$Quick) { node (Join-Path $root 'native\tools\pack.mjs') | Select-Object -Last 1; if ($LASTEXITCODE) { throw '게임 꾸러미를 굽지 못했습니다' } }
node (Join-Path $root 'native\tools\build.mjs') game | Select-Object -Last 1
if ($LASTEXITCODE) { throw '게임을 컴파일하지 못했습니다' }
$exe = Join-Path $made 'SoulOfShadows.exe'; $pak = Join-Path $made 'game.pak'; $papers = Join-Path $root 'native\licenses.txt'

# 설치 창
$info = Join-Path $tmp 'info.cs'
$text = "using System.Reflection;`n[assembly: System.Runtime.Versioning.TargetFramework(`".NETFramework,Version=v4.6.2`")]`n[assembly: AssemblyTitle(`"Soul of Shadows`")]`n[assembly: AssemblyProduct(`"Soul of Shadows`")]`n[assembly: AssemblyCompany(`"Soul of Shadows`")]`n[assembly: AssemblyVersion(`"$version.0`")]`n[assembly: AssemblyFileVersion(`"$version.0`")]`n"
[IO.File]::WriteAllText($info, $text)
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$setup = Join-Path $out 'SoulOfShadows-Setup.exe'
$parts = @("/resource:$exe,app.exe", "/resource:$pak,game.pak", "/resource:$papers,licenses.txt", "/resource:$ico,icon.ico") + @('back.jpg', 'logo.png', 'go.png', 'go-hot.png' | ForEach-Object { "/resource:$(Join-Path $here "art\$_"),$_" })
& $csc '/nologo' '/target:winexe' '/platform:x64' '/optimize+' '/codepage:65001' "/win32icon:$ico" "/win32manifest:$(Join-Path $here 'app.manifest')" '/r:System.Windows.Forms.dll' '/r:System.Drawing.dll' '/r:Microsoft.CSharp.dll' "/out:$setup" $parts $info (Join-Path $here 'setup.cs')
if ($LASTEXITCODE) { throw '설치 파일을 만들지 못했습니다' }

# 게임과 내려받기 화면(docs)이 보는 목록. 파일은 깃허브의 릴리스(v버전)에 올리고, 이 목록은 docs\app.json 에 넣어 공개한다
$from = "https://github.com/gunhe7/soul-of-shadows/releases/download/v$version"
$hash = { param($f) (Get-FileHash $f -Algorithm SHA256).Hash.ToLower() }
$file = { param($name, $f) "    { `"name`": `"$name`", `"url`": `"$from/$(Split-Path $f -Leaf)`", `"size`": $((Get-Item $f).Length), `"sha256`": `"$(& $hash $f)`" }" }
$notes = ($news | ForEach-Object { '    "' + $_.Replace('\', '\\').Replace('"', '\"') + '"' }) -join ",`n"
$list = "{`n  `"version`": `"$version`",`n  `"setup`": $((Get-Item $setup).Length),`n  `"notes`": [`n$notes`n  ],`n  `"files`": [`n$(& $file 'Soul of Shadows.exe' $exe),`n$(& $file 'game.pak' $pak)`n  ]`n}`n"
[IO.File]::WriteAllText((Join-Path $out 'app.json'), $list, $utf)
Remove-Item -Recurse -Force $tmp
'{0}  {1:N1}MB  {2}' -f $setup, ((Get-Item $setup).Length / 1MB), (& $hash $setup)
