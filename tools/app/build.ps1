# 윈도우용 설치 파일을 만든다: dist\SoulOfShadows-Setup.exe
# 윈도우에 들어 있는 C# 컴파일러만 쓴다. 게임 파일은 sw.js 의 목록에 있는 것만 담는다
param([string]$Version = '1.0.0')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = $PSScriptRoot; $root = Split-Path (Split-Path $here); $out = Join-Path $root 'dist'; $tmp = Join-Path $out 'tmp'
node (Join-Path $root 'tools\stamp.mjs') --check
if ($LASTEXITCODE) { throw '먼저 node tools/stamp.mjs 를 돌리세요' }
New-Item -ItemType Directory -Force $tmp | Out-Null
Add-Type -AssemblyName System.Drawing, System.IO.Compression, System.IO.Compression.FileSystem

# 게임 파일 묶음
$zip = Join-Path $tmp 'game.zip'
if (Test-Path $zip) { Remove-Item $zip }
$files = @([regex]::Matches([IO.File]::ReadAllText((Join-Path $root 'sw.js')), "(?m)^\s*'([\w./\-]+)': '[0-9a-f]{10}',") | ForEach-Object { $_.Groups[1].Value }) + 'sw.js'
$z = [IO.Compression.ZipFile]::Open($zip, 'Create')
foreach ($f in $files) { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, (Join-Path $root $f), $f, 'Optimal') }
$z.Dispose()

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

# 파일 속성에 보이는 이름과 버전
$info = Join-Path $tmp 'info.cs'
$text = "using System.Reflection;`n[assembly: System.Runtime.Versioning.TargetFramework(`".NETFramework,Version=v4.6.2`")]`n[assembly: AssemblyTitle(`"Soul of Shadows`")]`n[assembly: AssemblyProduct(`"Soul of Shadows`")]`n[assembly: AssemblyCompany(`"Soul of Shadows`")]`n[assembly: AssemblyVersion(`"$Version.0`")]`n[assembly: AssemblyFileVersion(`"$Version.0`")]`n"
[IO.File]::WriteAllText($info, $text)

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$lib = Join-Path $here 'lib'; $core = Join-Path $lib 'Microsoft.Web.WebView2.Core.dll'; $forms = Join-Path $lib 'Microsoft.Web.WebView2.WinForms.dll'
$same = '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001', "/win32icon:$ico", "/win32manifest:$(Join-Path $here 'app.manifest')", "/resource:$ico,icon.ico", '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:Microsoft.CSharp.dll'
$app = Join-Path $tmp 'app.exe'
& $csc $same "/out:$app" "/r:$core" "/r:$forms" $info (Join-Path $here 'app.cs')
if ($LASTEXITCODE) { throw '게임 창을 만들지 못했습니다' }
$setup = Join-Path $out 'SoulOfShadows-Setup.exe'
$parts = "/resource:$zip,game.zip", "/resource:$app,app.exe", "/resource:$core,Microsoft.Web.WebView2.Core.dll", "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll", "/resource:$(Join-Path $lib 'WebView2Loader.dll'),WebView2Loader.dll", "/resource:$(Join-Path $lib 'WebView2-LICENSE.txt'),WebView2-LICENSE.txt", "/resource:$(Join-Path $here 'art\back.jpg'),back.jpg", "/resource:$(Join-Path $here 'art\logo.png'),logo.png", "/resource:$(Join-Path $here 'art\go.png'),go.png", "/resource:$(Join-Path $here 'art\go-hot.png'),go-hot.png"
& $csc $same "/out:$setup" $parts '/r:System.IO.Compression.dll' '/r:System.IO.Compression.FileSystem.dll' $info (Join-Path $here 'setup.cs')
if ($LASTEXITCODE) { throw '설치 파일을 만들지 못했습니다' }
Remove-Item -Recurse -Force $tmp
'{0}  {1:N1}MB  {2}' -f $setup, ((Get-Item $setup).Length / 1MB), (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
