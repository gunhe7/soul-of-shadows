// 엔비디아가 아닌 그래픽카드에서도 셰이더가 번역되는지 본다: node native/test/strict.mjs [Mesa 의 32비트 opengl32sw.dll]
//   게임을 화면 밖에서 켜 만드는 셰이더를 모두 뽑은 다음, 데스크톱 GLSL 에 원래 있는 이름을 다시 쓰지 않았는지 보고, 문법을 엄격하게 따지는 Mesa 가 있으면 거기에도 넣어 본다
//   (noise3 이라는 함수를 만들었다가 엔비디아가 아닌 노트북에서 게임이 켜지지 않은 적이 있다. 엔비디아와 Mesa 는 눈감아 준다)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), HOME = path.dirname(HERE), BUILD = path.join(HOME, 'build'), dll = process.argv[2] || 'C:/Program Files (x86)/AMD/Chipset_Software/Qt_Dependencies/opengl32sw.dll';
const run = path.join(BUILD, 'net', 'strict'), dir = path.join(run, 'shaders');
fs.rmSync(dir, { recursive: true, force: true }), fs.mkdirSync(dir, { recursive: true }), fs.mkdirSync(path.join(run, 'data'), { recursive: true });
fs.copyFileSync(path.join(BUILD, 'play.exe'), path.join(run, 'play.exe'));
try { fs.unlinkSync(path.join(run, 'game.pak')); } catch { /* 처음 */ }
fs.linkSync(path.join(BUILD, 'game.pak'), path.join(run, 'game.pak'));
fs.writeFileSync(path.join(run, 'do.txt'), 'until #home\nuntil #load.gone\nwait 0.3\nmonkey 25 7\nquit\n');
const p = spawn(path.join(run, 'play.exe'), [], { cwd: run, env: { ...process.env, SOUL_DRIVE: path.join(run, 'do.txt'), SOUL_DRIVE_LOG: path.join(run, 'log.txt'), SOUL_SIZE: '1280x720', SOUL_SHADERS: dir } });
const timer = setTimeout(() => p.kill(), 60000);
await new Promise((ok) => p.on('close', ok)), clearTimeout(timer);

const BUILT = new Set(('radians degrees sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh pow exp log exp2 log2 sqrt inversesqrt abs sign floor trunc round roundEven ceil fract mod modf min max clamp mix step smoothstep isnan isinf ' +
  'floatBitsToInt floatBitsToUint intBitsToFloat uintBitsToFloat fma frexp ldexp packUnorm2x16 packSnorm2x16 packUnorm4x8 packSnorm4x8 unpackUnorm2x16 unpackSnorm2x16 unpackUnorm4x8 unpackSnorm4x8 packDouble2x32 unpackDouble2x32 packHalf2x16 unpackHalf2x16 ' +
  'length distance dot cross normalize ftransform faceforward reflect refract matrixCompMult outerProduct transpose determinant inverse lessThan lessThanEqual greaterThan greaterThanEqual equal notEqual any all not uaddCarry usubBorrow umulExtended imulExtended ' +
  'bitfieldExtract bitfieldInsert bitfieldReverse bitCount findLSB findMSB textureSize textureQueryLod textureQueryLevels textureSamples texture textureProj textureLod textureOffset texelFetch texelFetchOffset textureProjOffset textureLodOffset textureProjLod ' +
  'textureProjLodOffset textureGrad textureGradOffset textureProjGrad textureProjGradOffset textureGather textureGatherOffset textureGatherOffsets texture1D texture2D texture3D textureCube texture2DLod texture2DProj shadow1D shadow2D shadow1DProj shadow2DProj ' +
  'dFdx dFdy dFdxFine dFdyFine dFdxCoarse dFdyCoarse fwidth fwidthFine fwidthCoarse interpolateAtCentroid interpolateAtSample interpolateAtOffset noise1 noise2 noise3 noise4 EmitStreamVertex EndStreamPrimitive EmitVertex EndPrimitive ' +
  'barrier memoryBarrier groupMemoryBarrier imageSize imageLoad imageStore').split(' '));
const KEY = new Set(('attribute varying coherent volatile restrict readonly writeonly atomic_uint shared buffer sample patch subroutine precise noperspective centroid double dvec2 dvec3 dvec4 dmat2 dmat3 dmat4 common partition active asm class union enum typedef template this resource goto ' +
  'inline noinline public static extern external interface long short half fixed unsigned superp input output hvec2 hvec3 hvec4 fvec2 fvec3 fvec4 sampler3DRect filter sizeof cast namespace using').split(' '));
const files = fs.readdirSync(dir).sort(), wrong = new Map();
let bad = 0;
for (const f of files) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
  const names = [...s.matchAll(/\b(?:void|float|int|uint|bool|[biu]?vec[234]|mat[234](?:x[234])?|[A-Z]\w*)\s+(\w+)\s*\([^()]*\)\s*\{/g)].map((m) => m[1]).filter((n) => BUILT.has(n));
  for (const n of [...names, ...(s.match(/\b[a-zA-Z_]\w*\b/g) || []).filter((w) => KEY.has(w) || w.includes('__'))]) wrong.set(n, f);
}
for (const [n, f] of wrong) bad++, console.log(`✗ 틀림  ${n} 은 그래픽 언어에 원래 있는 이름이다 (${f})`);
if (!bad) console.log(`  맞음  원래 있는 이름을 다시 쓰지 않는다 (셰이더 ${files.length}개)`);
if (files.length < 60) bad++, console.log('✗ 틀림  셰이더를 다 뽑지 못했다');
if (fs.existsSync(dll)) {
  const exe = path.join(BUILD, 'strict.exe'), src = path.join(HERE, 'strict.cpp');
  if (!fs.existsSync(exe) || fs.statSync(exe).mtimeMs < fs.statSync(src).mtimeMs) {
    const zig = spawnSync('node', [path.join(HOME, 'tools', 'build.mjs'), '--where'], { encoding: 'utf8' }).stdout.trim();
    const r = spawnSync(zig, ['c++', '-target', 'x86-windows-gnu', '-std=c++20', '-O1', '-s', src, '-o', exe, '-lgdi32', '-luser32'], { encoding: 'utf8' });
    if (r.status) console.log(r.stderr), process.exit(1);
  }
  const r = spawnSync(exe, [dll, dir], { encoding: 'utf8' });
  console.log(r.stdout.trim().split('\n').map((l) => '  ' + l).join('\n'));
  if (r.status) bad++;
} else console.log('  Mesa 가 없어 번역은 해 보지 못했다');
for (const f of ['play.exe', 'game.pak']) try { fs.unlinkSync(path.join(run, f)); } catch { /* 다음에 */ }
console.log(bad ? `틀린 것 ${bad}가지` : '모두 맞음');
process.exit(bad ? 1 : 0);
