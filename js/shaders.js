// GLSL 셰이더. 두건 말의 재질, 흑요석 / 보라 대리석 바닥, 빛 번짐은 SHADOWS 원본(four-shadows/cpp/shaders.hpp)에서 옮겨 왔고,
// 여러 개의 움직이는 빛과 기술 효과(FX)는 이 게임에서 새로 만들었다.
'use strict';
const GLSL = {};
GLSL.HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DShadow;\n';

GLSL.HASH = `
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
`;
GLSL.FBM = `
float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<5;i++){ s+=a*vnoise(p); p=m*p*2.03+17.1; a*=.5; } return s/.97; }
float fbm3(vec2 p){ float s=0.,a=.5; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<3;i++){ s+=a*vnoise(p); p=m*p*2.03+17.1; a*=.5; } return s/.875; }
`;
/** 한 번만 굽는 그림(바닥돌, 무늬 값)은 점마다 셈한다 */
GLSL.NOISE_BAKE = GLSL.HASH + `
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
` + GLSL.FBM;
/** 매 장면의 무늬는 구워 둔 값에서 읽는다. uHash 의 한 점 = 칸의 네 귀퉁이 값 (HASH_N 칸마다 되풀이) */
const HASH_N = 1024;
GLSL.NOISE = GLSL.HASH + `
uniform sampler2D uHash;
vec4 h4(vec2 i){ return texelFetch(uHash,ivec2(i)&${HASH_N - 1},0); }
float vnoise(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); vec4 h=h4(i); vec2 a=mix(h.xz,h.yw,f.x); return mix(a.x,a.y,f.y); }
float grain3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec2 o=vec2(37.,17.); vec4 h=mix(h4(i.xy+o*i.z),h4(i.xy+o*(i.z+1.)),f.z); vec2 a=mix(h.xz,h.yw,f.x); return mix(a.x,a.y,f.y); }
` + GLSL.FBM;
GLSL.HASH_FS = GLSL.HASH + `
out vec4 o; float at(ivec2 p){ p=(p+${HASH_N / 2})&${HASH_N - 1}; return hash12(vec2(p-${HASH_N / 2})); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); o=vec4(at(p),at(p+ivec2(1,0)),at(p+ivec2(0,1)),at(p+ivec2(1,1))); }
`;

/** 빛이 닿는 칸을 적는 표의 크기와, 그 표가 덮는 맵의 넓이 */
const REACH = { w: 64, h: 48, x: ARENA.hw + 8, z: ARENA.hd + 8 }, F = (n) => n.toFixed(3);
/** 빛: 그림자를 드리우는 달빛, 앞쪽 보조광, 화로와 기술이 내는 점 빛, 회랑의 반사 */
GLSL.LIGHT = `
#define MAXL 16
uniform vec3 uEye,uKeyDir; uniform mat4 uLightVP; uniform sampler2DShadow uShadow; uniform float uTime,uShadowPx,uNight,uSide; /* uSide 1 = 왼쪽이 내 편, -1 = 오른쪽이 내 편 */ uniform highp usampler2D uReach; uniform vec4 uLP[MAXL]; uniform vec3 uLC[MAXL];
const float PI=3.14159265;
float shadowAt(vec3 p, vec3 n){
  vec4 q=uLightVP*vec4(p+n*.03,1.); vec3 s=q.xyz/q.w*.5+.5;
  if(s.x<.002||s.y<.002||s.x>.998||s.y>.998||s.z>1.) return 1.;
  float a=hash12(gl_FragCoord.xy)*6.2831, sum=0.; vec2 r=vec2(cos(a),sin(a));
  for(float i=0.;i<7.;i++){ float k=sqrt((i+.5)/7.)*uShadowPx*2.6; r=mat2(-.7374,.6755,-.6755,-.7374)*r; sum+=texture(uShadow,vec3(s.xy+r*k,s.z-.0016)); }
  return sum/7.;
}
vec3 envMap(vec3 r, float rough){
  float k=mix(420.,3.,sqrt(rough)), n=mix(2.4,.12,sqrt(rough)); vec3 c=vec3(0.);
  c+=vec3(.78,.70,1.25)*n*pow(max(dot(r,normalize(vec3(-.38,.82,-.46))),0.),k);
  c+=vec3(.55,.35,1.3)*n*.55*pow(max(dot(r,normalize(vec3(.42,.55,-.72))),0.),k*.6);
  c+=vec3(1.5,.62,.2)*n*.7*pow(max(dot(r,normalize(vec3(-.93,.3,.05))),0.),k*.7);
  c+=vec3(1.5,.62,.2)*n*.7*pow(max(dot(r,normalize(vec3(.93,.3,.05))),0.),k*.7);
  // 천장의 금빛 살과 보랏빛 창
  if(r.y>.1){ float a=atan(r.x,-r.z), rib=smoothstep(.90,1.,cos(a*9.))*smoothstep(.15,.6,r.y)*smoothstep(1.,.7,r.y);
  c+=(vec3(.9,.55,.25)*rib+vec3(.20,.10,.52)*smoothstep(.1,.8,r.y)*(.6+.4*sin(a*9.)))*mix(1.,.35,sqrt(rough)); }
  c+=mix(vec3(.010,.007,.022),vec3(.09,.06,.19),r.y*.5+.5);
  return c;
}
float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
vec3 lit(vec3 L, vec3 col, vec3 N, vec3 V, vec3 alb, vec3 F0, float rough, float metal, float wrap){
  float nl=max(dot(N,L),0.), nlw=max((dot(N,L)+wrap)/(1.+wrap),0.); if(nlw<=0.) return vec3(0.); vec3 H=normalize(L+V);
  float nh=max(dot(N,H),0.), nv=max(dot(N,V),.03), vh=max(dot(V,H),0.), a=max(rough*rough,.004), k=(rough+1.)*(rough+1.)*.125;
  float u=1.-vh, u2=u*u; vec3 F=F0+(1.-F0)*(u2*u2*u);
  float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k));
  return col*(alb*(1.-metal)*(1.-F)/PI*nlw + F*min(ggx(nh,a)*G*.25,2.2)*nl);
}
struct Surf{ vec3 alb; float rough,metal,ao,wrap,spec; vec3 emis; };
vec3 shade(Surf s, vec3 P, vec3 N, vec3 V, float sh, vec3 refl, float reflA){
  vec3 F0=mix(vec3(.045)*s.spec,s.alb,s.metal); vec3 c=vec3(0.); float day=1.-.93*uNight; // 암전: 달빛이 꺼지고 타워와 기술의 빛만 남는다
  c+=lit(uKeyDir,vec3(.90,.80,1.10)*2.1*sh*day,N,V,s.alb,F0,max(s.rough,.24),s.metal,s.wrap);
  c+=lit(normalize(vec3(.35,.72,.75)),vec3(.62,.55,1.)*.42*day,N,V,s.alb,F0,max(s.rough,.35),s.metal,s.wrap);
  int on=int(texelFetch(uReach,clamp(ivec2(floor((P.xz/vec2(${F(REACH.x)},${F(REACH.z)})*.5+.5)*vec2(${REACH.w}.,${REACH.h}.))),ivec2(0),ivec2(${REACH.w - 1},${REACH.h - 1})),0).r); // 이 칸에 닿는 빛
  for(int i=0;on!=0;i++,on>>=1){ if((on&1)==0) continue; vec3 d=uLP[i].xyz-P; float d2=dot(d,d), r=uLP[i].w; if(d2>r*r) continue;
    float w=1.-d2/(r*r); c+=lit(d/sqrt(d2),uLC[i]*w*w/(d2*.45+.7),N,V,s.alb,F0,max(s.rough,.10),s.metal,s.wrap); }
  float nv=max(dot(N,V),0.); vec3 R=reflect(-V,N);
  vec3 F=F0+(max(vec3(1.-s.rough),F0)-F0)*pow(1.-nv,5.);
  vec3 e=mix(envMap(R,s.rough),refl,reflA); e=mix(e,vec3(1.12,.98,.80)*dot(e,vec3(.35,.45,.20)),.72*s.metal);
  c+=e*F*s.ao*mix(.55,1.,sh)*mix(s.spec,1.,s.metal)*mix(1.,.16,uNight);
  vec3 amb=mix(vec3(.05,.03,.10),vec3(.17,.14,.31),N.y*.5+.5);
  c+=amb*s.alb*(1.-s.metal)*s.ao*(1.-.72*uNight);
  return c+s.emis;
}
`;
GLSL.BUMP = `
vec3 slope(vec3 N, vec3 P, float e){ vec3 sx=dFdx(P), sy=dFdy(P); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); return (dFdx(e)*r1+dFdy(e)*r2)/(abs(det)>1e-12?det:1e-12); }
vec3 bump(vec3 N, vec3 P, float h, float k){
  vec3 sx=dFdx(P), sy=dFdy(P); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*k; return normalize((abs(det)+1e-10)*N-g);
}
`;
GLSL.FULL_VS = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0,1); }`;

// ---------------------------------------------------------------- 바닥 굽기: 재질은 원본 판의 대리석과 금 줄눈, 모양은 크고 작은 네모 돌. 8 x 8 이 이어지는 무늬
GLSL.BAKE_FS = GLSL.NOISE_BAKE + `
in vec2 vUv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
vec4 cellAt(vec2 p){ // 돌 하나의 가운데에서 본 자리, 가장자리까지의 거리(안쪽이 음수), 돌마다 다른 수
  vec2 k=mod(p+1.,2.)-1., m0=mod(floor((p+1.)/2.),4.); float dia=abs(k.x)+abs(k.y)-.30;
  if(dia<0.) return vec4(k,dia*.70711,.90+.09*hash12(m0*3.7+5.));
  vec2 m=floor(p/2.), f=p-m*2.; m=mod(m,4.); float h=hash12(m*vec2(7.3,3.1)+2.); vec2 o=vec2(0.), s=vec2(2.);
  if(h<.34){} else if(h<.54){ s.y=1.; o.y=floor(f.y); } else if(h<.74){ s.x=1.; o.x=floor(f.x); }
  else if(h<.88){ if(f.x<1.) s.x=1.; else { s=vec2(1.); o=vec2(1.,floor(f.y)); } } else { s=vec2(1.); o=floor(f); }
  vec2 d=f-o-s*.5, e=abs(d)-s*.5; return vec4(d,max(max(e.x,e.y),-dia*.70711),hash12(m*vec2(5.1,9.7)+o*11.3+1.)); }
float line(float d,float w){ return 1.-smoothstep(w*.5,w,abs(d)); }
struct S{ vec3 alb; float rough,metal,h; };
S surf(vec2 p){
  S s; vec4 c=cellAt(p);
  if(c.z<-.021){
    float ang=c.w*6.28; mat2 R=mat2(cos(ang),sin(ang),-sin(ang),cos(ang)); vec2 q=R*c.xy+c.w*57.;
    float w1=fbm(q*2.1), w=fbm(q*1.5+w1*2.2), w2=fbm(q*4.3+w*1.4+9.);
    float kind=fract(c.w*13.7);
    vec3 deep=mix(vec3(.013,.009,.027),vec3(.007,.006,.013),kind), mid=mix(vec3(.056,.034,.112),vec3(.026,.021,.050),kind), hi=mix(vec3(.15,.10,.28),vec3(.075,.062,.130),kind);
    s.alb=mix(deep,mid,smoothstep(.28,.72,w)); s.alb=mix(s.alb,hi,smoothstep(.56,.86,w2)*.5);
    float v1=abs(w-.5), vein=(1.-smoothstep(.0,.022,v1))*smoothstep(.35,.6,w1);
    float v2=abs(fbm(q*3.1+w1*3.+4.)-.5), fine=(1.-smoothstep(.0,.010,v2))*.6;
    s.alb=mix(s.alb,vec3(.40,.31,.64),vein*.55); s.alb=mix(s.alb,vec3(.28,.20,.38),fine*.32);
    float gv=(1.-smoothstep(.0,.006,abs(fbm(q*1.9+w2*1.2+21.)-.47)))*step(.72,kind);
    s.rough=.09+.16*fbm(q*7.)+.06*w; s.metal=0.; s.h=.0032*w2+.0009*fbm(q*19.);
    s.alb=mix(s.alb,vec3(.80,.52,.20),gv); s.metal=gv; s.h-=.004*vein;
    float sc=(1.-smoothstep(.0,.035,abs(vnoise(vec2(dot(q,vec2(.8,.6))*42.,dot(q,vec2(-.6,.8))*1.6))-.5)))*smoothstep(.55,.8,fbm(q*2.7+3.));
    s.rough+=sc*.18; s.h-=sc*.0012;
    float cr=abs(fbm(q*2.4+vec2(w2)*.9+40.)-.5), crack=(1.-smoothstep(.0,.007,cr))*smoothstep(.60,.80,fract(c.w*31.));
    s.h-=crack*.020; s.alb*=1.-.75*crack; s.rough+=crack*.4;
    float in1=c.z+.088, g=line(in1,.0085); s.h-=line(in1,.017)*.007;
    float worn=smoothstep(.30,.62,fbm(q*5.+8.));
    s.alb=mix(s.alb,vec3(.72,.47,.19),g*worn); s.metal=mix(s.metal,1.,g*worn); s.rough=mix(s.rough,.34,g);
    float e=smoothstep(-.075,-.022,c.z)*smoothstep(.35,.7,fbm(q*9.)); s.alb+=e*vec3(.055,.045,.09); s.rough+=e*.14; s.h-=e*.006;
    return s;
  }
  float n=fbm(c.xy*9.+c.w*3.); s.alb=mix(vec3(.26,.15,.055),vec3(.66,.43,.18),n); s.metal=1.; s.rough=.30+.25*n; s.h=.004*n-.02; return s;
}
void main(){ S s=surf(vUv*8.); float h=clamp(.5+s.h*5.,0.,.999)*255.;
  oA=vec4(sqrt(clamp(s.alb,0.,1.)),clamp(s.rough,.05,1.)); oB=vec4(floor(h)/255.,fract(h),clamp(s.metal,0.,1.),1.); }
`;
GLSL.BAKE2_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uT;
float H(ivec2 p){ ivec2 z=textureSize(uT,0); p=(p+z)%z; vec4 v=texelFetch(uT,p,0); return (v.r*255.+v.g)/255./5.; }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 e=vec2(16.)/vec2(textureSize(uT,0));
  vec2 g=vec2(H(p+ivec2(1,0))-H(p-ivec2(1,0)),H(p+ivec2(0,1))-H(p-ivec2(0,1)))/e; vec2 n=-g/sqrt(1.+dot(g,g)); n=sign(n)*sqrt(abs(n));
  o=vec4(n*.5+.5,1.,texelFetch(uT,p,0).b); }
`;

// ---------------------------------------------------------------- 경기장 바닥
GLSL.FLOOR_VS = `layout(location=0) in vec3 aPos; layout(location=1) in float aIsle; uniform mat4 uVP; out vec3 vP; flat out int vI; void main(){ vP=aPos; vI=int(aIsle+.5); gl_Position=uVP*vec4(aPos,1.); }`;
/** 맵(map.js)의 자리를 셰이더 상수로. 네 귀퉁이가 똑같으므로 한 귀퉁이만 적고 abs(p) 로 잰다 */
const QUARTER = (list) => list.filter((o) => o.x <= 0 && o.z <= 0).map((o) => ({ ...o, x: -o.x, z: -o.z }));
/** 대륙마다의 어귀를 이어 놓은 것과, 대륙의 첫 어귀와 끝 */
const GATE_LIST = [...GATES].sort((a, b) => a.i - b.i), GATE_SPAN = ISLES.map((_, i) => [GATE_LIST.filter((q) => q.i < i).length, GATE_LIST.filter((q) => q.i <= i).length]);
/** 바닥 셰이더에 넘기는 표: 대륙의 자리와 크기와 종류, 어귀의 묶음, 어귀의 방향 */
const FLOOR_MAP = { isle: ISLES.flatMap((s) => [+F(s.x), +F(s.z), +F(s.r), ['home', 'tower', 'wild', 'moon', 'spring'].indexOf(s.kind)]), span: GATE_SPAN.flat(), gate: GATE_LIST.flatMap((q) => [+F(q.dx), +F(q.dz)]) };
const MIN_OF = (list, f) => list.reduce((s, o) => `min(${s},${f(o)})`, '99.');
GLSL.PLACE = `
float bx(vec2 p,vec2 c,vec2 h){ vec2 d=abs(p-c)-h; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float solidSd(vec2 q){ return ${MIN_OF(QUARTER(WALLS), (o) => `bx(q,vec2(${F(o.x)},${F(o.z)}),vec2(${F(o.hw)},${F(o.hd)}))`)}; }
float roundSd(vec2 q){ return ${MIN_OF(QUARTER(OBSTACLES), (o) => `length(q-vec2(${F(o.x)},${F(o.z)}))-${F(o.r)}`)}; }
float reedSd(vec2 q){ return ${MIN_OF(QUARTER(BUSHES), (o) => `length(q-vec2(${F(o.x)},${F(o.z)}))-${F(o.r)}`)}; }
`;
/** 바닥을 잘게 나눈 칸마다 어떤 문양이 놓이는지 미리 굽는다. 칠할 때는 그 칸에 없는 문양을 셈하지 않는다. PLACE_N 은 칸의 수, 값은 비트의 합: 1 길과 문턱, 2 고리와 빛살, 4 문장, 8 룬 띠, 16 달풀, 32 구조물의 그늘 */
const PLACE_N = [1536, 864], SPAN = `vec2(${F(ARENA.hw + 8)},${F(ARENA.hd + 8)})`;
GLSL.PLACE_FS = GLSL.PLACE + `
in vec2 vUv; out vec4 o; uniform vec4 uIsle[${ISLES.length}]; uniform vec2 uSpan[${ISLES.length}]; uniform vec2 uGate[${GATES.length}];
void main(){ vec2 p=(vUv*2.-1.)*${SPAN}, q=abs(p); const float M=${F(Math.hypot((ARENA.hw + 8) / PLACE_N[0], (ARENA.hd + 8) / PLACE_N[1]) + 0.16)}; int w=0; // M = 칸의 반지름에 선이 번지는 너비를 더한 여유
  for(int i=0;i<${ISLES.length};i++){ vec4 IS=uIsle[i]; vec2 l=p-IS.xy; float R=IS.z, r=length(l), sd=r-R; if(sd>M) continue; int kind=int(IS.w);
    if(kind==0||kind==4){ vec4 J=uIsle[kind==0?(i==0?11:12):(i==11?0:7)]; sd=min(sd,length(p-J.xy)-J.z); }
    float inner=kind==3?${F(WELL_R + 2.6)}:kind==2?4.6:kind==1?4.4:kind==4?3.95:6.4, way=9.;
    if(kind==0||kind==4){ float al=l.x*((IS.x<0.)==(kind==0)?-1.:1.); if(al>-M) way=max(abs(l.y)-1.7,inner-al); if(kind==4&&l.y<M) way=min(way,max(abs(l.x)-1.9,inner+l.y)); }
    ivec2 span=ivec2(uSpan[i]); for(int k=span.x;k<span.y;k++){ vec2 e=uGate[k]; float al=dot(l,e), ac=abs(l.x*e.y-l.y*e.x); if(al<-M) continue; way=min(way,max(ac-1.7,inner-al)); if(sd>-1.1-M&&max(abs(sd+.30)-.17,ac-${F(BRIDGE_W - 0.12)})<M) w|=1; }
    if(way<.4+M) w|=1;
    { float bc=kind==0?9.3:kind==1?6.6:kind==2?7.4:kind==3?12.7:99., bw=kind==3?.78:kind==0?.62:.5, e0=kind==0?6.4:kind==1?4.5:kind==2?4.9:8.3, ray=abs(fract(atan(l.x,l.y)/6.2831853*16.+.5)-.5)*6.2831853/16.*r;
      if(kind!=4&&r>e0-.1-M&&r<bc+bw+.1+M&&(abs(r-bc)<bw+.1+M||ray<.07+M)) w|=2; }
    if(kind==3?abs(r-${F(WELL_R - 4.56 + 5.36)})<.90+M:r<(kind==0?6.36:kind==1?4.34:kind==2?4.64:4.1)+M) w|=4;
    if(sd>-1.7-M) w|=8; }
  if(reedSd(q)<.5+M) w|=16; if(min(solidSd(q),roundSd(q))<.85+M) w|=32; o=vec4(float(w)/255.,0.,0.,1.); }
`;
/** 바닥돌의 넓은 얼룩. 아주 완만해서 성기게 구워 이어도 그대로다 */
GLSL.STAIN_FS = GLSL.NOISE_BAKE + `
in vec2 vUv; out vec4 o; void main(){ o=vec4(fbm3((vUv*2.-1.)*${SPAN}*.13+3.),0.,0.,1.); }
`;
GLSL.RUNE = `
float rune(vec2 p){ vec2 id=floor(p), f=fract(p)-.5; float h=hash12(id+3.); if(h<.12) return 0.; float d=9.;
  vec2 a=vec2(-.16,-.3),b=vec2(-.16,.3),c=vec2(.16,.3),e=vec2(.16,-.3),m=vec2(0.);
  #define SEG(P,Q) { vec2 pa=f-(P),ba=(Q)-(P); d=min(d,length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))); }
  SEG(a,b) if(h>.3) SEG(b,m) if(h>.45) SEG(m,e) if(fract(h*7.)>.5) SEG(c,m) if(fract(h*13.)>.5) SEG(a,e) if(fract(h*23.)>.6) SEG(c,e) if(fract(h*31.)>.65) SEG(b,c)
  return 1.-smoothstep(.02,.055,d); }
`;
GLSL.FLOOR_FS = GLSL.NOISE + GLSL.LIGHT + GLSL.PLACE + GLSL.RUNE + `
in vec3 vP; out vec4 o; uniform sampler2D uA,uB,uRefl,uPlace,uStain; uniform mat4 uReflVP; uniform float uGlow,uTile,uAltar; uniform vec3 uAltarCol; flat in int vI;
uniform vec4 uIsle[${ISLES.length}]; uniform vec2 uSpan[${ISLES.length}]; uniform vec2 uGate[${GATES.length}]; // 대륙의 자리와 크기와 종류, 어귀의 묶음, 어귀의 방향 (셰이더 안의 표는 읽는 데 오래 걸린다)

float px; // 화면 한 점의 크기
float L(float d,float w){ return (1.-smoothstep(w-px,w+px,abs(d)))*min(1.,w/px*1.2); }
float I(float d){ return 1.-smoothstep(-px,px,d); }
float star4(vec2 p,float r,float k){ p=abs(p)/r; return (pow(pow(p.x+1e-4,k)+pow(p.y+1e-4,k),1./k)-1.)*r; }
float g=0.,gr=0.; void gold(float d,float w){ g=max(g,L(d,w)); gr=max(gr,L(d,w+.045)); }
/** 달의 모양 여덟: 그믐에서 보름까지 */
float moon(vec2 q,float R,float k){ float w=sqrt(max(R*R-q.y*q.y,0.)), c=cos(k*.785398), x=k<4.?q.x:-q.x; return I(length(q)-R)*I(c*w-x); }
void main(){
  vec2 p=vP.xz, q=abs(p); px=max(length(fwidth(p))*.62,.002);
  vec3 V=normalize(uEye-vP), N; Surf s; s.emis=vec3(0.); s.wrap=0.; s.spec=.62; s.ao=1.;
  vec2 uv=p/(uTile*8.); vec4 A=texture(uA,uv), B=texture(uB,uv); vec2 n=B.xy*2.-1.; n*=abs(n);
  vec2 cell=p/${SPAN}*.5+.5; int here=int(texelFetch(uPlace,ivec2(cell*vec2(${PLACE_N}.)),0).r*255.+.5); // 이 칸에 놓인 문양
  float big=textureLod(uStain,cell,0.).r; s.alb=A.rgb*A.rgb*mix(.70,1.30,big); s.rough=A.a; s.metal=B.a;
  vec4 IS=uIsle[vI]; int kind=int(IS.w); vec2 l=p-IS.xy; float R=IS.z, r=length(l), sd=r-R, an=(here&14)!=0?atan(l.x,l.y):0., pol=0.; if(kind==0||kind==4){ vec4 J=uIsle[kind==0?(vI==0?11:12):(vI==11?0:7)]; float o2=length(p-J.xy)-J.z; if(kind==4&&o2<0.) discard; sd=min(sd,o2); } /* 본진과 집은 한 덩어리의 바닥이다 */ vec3 polC=vec3(.045,.026,.098), T=IS.x*uSide<0.?vec3(.16,.36,1.):vec3(1.,.13,.10); // pol = 줄눈 없이 갈아 낸 돌
  // 1. 다리에서 대륙 가운데로 이어지는 길과 어귀의 문턱
  float way=9., rd=9.; if((here&31)!=0){ if((here&1)!=0){ float inner=kind==3?${F(WELL_R + 2.6)}:kind==2?4.6:kind==1?4.4:kind==4?3.95:6.4;
    if(kind==0||kind==4){ float al=l.x*((IS.x<0.)==(kind==0)?-1.:1.); if(al>0.) way=max(abs(l.y)-1.7,inner-al); if(kind==4&&l.y<0.) way=min(way,max(abs(l.x)-1.9,inner+l.y)); } // 본진 타워에서 집으로, 집에서 상점으로 가는 길
    vec2 d=vec2(0.,1.); float al=-1.; ivec2 span=ivec2(uSpan[vI]); for(int k=span.x;k<span.y;k++){ vec2 e=uGate[k]; float t=dot(l,e); if(t>al) al=t, d=e; }
    if(al>=0.){ float ac=abs(l.x*d.y-l.y*d.x);
      way=min(way,max(ac-1.7,inner-al)); float th=max(abs(sd+.30)-.17,ac-${F(BRIDGE_W - 0.12)}), ch=abs(fract((al-ac*.55-uTime*.35)/.8)-.5)-.07;
      if(max(ac-1.2,inner+.25-al)<0.&&sd<-.75) s.emis+=vec3(.30,.42,1.5)*I(ch*.8)*.52*smoothstep(inner,inner+.8,al);
      if(sd>-1.1){ gold(th,.028); float ru=rune(vec2((l.x*d.y-l.y*d.x)*2.4+32.,(sd+.47)/.34)); s.emis+=vec3(.45,.62,1.8)*I(th)*(ru*.9+.06)*(.8+.2*sin(uTime*2.+al)); } }
    float in0=I(way); pol=in0; polC=vec3(.045,.026,.098); if(in0>0.) polC=mix(vec3(.020,.012,.046),vec3(.070,.040,.150),smoothstep(.30,.75,fbm3(p*1.1+vec2(fbm3(p*.8)*2.)))); if(way<.4&&sd<-.62){ gold(way+.10,.036); if(way<0.) gold(way+.24,.011); } }
  if((here&2)!=0){ float bc=kind==0?9.3:kind==1?6.6:kind==2?7.4:kind==3?12.7:99., bw=kind==3?.78:kind==0?.62:.5, e0=kind==0?6.4:kind==1?4.5:kind==2?4.9:8.3, e=r-bc, open=smoothstep(.02,.10,way);
    if(open>0.&&kind!=4&&r>e0-.1&&r<bc+bw+.1){ // 고리: 별과 마름모가 번갈아 놓인 띠, 안쪽으로 뻗는 금빛 빛살
      float cnt=kind==3?40.:kind==0?28.:24., k=an/6.2831853*cnt+cnt, id=floor(k), h=(fract(k)-.5)*6.2831853/cnt*bc, od=mod(id,2.), in0=I(abs(e)-bw)*open; vec2 c=vec2(h,e);
      pol=max(pol,in0); if(in0>0.) polC=mix(polC,vec3(.013,.009,.030)+(kind<2?T*.020*fbm3(p*1.9):vec3(0.))+vec3(.020,.012,.045)*fbm3(p*2.7),in0); g*=1.-in0; gr*=1.-in0; g=max(g,(L(abs(e)-bw,.045)+L(abs(e)-bw+.12,.012))*open);
      float a=star4(c,bw*.66,.5), d=(abs(c.x)+abs(c.y))*.7071-bw*.26; g=max(g,(od<.5?I(a):L(d,.02))*open); vec3 em=kind<2?T:vec3(.42,.36,1.2); s.emis+=em*in0*(od<.5?0.:I(d+.05))*(.20+.08*sin(uTime*1.5+id));
      float q=abs(fract(an/6.2831853*16.+.5)-.5)*6.2831853/16.*r, ray=max(q-.055*smoothstep(bc-bw,e0,r)-.012,max(e0-r,r-bc+bw)); g=max(g,I(ray)*.85*open*step(r,bc-bw)); } }
  // 2. 섬마다 다른 문장
  if((here&4)==0){} else if(kind==0||kind==1){ // 본진과 타워 섬: 진영의 별
    float f=kind==0?2.05:1.4; vec2 c=l/f; float cr=r/f; if(cr<3.1){ float in0=I((cr-3.05)*f); g*=1.-in0; gr*=1.-in0; pol=max(pol,in0); polC=mix(polC,vec3(.014,.010,.030)+T*.030*fbm3(p*1.6),in0);
      gold((cr-3.0)*f,.05); gold((cr-2.82)*f,.014); gold((cr-2.05)*f,.022); float a=star4(c,1.95,.5), b=star4(mat2(.7071,.7071,-.7071,.7071)*c,1.25,.55), ca=atan(c.x,c.y); g=max(g,I(a*f)); gr=max(gr,I(a*f-.06)); g=max(g,L(b*f,.018)*(1.-I(a*f)));
      float ru=rune(vec2(ca*36./6.2831853+36.,(cr-2.20)/.46))*step(2.20,cr)*step(cr,2.66); g=max(g,ru*.8); s.emis+=T*(ru*.35+I(b*f)*(1.-I(a*f))*.10+L((cr-3.0)*f,.05)*.14)*(.8+.2*sin(uTime*1.7+cr*3.)); } }
  else if(kind==2){ // 달풀 섬: 여덟 잎 장미창
    l/=1.6; r/=1.6; if(r<2.9){ float in0=I(r-2.75); g*=1.-in0; gr*=1.-in0; pol=max(pol,in0); float m=fbm(p*.9+fbm3(p*.7)*2.); polC=mix(polC,mix(vec3(.010,.009,.024),vec3(.040,.040,.110),smoothstep(.3,.75,m)),in0); gold(r-2.70,.05); gold(r-2.52,.014); gold(r-1.62,.024);
      float k=an/6.2831853*8.+.5, id=floor(k), ca=id*.785398; vec2 c=l-vec2(sin(ca),cos(ca))*2.07; float mr=length(c); gold(mr-.40,.018); vec2 lq=vec2(c.x,-c.y); float lit=moon(lq,.33,mod(id+8.,8.)); polC=mix(polC,vec3(.006,.005,.016),I(mr-.38)); polC=mix(polC,mix(vec3(.38,.33,.52),vec3(.78,.72,.86),fbm3(lq*5.+id*7.)),lit); s.emis+=vec3(.40,.45,1.1)*lit*.14;
      float a=star4(l,1.5,.52), b=star4(mat2(.7071,.7071,-.7071,.7071)*l,1.15,.52); g=max(g,max(I(a),L(b,.018))); gr=max(gr,I(a-.05)); s.emis+=vec3(.25,.35,1.2)*I(b)*(1.-I(a))*(.14+.08*sin(uTime*1.3)); } }
  else if(kind==4){ // 집: 물결이 번지는 생명의 샘
    if(r<4.1){ float in0=I(r-3.95); g*=1.-in0; gr*=1.-in0; pol=max(pol,in0); polC=mix(polC,vec3(.010,.009,.026)+T*.045*fbm3(p*1.5+vec2(0.,uTime*.06)),in0); gold(r-3.85,.05); gold(r-3.66,.014); gold(r-2.78,.022);
      float ru=rune(vec2(an*40./6.2831853+40.,(r-2.98)/.46))*step(2.98,r)*step(r,3.44), a=star4(l,2.6,.5), b=star4(mat2(.7071,.7071,-.7071,.7071)*l,1.55,.55), rip=pow(.5+.5*sin(r*5.-uTime*1.7),7.); g=max(g,max(ru*.8,max(I(b),L(a,.022)))); gr=max(gr,I(b-.05));
      s.emis+=T*(ru*.35+rip*.16*smoothstep(2.75,.6,r)+.07*I(a)*(1.-I(b))); } }
  else { // 가운데 섬: 원판의 우물을 두르는 달의 고리
    const float O=${F(WELL_R - 4.56)}; r-=O; if(r<6.2){ float in0=I(abs(r-5.32)-.70); pol=max(pol,in0); float m=fbm(p*.9+fbm3(p*.7)*2.); vec3 dk=mix(vec3(.010,.007,.022),vec3(.052,.030,.108),smoothstep(.32,.74,m)); dk=mix(dk,vec3(.34,.26,.55),(1.-smoothstep(.0,.020,abs(m-.5)))*.45); polC=mix(polC,dk,in0); g*=1.-in0; gr*=1.-in0; gold(r-6.0,.05); gold(r-5.86,.013); gold(r-4.86,.030);
      float k=an/6.2831853*8.+.5, id=floor(k), ca=id*.785398; vec2 c=l-vec2(sin(ca),cos(ca))*(5.36+O), lq=vec2(c.x,-c.y); float mr=length(c); gold(mr-.50,.022); float lit=moon(lq,.42,mod(id+8.,8.)); polC=mix(polC,vec3(.006,.005,.016),I(mr-.48)); polC=mix(polC,mix(vec3(.38,.33,.52),vec3(.78,.72,.86),fbm3(lq*5.+id*7.)),lit); s.emis+=vec3(.62,.50,1.05)*lit*(.06+uAltar*.85);
      float ha=abs(fract(k)); ha=min(ha,1.-ha)*.785398*(5.36+O); vec2 h=vec2(ha,r-5.36); float s2=star4(h,.46,.55); g=max(g,I(s2)); gr=max(gr,I(s2-.05)); float tick=step(.80,cos(an*72.))*step(4.62,r)*step(r,4.80); g=max(g,tick*.9); s.emis+=uAltarCol*uAltar*(L(r-4.86,.06)*1.2+tick*.8+in0*.05); } }
  // 3. 가장자리의 룬 띠. 다리 어귀에서는 끊긴다
  if((here&8)!=0){ float e=sd+.92; if(sd>-1.7&&way>.1){ float in0=I(abs(e)-.30); pol=max(pol,in0); polC=mix(polC,vec3(.016,.010,.034)*(.7+.9*fbm3(p*2.2)),in0); gold(abs(e)-.30,.024); gold(abs(e)-.40,.009);
      float ru=rune(vec2(an*R*2.2+64.,e/.52+.5))*step(abs(e),.25); g=max(g,ru*.8); s.emis+=vec3(.42,.20,1.1)*ru*(.10+.10*sin(uTime*1.1+an*R*.7)); }
    gold(sd+.10,.04); s.ao*=mix(.45,1.,smoothstep(.0,-.7,sd)); }
  // 4. 달풀 둘레
  if((here&16)!=0) rd=reedSd(q); if(rd<.5){ gold(rd-.14,.032); gold(rd-.27,.010); float in0=I(rd-.12); g*=1.-I(rd-.10); gr*=1.-I(rd-.10); pol=max(pol,in0); float so=fbm3(p*3.4); polC=mix(polC,vec3(.006,.007,.016)+vec3(.010,.022,.050)*so,in0); s.rough=mix(s.rough,.85,in0); s.emis+=vec3(.05,.10,.42)*in0*so*so*(.5+.3*sin(uTime*1.3+p.x)); } }
  // 갈아 낸 돌과 금을 얹는다
  float keep=1.-pol; s.alb=mix(s.alb,polC,pol); s.metal*=keep; n*=mix(1.,.10,pol); if(rd>.12&&pol>0.) s.rough=mix(s.rough,.085+.10*fbm3(p*4.+7.),pol);
  s.alb*=1.-.72*gr*(1.-g); if(g>0.){ float gn=fbm3(p*5.), worn=.78+.22*smoothstep(.25,.5,fbm3(p*2.3+11.)); s.alb=mix(s.alb,mix(vec3(.56,.34,.12),vec3(1.,.72,.34),gn),g*worn); s.metal=mix(s.metal,1.,g*worn); s.rough=mix(s.rough,.20+.14*gn,g); }
  // 구조물이 드리우는 어둠
  if((here&32)!=0){ float so=min(solidSd(q),roundSd(q)); s.ao*=mix(.30,1.,smoothstep(-.05,.85,so)); s.alb*=mix(.55,1.,smoothstep(.0,.5,so)); }
  N=normalize(vec3(n.x*1.1,sqrt(max(1.-dot(n,n),.05)),n.y*1.1));
  vec4 rq=uReflVP*vec4(vP,1.); vec2 sc=rq.xy/rq.w*.5+.5+N.xz*vec2(.05,-.05); vec4 rf=textureLod(uRefl,sc,s.rough*5.); vec3 refl=rf.rgb/max(rf.a,.004); float ra=clamp(rf.a,0.,1.);
  float sh=shadowAt(vP,vec3(0.,1.,0.));
  s.emis*=uGlow; vec3 c=shade(s,vP,N,V,sh,refl,ra);
  { vec3 Nc=normalize(mix(vec3(0.,1.,0.),N,.22)); float f=.04+.96*pow(1.-max(dot(Nc,V),0.),5.); vec3 e=envMap(reflect(-V,Nc),.09)*(f*1.5+.02)*mix(.5,1.,sh)*mix(1.,.16,uNight); e=mix(e,refl*(.24+f),ra); c=c*(1.-f)*(1.-.35*ra)+e*s.ao; }
  { vec3 b=max(c-s.emis,0.); float l=max(b.r,max(b.g,b.b)), t=mix(.11,.55,s.metal), h=max(l-t,0.); c-=b*(1.-(min(l,t)+h/(1.+h*mix(7.,1.6,s.metal)))/max(l,1e-4)); } // 달이 비쳐 돌이 허옇게 뜨지 않게
  o=vec4(c,1.);
}
`;
/** 원판의 우물을 덮은 두꺼운 유리 여덟 장. 위에 선 것들이 비치고 그림자가 얹히며, 테두리로 갈수록 유리의 두께가 푸르게 드러난다 */
GLSL.LID_FS = GLSL.NOISE + GLSL.LIGHT + `
in vec3 vP; flat in int vI; out vec4 o; uniform sampler2D uRefl; uniform mat4 uReflVP; uniform float uLid; // 1 닫힘, 0 열림. 테두리에서 가운데로 닫힌다
void main(){
  float r=length(vP.xz), px=max(fwidth(r),.002), iris=mix(6.5,1.1,uLid); if(r<iris) discard; vec3 V=normalize(uEye-vP); float an=atan(vP.x,vP.z)*8./6.2831853+.5-.5, id=floor(an+.5), k=(an-id); // 금살은 반 칸 어긋나 있다
  float rib=(.5-abs(k))*6.2831853/8.*r-.05, edge=min(rib,min(r-${F(1.38 + 0.18)},${F(6.3 - 0.05)}-r)); // 유리 가장자리까지의 거리
  float n=fbm3(vP.xz*.55+4.)-.5; vec2 tilt=vec2(sin(id*2.4+1.),cos(id*3.7))*.018; vec3 N=normalize(vec3(n*.03+tilt.x,1.,n*.025+tilt.y));
  float bev=smoothstep(.17,.0,edge); // 갈아 낸 모서리는 안쪽으로 기울어 빛을 잡는다
  vec2 dir=normalize(vP.xz); vec3 Nb=normalize(vec3(-dir.x*.55,1.,-dir.y*.55)); N=normalize(mix(N,Nb,bev*step(edge,.17)*.6));
  float f=.04+.96*pow(1.-max(dot(N,V),0.),5.), sh=shadowAt(vP,vec3(0.,1.,0.));
  vec4 rq=uReflVP*vec4(vP,1.), rf=textureLod(uRefl,rq.xy/rq.w*.5+.5+N.xz*.06,0.); vec3 refl=rf.rgb/max(rf.a,.004);
  vec3 e=envMap(reflect(-V,N),.03)*(f*1.7+.035)*mix(1.,.25,uNight); e=mix(e,refl*(.40+f),clamp(rf.a,0.,1.));
  // 비스듬히 스치는 빛 두 줄: 판유리의 광택
  float d=dot(vP.xz,vec2(.80,-.60))+id*1.7, q=fract(d*.16+.1), sheen=smoothstep(.0,.02,q)*smoothstep(.19,.17,q)+.6*smoothstep(.23,.24,q)*smoothstep(.285,.275,q);
  e+=vec3(.50,.58,1.)*sheen*.055*mix(1.,.4,uNight);
  // 두께: 가장자리의 푸른 빛과 서리
  float rim=exp(-max(edge,0.)*5.5), frost=smoothstep(.35,.75,fbm3(vP.xz*5.+9.))*exp(-max(edge,0.)*3.2);
  e+=vec3(.16,.26,.80)*rim*.30+vec3(.45,.50,.85)*frost*.07;
  float line=(1.-smoothstep(.010,.010+px*1.5,abs(edge-.17)))*.5+(1.-smoothstep(.012,.012+px*1.5,abs(r-3.9)))*.35*step(.0,edge); e+=vec3(.75,.80,1.2)*line*.30;
  float a=.13+.10*rim+.46*(1.-sh)+.12*frost; vec3 tint=vec3(.020,.022,.075)*a; e=e*mix(.45,1.,sh)+tint;
  e+=vec3(.85,.62,1.9)*exp(-(r-iris)*7.)*(1.-smoothstep(.94,1.,uLid))*2.2;
  o=vec4(e,clamp(a,0.,1.));
}
`;
// ---------------------------------------------------------------- 말, 무기, 기둥과 벽
GLSL.PIECE_VS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aMat;
layout(location=4) in vec4 iP; layout(location=5) in vec4 iA; layout(location=6) in vec4 iB; layout(location=7) in vec4 iC; layout(location=8) in vec4 iD;
invariant gl_Position; uniform mat4 uVP; uniform float uMirror,uTime; uniform vec2 uOff; out vec3 vP,vN,vMat,vL; out vec2 vUv; flat out vec4 vA,vI,vD;
vec3 rx(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c); }
vec3 rz(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z); }
vec3 ry(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); }
float glassR(float y){ return .05+.56*sin(min(1.,y*1.12)*1.7593)*(1.-.16*smoothstep(.72,1.,y)); }
void main(){
  vec3 p=aPos,n=aNrm; float m=aMat.x, t=uTime+iA.w*17.;
  bool body=m<9.||m==12.||m==13., base=m==7.||m==13.||(m==2.&&aPos.y<.105&&length(aPos.xz)>.2);
  if(m==30.){ // 모래시계의 모래. iD.x 찬 정도, iD.y 0 위쪽 1 아래쪽
    float f=clamp(iD.x,0.,1.), e=aMat.y, H; if(iD.y<.5){ H=.93*pow(f,.42); float y=aUv.y*H; p=vec3(aPos.x*glassR(y)*e,y-.16*min(1.,f*3.)*(1.-e)*step(.999,aUv.y)*step(H*.0+.02,H),aPos.z*glassR(y)*e); }
    else { H=.80*pow(f,.75); float y=.97-aUv.y*H; p=vec3(aPos.x*glassR(y)*e,-y+.13*min(1.,f*4.)*(1.-e),aPos.z*glassR(y)*e); } if(f<.004) p=vec3(0.); }
  if(iD.z<.5&&body){ // 말: 숨쉬기, 옷자락, 기울기
    if(m==8.){ if(iD.x<.01) p=vec3(0.); else { float a=uTime*.8+iA.w*6.; p.y-=1.36; p=ry(p*iD.x,a); n=ry(n,a); p.y+=1.36+.03*sin(t*1.7); } }
    if((m==0.||m==1.||m==12.)&&iD.z>.1){ float w=clamp((.66-p.y)*1.7,0.,1.); w*=w; p.x+=w*.014*sin(t*1.5+p.y*7.+p.z*3.); p.z+=w*.012*cos(t*1.25+p.x*6.)-w*iD.w*.12*(1.+.2*sin(t*9.+p.x*9.)); } // 미니언: 섀도우즈의 말처럼 잔잔히 흔들린다
    else if(m==0.||m==1.||m==12.){ float w=clamp((.66-p.y)*1.7,0.,1.); w*=w; float an=atan(p.x,p.z); p.xz*=1.+w*(.07*sin(an*3.+t*2.1)+.05*sin(an*5.-t*2.9)); p.y-=w*.07*(.5+.5*sin(an*4.+t*2.4)); p.x+=w*.030*sin(t*1.5+p.y*7.+p.z*3.); p.z+=w*.026*cos(t*1.25+p.x*6.)-w*iD.w*.24*(1.+.25*sin(t*9.+p.x*9.)); }
    if(m==6.){ float w=aUv.x; p.y+=w*.035*sin(t*2.1-w*5.); p.z+=w*.05*sin(t*1.7-w*4.)-w*iD.w*.34; p.x+=w*.02*cos(t*1.9-w*4.); }
    if(m==5.){ float b=fract(t*.21); float k=1.-.92*(smoothstep(.0,.012,b)-smoothstep(.02,.034,b)); p.y=mix(.845,p.y,k); }
    if(!base){ float br=1.+.010*sin(t*1.6); p.y=(p.y-.1)*br*iB.w+.1; p.xz*=2.-iB.w-(br-1.); p.y-=.1; p=rx(p,iB.y); p=rz(p,iB.z); n=rx(n,iB.y); n=rz(n,iB.z); p.y+=.1; }
  } else { if(m==27.){ float w=aUv.y*aUv.y; vec2 q=iP.xz+p.xz; p.x+=w*(.10*sin(uTime*1.3+q.x*.7+q.y*.4)+.04*sin(uTime*3.1+q.y*2.+aPos.x*9.)); p.z+=w*(.08*cos(uTime*1.1+q.y*.6-q.x*.3)+.03*sin(uTime*2.7+q.x*2.)); }
    if(m==34.){ float w=clamp(p.y-.3,0.,3.5)*.016; p.x+=w*sin(uTime*.8+iP.x*.6+p.y*.9); p.z+=w*cos(uTime*.67+iP.z*.5+p.x); } // 나뭇잎은 바람에 천천히 일렁인다
    if(m==11.){ float a=uTime*.6+iA.w*9.; p=ry(p,a); n=ry(n,a); } p*=vec3(1.,iB.w,1.); p=rz(p,iB.z); n=rz(n,iB.z); p=rx(p,iB.y); n=rx(n,iB.y); }
  vL=p; p=ry(p*iP.w,iB.x); n=ry(n,iB.x); p+=iP.xyz;
  vP=p; vN=n; vMat=aMat; vUv=aUv; vA=iA; vI=iC; vD=iD; if(uMirror>.5) p.y=-p.y; gl_Position=uVP*vec4(p,1.); if(uOff!=vec2(0.)){ if(iA.w<7.) gl_Position=vec4(2.,2.,2.,1.); else gl_Position.xy+=uOff; }
}
`;
/** 잎 달린 가지의 모양. 양수면 잎 안쪽이다. uv.x 는 빛깔 + 가로 자리, uv.y 는 세로 자리에 갈래를 더한 것: 0 넓은 잎, 2 바늘잎, 4 고사리, 6 풀잎, 음수는 속. q 줄기에서 잎끝까지, r 잎맥에서 가장자리까지, id 잎의 번호 */
GLSL.LEAFY = `
float leafy(vec2 uv,out float q,out float r,out float id){ q=0.; r=1.; id=0.; if(uv.y<-.25) return 1.; float k=floor((uv.y+.5)*.5), t=uv.y-2.*k, u=(fract(uv.x)-.5)/.45, a=abs(u); if(k>2.5){ q=.5; return 1.; }
  float rows=k<.5?3.:k<1.5?5.:7., lean=k<.5?1.15:k<1.5?1.7:1.1, W=pow(max(sin(3.1416*clamp(k<.5?.16+.80*t:.20+.78*t,0.,1.)),0.),k<.5?.5:.7), y=t*rows-a*lean+step(0.,u)*.5; id=floor(y)*2.+step(0.,u); r=abs(fract(y)-.5)*2.; q=a/max(W,.02);
  float w=q<1.?pow(1.-q,.6)*(.50+1.25*q):0.; return max(w*(k<.5?1.05:1.15)-r,(k<.5?.07:.10)*(1.15-t)-a); }
`;
GLSL.PIECE_FS = GLSL.NOISE + GLSL.LIGHT + GLSL.BUMP + GLSL.LEAFY + `
in vec3 vP,vN,vMat,vL; in vec2 vUv; flat in vec4 vA,vI,vD; out vec4 o; uniform float uMirror,uGlow;
/** 바닥돌과 같은 대리석: 깊은 보랏빛 결, 흰 실금, 드문 금맥. 입체의 어느 면에서도 이어진다 */
void marble(inout Surf s, vec3 P, float k){
  vec2 q=P.xz*k+P.y*vec2(.93,-.67)*k; float w1=fbm3(q*1.15+3.), w=fbm(q*.85+w1*2.2), w2=fbm3(q*2.4+w*1.4+9.);
  s.alb=mix(vec3(.013,.009,.028),vec3(.062,.038,.124),smoothstep(.28,.72,w)); s.alb=mix(s.alb,vec3(.16,.105,.29),smoothstep(.56,.86,w2)*.55);
  float vein=(1.-smoothstep(.0,.020,abs(w-.5)))*smoothstep(.35,.6,w1), fine=1.-smoothstep(.0,.014,abs(w2-.52));
  s.alb=mix(s.alb,vec3(.42,.33,.66),vein*.6); s.alb=mix(s.alb,vec3(.28,.20,.38),fine*.25);
  float gv=0.; if(w1>.52) gv=(1.-smoothstep(.0,.007,abs(fbm(q*1.05+w2*.8+21.)-.47)))*smoothstep(.52,.62,w1); s.alb=mix(s.alb,vec3(.86,.56,.22),gv); s.metal=gv; s.rough=.09+.30*w2*w2+.10*w; }
float star4(vec2 p,float r){ p=abs(p)/r; return (pow(pow(p.x+1e-4,.55)+pow(p.y+1e-4,.55),1./.55)-1.)*r; }
void main(){
  if(uMirror>.5&&vP.y<.0) discard;
  float m=floor(vMat.x+.5), real=vI.z, flash=vI.x, dz=vI.y, ghost=vI.w; vec3 V=normalize(uEye-vP), N=normalize(vN);
  if(uMirror>.5) V=normalize(vec3(uEye.x,-uEye.y,uEye.z)-vP);
  if(ghost>0.){ float q=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(q<ghost) discard; }
  bool front=gl_FrontFacing!=(uMirror>.5);
  float dn=1.; if(dz>0.){ dn=grain3(vL*vec3(9.,7.,9.)+vA.w*31.)*.75+vL.y*.22; if(dn<dz*1.1) discard; }
  vec3 team=vA.rgb, teamHi=mix(team,vec3(1.),.30), cloth=team*.115+vec3(.008,.007,.012), GOLD=vec3(1.,.70,.33);
  bool pawn=vD.z>.1&&vD.z<.4; if(pawn&&real<.5){ bool red=team.r>team.b; team=red?vec3(1.,.055,.045):vec3(.10,.24,1.); teamHi=red?vec3(1.,.34,.22):vec3(.36,.62,1.); cloth=red?vec3(.125,.014,.026):vec3(.036,.034,.120); } // 미니언은 섀도우즈의 말과 같은 색
  Surf s; s.emis=vec3(0.); s.wrap=0.; s.metal=0.; s.ao=vMat.z; s.alb=cloth; s.rough=.7; s.spec=1.; vec3 extra=vec3(0.);
  vec3 SP=vD.z>1.5&&vD.z<2.5?vL+vA.w*vec3(37.,0.,37.):vP; // 움직이는 땅에서는 무늬가 땅에 붙어 다닌다
  bool stone=vD.z>.5&&vD.z<1.5, fabric=!stone&&(m==0.||m==1.||m==6.||m==12.);
  float hem=0.; if(fabric){ s.spec=.35; if(!front) N=-N; if(m!=6.&&!pawn){ hem=smoothstep(.40,.10,vL.y); if(grain3(vec3(vL.x*9.,vL.y*6.+uTime*1.1,vL.z*9.)+vA.w*20.)<hem*.78) discard; } }
  if(stone&&m!=20.&&m!=3.&&m!=5.){ // 석상
    if(m==8.) discard; if(dot(N,V)<0.) N=-N; float n=fbm3(vL.xy*5.+vL.z*4.), c=smoothstep(.05,.0,abs(fbm3(vL.xy*3.+vL.zx*2.)-.5)); s.alb=mix(vec3(.030,.024,.050),vec3(.125,.105,.170),n)*(1.-.5*c); s.rough=.55; if(m==2.){ s.alb=GOLD*.7; s.metal=1.; s.rough=.34; } N=bump(N,vP,n*.02,1.); if(m==4.) s.alb*=.1; }
  else if(m==0.){
    float e=vMat.y;
    if(front){
      vec2 q=vUv*vec2(1.,1.6); float n=fbm3(q*vec2(3.,5.)+vA.w*7.), fold=mix(vnoise(vec2(vUv.x*3.4+vA.w*3.,vUv.y*1.4)),vnoise(vec2(vUv.x*7.3+vA.w*5.,vUv.y*2.1+4.)),.35);
      vec2 dm=vec2(vUv.x*3.8,vUv.y*7.); vec2 df=abs(fract(dm)-.5); float d1=abs(df.x+df.y-.40), d2=df.x+df.y; float pat=max(smoothstep(.045,.015,d1),smoothstep(.10,.06,d2)), pf=1.-smoothstep(.10,.30,fwidth(dm.x)+fwidth(dm.y)); pat*=pf;
      s.alb=cloth*(.35+1.35*n)*(.72+.56*fold)+team*.05*pat; s.rough=.66-.26*pat-.10*fold; s.wrap=.25; s.spec=.35+.5*pat;
      N=normalize(N-slope(N,vP,fold)*.060);
      float g1=1.-smoothstep(.034,.040,e), g2=smoothstep(.050,.054,e)*(1.-smoothstep(.060,.064,e)), g=max(g1,g2); if(g>.5) N=normalize(vN);
      vec3 ge=slope(N,vP,e); N=normalize(N+ge*g1*clamp((e-.019)/.019,-1.,1.)*.95);
      s.alb=mix(s.alb,GOLD,g); s.metal=g; s.rough=mix(s.rough,.28,g);
      float fr=pow(1.-max(dot(N,V),0.),3.); extra=team*fr*.34*(1.-g)+team*.016*(1.-g);
    } else { float depth=clamp(e*7.,0.,1.); s.alb=team*mix(.40,.012,sqrt(depth)); s.rough=.40; s.ao*=mix(1.,.15,depth); extra=team*.09*(1.-depth); float g=1.-smoothstep(.030,.036,e); s.alb=mix(s.alb,GOLD*.8,g); s.metal=g; s.rough=mix(s.rough,.30,g); extra*=1.-g; }
  } else if(m==1.){ float fo=vnoise(vec2(vUv.x*4.,vUv.y*1.2)); N=normalize(N-slope(N,vP,fo)*.05); s.alb=cloth*(.20+.5*fo); s.rough=.75; s.ao*=.8; extra=team*.06*pow(1.-max(dot(N,V),0.),3.); }
  else if(m==2.||m==8.){ if(dot(N,V)<0.) N=-N; float n=fbm3(vL.xy*24.+vL.z*17.); s.alb=GOLD*(.80+.30*n); s.metal=1.; s.rough=.24+.18*n; extra=GOLD*.035; if(m==8.) extra=GOLD*.55; }
  else if(m==3.){ float f=pow(1.-max(dot(N,V),0.),2.); vec3 g=mix(team,vec3(1.,.62,.12),real); s.alb=g*.3; s.rough=.06; extra=g*(.9+1.6*f)+g*2.6*pow(.5+.5*sin(uTime*1.6+vA.w*20.),12.); }
  else if(m==4.){ float f=pow(1.-max(dot(N,V),0.),2.5); s.alb=vec3(.002); s.rough=.9; s.ao=.1; extra=mix(team,vec3(1.,.6,.15),real)*f*.012; }
  else if(m==5.){ vec3 g=mix(teamHi,vec3(1.,.74,.26),real); float k=max(dot(N,V),0.); extra=g*(2.3+2.8*k*k)+vec3(.55)*pow(k,8.); s.alb=vec3(0.); }
  else if(m==6.){ s.alb=team*.5; s.rough=.3; s.wrap=.5; extra=team*.30+teamHi*.35*pow(1.-abs(dot(N,V)),2.); }
  else if(m==12.){ float e=vMat.y; s.alb=mix(team*.40,cloth,smoothstep(.0,1.,vUv.y)*.6)*(.7+.6*fbm3(vec2(vUv.x*3.,vUv.y*9.))); s.rough=.50; float g=1.-smoothstep(.012,.015,e); s.alb=mix(s.alb,GOLD,g); s.metal=g; s.rough=mix(s.rough,.22,g); extra=team*.10*(1.-g); }
  else if(m==7.){ s.alb=vec3(.02); s.rough=.2; vec3 g=mix(team,vec3(1.,.62,.14),real); float p=.65+.35*sin(uTime*1.8+vA.w*30.); if(vL.y<.0985&&vL.y>.05) extra=g*(1.9+1.6*p)*(1.+1.6*vD.y); }
  else if(m==13.){ float n=fbm3(vL.xz*16.+vL.y*31.); s.alb=mix(vec3(.022,.018,.034),vec3(.060,.050,.085),n); s.rough=.16+.3*n; s.metal=.35; }
  else if(m==9.){ float n=grain3(vL*7.), v=1.-smoothstep(.0,.09,abs(grain3(vL*4.3+5.)-.5)), f=pow(1.-max(dot(N,V),0.),2.5), low=smoothstep(.75,.0,vL.y);
    s.alb=mix(vec3(.012,.008,.026),vec3(.050,.024,.105),n); s.rough=.07+.12*n; float p=.7+.3*sin(uTime*1.4+vL.y*4.+vA.w*9.); vec3 g=mix(vec3(.40,.10,1.35),team*1.5,vD.y); extra=g*(low*low*.42*p+v*.60*p*low+f*.30); }
  else if(m==10.){ bool big=vD.z>1.5&&vD.z<2.5; float n=grain3(vL*(big?2.6:18.)); s.alb=mix(vec3(.025,.02,.035),vec3(.10,.080,.15),n); s.rough=.62;
    if(big){ float ly=vL.y*2.6+grain3(vL*.55)*2.4, b=vnoise(vec2(ly,3.)), e=smoothstep(.40,.50,fract(ly))*smoothstep(.62,.50,fract(ly)); s.alb*=.85+1.3*b; s.alb+=vec3(.045,.030,.085)*e*n; s.ao*=1.-.35*e; s.spec=.45; s.rough=.72; N=bump(N,vP,grain3(vL*2.9)*.11+grain3(vL*5.3)*.022+b*.03,.8);
    float mo=smoothstep(.55,.85,N.y+n*.25-.12)*smoothstep(-1.3,-.2,vL.y); s.alb=mix(s.alb,vec3(.018,.044,.060)*(.6+n),mo*.8); } }
  else if(m==31.){ // 대륙의 들: 달빛 이끼와 드러난 바위, 드문드문 빛나는 별꽃
    vec2 q=vL.xz+vA.w*37.; float a=fbm3(q*.62+3.), b=fbm3(q*2.7+a*2.), f=vnoise(q*17.)*.6+vnoise(q*39.)*.4, st=smoothstep(.50,.62,a+.55*(1.-abs(N.y))-.06); if(dot(N,V)<0.) N=-N;
    vec3 moss=mix(vec3(.007,.017,.030),vec3(.040,.092,.120),b*b*1.7)*(.45+1.1*f)+vec3(.012,.004,.034)*a, rk=mix(vec3(.030,.024,.046),vec3(.125,.100,.180),b); s.alb=mix(moss,rk,st); s.rough=mix(.86,.60,st); s.wrap=.3*(1.-st); s.spec=.4; N=bump(N,vP,f*.045*(1.-st)+b*.09,1.);
    vec2 c=floor(q*2.3), g=fract(q*2.3)-.5-(vec2(hash12(c),hash12(c+7.))-.5)*.6; float k=hash12(c+13.); extra=mix(vec3(.20,.55,1.3),vec3(.75,.35,1.5),hash12(c+3.))*step(.86,k)*(exp(-dot(g,g)*210.)*1.9+exp(-dot(g,g)*22.)*.05)*(1.-st)*(.8+.4*sin(uTime*1.3+k*60.)); }
  else if(m==32.){ // 갈라진 면: 바위 속을 흐르는 빛
    float n=grain3(vL*2.6), w=grain3(vL*vec3(1.6,2.6,1.6)+n*1.6), v=1.-smoothstep(.0,.055,abs(w-.5)), v2=1.-smoothstep(.0,.05,abs(grain3(vL*4.4+7.)-.5)); s.alb=mix(vec3(.022,.017,.034),vec3(.095,.070,.145),n); s.rough=.5; N=bump(N,vP,n*.14,1.);
    extra=mix(vec3(.34,.13,1.25),vec3(1.7,.40,.10),clamp(vD.y,0.,1.))*(v*1.25+v2*.35+.05)*smoothstep(-3.4,-.3,vL.y)*(.85+.25*sin(uTime*2.+vL.x*2.)+1.6*vD.y); }
  else if(m==33.){ // 빛의 폭포
    float u=vUv.x, v=vUv.y, n=fbm3(vec2(vUv.x*3.2+vP.x*.3,vUv.y*.55-uTime*1.5)), th=mix(.18,.62,smoothstep(1.5,12.,v))+.34*pow(abs(u),3.); if(n<th&&v>.02) discard; if(dot(N,V)<0.) N=-N; float k=smoothstep(th,th+.35,n); s.alb=vec3(.02,.03,.08); s.rough=.12; extra=mix(vec3(.10,.17,.72),vec3(.42,.56,1.30),k*k)*(.30+.48*k)*mix(1.,.45,smoothstep(2.,9.,v)); }
  else if(m==11.){ float f=pow(1.-max(dot(N,V),0.),2.); s.alb=team*.3; s.rough=.05; extra=team*(1.+1.8*f)+teamHi*pow(.5+.5*sin(uTime*1.2+vA.w*20.),10.); }
  else if(m==18.){ float t=clamp(vUv.y+.06,0.,1.), n=fbm3(vL.xy*13.+vL.z*17.+vA.w*9.), ed=smoothstep(.80,.99,abs(cos(vUv.x*12.5663))); s.alb=mix(vec3(.10,.09,.12),vec3(.52,.48,.56),n*.75); s.alb=mix(s.alb,vec3(.95,.86,.90),ed*.8*t); s.metal=1.; s.rough=.24+.30*n-.14*ed;
    float p=.75+.25*sin(uTime*2.4+vA.w*20.); extra=team*(smoothstep(.62,1.,t)*1.1*p+smoothstep(.20,.0,t)*.7)+vec3(.05,.035,.06)*ed; }
  else if(m==20.){ float ed=pow(clamp(1.-vUv.x,0.,1.),2.2), tip=smoothstep(.0,1.,vUv.y); s.alb=mix(vec3(.12,.11,.16),team*.5,.45); s.metal=.9; s.rough=.16; extra=team*(.22+1.25*ed+.35*tip)*(1.+1.5*vD.y)+vec3(.4)*ed*ed*vD.y; }
  else if(m==21.){ // 구조물의 밝은 돌: 같은 대리석을 덜 갈아 낸 것. 이음새와 닳은 모서리
    marble(s,SP,vA.w>0.?.8:1.7); float n2=fbm3(vec2(SP.x*1.1-SP.z,SP.y+SP.x*.4)*5.); s.alb=s.alb*1.35+vec3(.012,.009,.020); s.rough=.24+.22*n2; N=bump(N,vP,n2*.010,1.);
    if(abs(N.y)<.6&&vP.y<-.3){ vec2 b=vec2(vP.x+vP.z,vP.y)/vec2(1.5,.62); b.x+=.5*mod(floor(b.y),2.); vec2 f=abs(fract(b)-.5); float j=smoothstep(.465,.49,max(f.x*1.01,f.y)); s.alb=mix(s.alb,vec3(.50,.31,.12),j*.55); s.metal=mix(s.metal,1.,j*.55); } }
  else if(m==26.) marble(s,SP,vA.w>0.?.62:1.5); // 매끈하게 갈아 낸 대리석
  else if(m==27.){ // 달풀
    if(dot(N,V)<0.) N=-N; float t=vUv.y; s.alb=mix(vec3(.004,.008,.022),mix(vec3(.030,.070,.20),vec3(.11,.060,.26),vA.w),t); s.rough=.20; s.wrap=.6; s.ao=vMat.z; extra=mix(vec3(.05,.13,.62),vec3(.34,.13,.95),vA.w)*(pow(t,3.)*.75+pow(t,14.)*2.2)*(.75+.25*sin(uTime*1.6+vP.x*1.3+vP.z)); }
  else if(m==22.){ float g=max(1.-smoothstep(.0,.05,abs(vUv.x)),0.); extra=mix(vec3(.30,.12,.95),vec3(.75,.42,1.6),fbm3(vP.xy*1.3+uTime*.06))*(.9+.3*vUv.y); s.alb=vec3(.02); }
  else if(m==23.){ // 차원문
    vec2 q=vUv; float r=length(q), a=atan(q.y,q.x), sw=fbm(vec2(a*1.6+r*3.-uTime*.7,r*3.2-uTime*.9)+vA.w*9.), st=star4(q,.62), glow=exp(-r*2.6); if(r>1.) discard;
    extra=team*(.25+1.5*sw*sw+1.6*smoothstep(.72,1.,r))+teamHi*(glow*1.3+smoothstep(.02,-.02,st)*2.2+(1.-smoothstep(.0,.03,abs(r-.62)))*1.1); s.alb=vec3(0.); }
  else if(m==24.){ // 깃발: 별 문장
    if(dot(N,V)<0.) N=-N; vec2 q=vUv; float w=vnoise(vec2(q.x*5.,q.y*1.5+uTime*.3)); team=vP.x*uSide<0.?vec3(.16,.36,1.):vec3(1.,.12,.10); s.alb=team*.22*(.5+w); s.rough=.8; float ed=1.-smoothstep(.10,.13,min(1.-abs(q.x),.5)); float st=star4((q-vec2(0.,.1))*vec2(1.,1.25),.62); float g=max(1.-smoothstep(.0,.03,st),1.-smoothstep(.06,.09,1.-abs(q.x))); s.alb=mix(s.alb,GOLD,g); s.metal=g; s.rough=mix(s.rough,.3,g); extra=team*.02+GOLD*g*.06; }
  else if(m==30.){ float n=vnoise(vL.xz*46.+vL.y*31.), f=pow(1.-max(dot(N,V),0.),2.); s.alb=vec3(1.,.66,.24)*(.6+.5*n); s.rough=.55; s.metal=.2; extra=vec3(1.4,.70,.17)*(.18+.30*n+.35*f)*(.85+.15*sin(uTime*2.)); }
  else if(m==29.){ float f=pow(1.-abs(dot(N,V)),2.2); if(dot(N,V)<0.) N=-N; vec3 e=envMap(reflect(-V,N),.05); o=vec4(vec3(.42,.46,1.05)*f*.75+e*(.10+.9*f)*.8+vec3(1.,.8,.5)*pow(max(dot(reflect(-V,N),normalize(vec3(-.4,.8,.45))),0.),60.)*1.4,.07+.30*f); return; }
  else if(m==14.){ // 옻칠한 나무
    if(dot(N,V)<0.) N=-N; float g=fbm3(vec2(vUv.x*1.4+vP.x*.35,vUv.y*13.+vP.z*2.)+vP.y*3.), k=vnoise(vec2(vUv.x*2.,vUv.y*40.)); s.alb=mix(vec3(.034,.014,.022),vec3(.200,.088,.066),g*g*1.5)*(.72+.45*k); s.rough=.30+.25*g; s.spec=.7; N=bump(N,vP,g*.012,1.); }
  else if(m==15.){ // 줄무늬 차양과 작은 깃발. u 줄의 번호, v 아래로
    if(dot(N,V)<0.) N=-N; vec3 T=vP.x*uSide<0.?vec3(.13,.24,.95):vec3(.85,.07,.06); float w=vnoise(vec2(vUv.x*3.,vUv.y*2.+uTime*.35)), st=smoothstep(.47,.53,abs(fract(vUv.x)-.5)*2.), g=smoothstep(.925,.945,vUv.y)+1.-smoothstep(.03,.05,abs(vUv.y-.86)); s.alb=mix(T*.34,vec3(.58,.50,.52),st)*(.62+.6*w); s.rough=.78; s.wrap=.35; g=clamp(g,0.,1.); s.alb=mix(s.alb,GOLD,g); s.metal=g; s.rough=mix(s.rough,.3,g); extra=s.alb*.05; }
  else if(m==16.){ // 종이 등불
    float f=max(dot(N,V),0.), rib=.75+.25*cos(vUv.x*75.4); extra=mix(vec3(1.15,.34,.07),vec3(1.75,1.0,.42),f*f)*rib*(.88+.12*sin(uTime*2.3+vP.x*3.+vP.z)); s.alb=vec3(.12,.05,.02); s.rough=.8; }
  else if(m==17.){ // 벨벳
    if(dot(N,V)<0.) N=-N; float f=pow(1.-max(dot(N,V),0.),2.2), n=fbm3(vP.xz*5.+vP.y*4.); s.alb=mix(vec3(.050,.012,.110),vec3(.150,.045,.290),n)+vec3(.26,.12,.46)*f; s.rough=.85; s.wrap=.3; s.spec=.2; }
  else if(m==19.){ // 달꽃
    if(dot(N,V)<0.) N=-N; float n=grain3(vP*5.), k=grain3(vP*1.1+7.), p=grain3(vP*13.); vec3 a=mix(vec3(.30,.075,.30),vec3(.13,.10,.46),smoothstep(.35,.65,k)), c=mix(vec3(.95,.52,.84),vec3(.56,.52,1.),smoothstep(.35,.65,k)); s.alb=mix(a*.55,c*.72,smoothstep(.30,.80,n*.6+p*.35+.22*N.y)); s.rough=.7; s.wrap=.55; s.spec=.3; s.ao*=.72+.28*smoothstep(-.5,.5,N.y); extra=c*(.035+.30*smoothstep(.78,.92,p)); }
  else if(m==28.){ // 월장석: 어두운 대리석과 갈리는 옅은 돌
    if(dot(N,V)<0.) N=-N; vec2 q=vP.xz+vP.y*vec2(.9,-.6); float n=fbm3(q*1.7+2.), v=1.-smoothstep(.0,.03,abs(fbm3(q*1.1+n*1.6)-.5)), c=fbm3(q*7.); s.alb=mix(vec3(.115,.098,.170),vec3(.330,.295,.440),n*.75+.25*c); s.alb=mix(s.alb,vec3(.055,.040,.095),v*.55); s.rough=.34+.28*c; N=bump(N,vP,c*.010,1.); }
  else if(m==34.){ // 나뭇잎. 한 장의 카드에 잎이 줄지어 돋은 가지 (leafy)
    float q,r,id,d=leafy(vUv,q,r,id), t=vUv.y<-.25?0.:fract(vUv.y*.5)*2., n=grain3(vP*.9+3.), k=floor(vUv.x)/7., h=hash12(vec2(id,floor(vUv.x)+7.)); if(vUv.y>-.25) t=vUv.y-2.*floor((vUv.y+.5)*.5);
    bool in0=vUv.y<-.25; float vein=1.-smoothstep(.0,.12,r), rim=smoothstep(.02,.34,d), lit=in0?.13:mix(.30,1.,rim)*(.50+.34*t+.42*q)*(.72+.56*h)*(1.-.22*vein); s.alb=team*lit*(.62+.55*n)*mix(vec3(.84,.95,1.14),vec3(1.16,1.08,.84),k); s.rough=.60; s.wrap=.42; s.spec=in0?0.:.34; extra=s.alb*.10; }
  else if(m==35.){ float n=fbm3(vec2(vUv.x*9.+vP.x*2.,vP.y*2.2+vP.z)), r=vnoise(vec2(vUv.x*26.,vP.y*3.+vP.x)); if(dot(N,V)<0.) N=-N; s.alb=mix(vec3(.022,.015,.024),vec3(.135,.092,.090),n*.7+r*.4)*(.55+.6*r); s.alb=mix(s.alb,vec3(.030,.075,.066),smoothstep(.35,.9,N.y+n*.4)*.7); s.rough=.85; s.spec=.3; N=bump(N,vP,r*.03,1.); } // 나무껍질
  else if(m==36.){ // 지붕의 널
    if(dot(N,V)<0.) N=-N; float n=fbm3(vP.xz*3.+vP.y*2.), k=vUv.x; s.alb=team*(.45+.75*k)*(.55+.9*n)*(.55+.45*vUv.y); s.alb=mix(s.alb,vec3(.028,.078,.066),smoothstep(.52,.72,fbm3(vP.xz*1.1+vP.y))*.65); s.rough=.62; s.spec=.5; N=bump(N,vP,n*.02,1.); }
  else if(m==37.){ if(dot(N,V)<0.) N=-N; float n=fbm3(vec2(vP.x+vP.z,vP.y)*3.1), c=vnoise(vec2(vP.x+vP.z,vP.y)*11.); s.alb=vec3(.300,.245,.265)*(.55+.55*n+.16*c); s.rough=.85; s.spec=.3; } // 회벽
  else if(m==38.){ // 못의 물
    vec2 q=vP.xz+vec2(fbm3(vP.xz*1.1+uTime*.10),fbm3(vP.xz*1.1+7.-uTime*.12))*1.4; float n=fbm3(q*1.5+uTime*.06), k=fbm3(q*2.6-uTime*.08); s.alb=vec3(.010,.022,.055); s.rough=.07; N=normalize(vec3((n-.5)*.22+(k-.5)*.14,1.,(k-.5)*.22)); extra=vec3(.030,.095,.30)*(.30+1.1*pow(1.-abs(n-.5)*2.,9.)+.5*k*k); }
  else if(m==39.){ if(dot(N,V)<0.) N=-N; float n=grain3(vP*9.), sp=smoothstep(.66,.74,vnoise(vL.xz*13.+vA.w*9.)); s.alb=mix(team*(.35+.5*n),vec3(.55,.50,.48),sp*.7); s.rough=.45; s.wrap=.5; extra=team*(.06+.16*n)*(1.-sp); } // 버섯의 갓과 작은 꽃
  else if(m==40.){ // 바위산: 켜켜이 쌓인 청보랏빛 바위, 턱에는 이끼
    if(dot(N,V)<0.) N=-N; vec3 p=vP; float a=fbm3(p.xz*.55+p.y*vec2(.5,-.35)+3.), c=fbm3(p.xz*2.4+p.y*vec2(1.7,-1.4)), st=smoothstep(.25,.75,vnoise(vec2(p.y*2.2+a*2.2,a*2.))), cr=1.-smoothstep(.0,.022,abs(fbm3(p.xz*.9+p.y*vec2(.8,.6)+9.)-.5)), up=smoothstep(-.1,.9,N.y);
    s.alb=mix(vec3(.085,.078,.145),vec3(.330,.300,.440),clamp(a*.5+st*.3+c*.3-.10,0.,1.))*(.62+.55*up)*(1.-.45*cr); float ms=smoothstep(.62,.88,N.y+a*.3-.06)*smoothstep(.34,.58,c*.7+.45*a); s.alb=mix(s.alb,mix(vec3(.022,.062,.060),vec3(.062,.145,.110),c),ms*.9); s.rough=mix(.74,.9,ms); s.spec=.5; s.wrap=.22; N=bump(N,vP,c*.07+st*.04-cr*.03,1.); extra=s.alb*.10; }
  else if(m==25.){ extra=team*(.25+.9*pow(vnoise(vP.xz*7.+uTime*1.4),2.)); s.alb=vec3(.02); }
  float sh=uMirror>.5?.8:shadowAt(vP,N); if(fabric) sh=mix(sh,1.,.12);
  if((m==31.||m==10.)&&vMat.y>9.) extra+=min(s.alb,vec3(.060,.075,.075))*(m==31.?vec3(1.9,1.05,.40):vec3(.8,.48,.24))*(vMat.y-9.); // 등불이 비추는 자리
  s.emis=extra*uGlow; vec3 c=shade(s,vP,N,V,sh,vec3(0.),0.);
  bool unit=vD.z<.5&&(m<9.||m==12.||m==13.); if(vD.z>4.5) unit=false;
  if(unit){
    if(fabric||m==13.){ float rim=pow(1.-max(dot(N,V),0.),2.4)*smoothstep(-.1,.9,dot(N,normalize(vec3(-.35,.75,-.6)))); c+=mix(vec3(.62,.56,1.25),teamHi*1.3,.6)*rim*.62; }
    c*=mix(.62,1.,smoothstep(.0,.35,vL.y)); float fr=pow(clamp(1.-dot(N,V),0.,1.),1.8); if(m==4.||(fabric&&!front)) fr=0.;
    if(m<1.5) c=mix(c,vec3(1.,.62,.19)*(dot(c,vec3(.35,.45,.20))*1.9+.06),real*.42); // 내 본체는 옷까지 금빛으로 물든다
    c+=vec3(1.,.74,.32)*fr*real*.5+teamHi*fr*vD.y*.55; c+=mix(team*.55+vec3(.10,.06,.22),vec3(1.,.62,.2)*.6,real)*hem*hem*(.35+.65*grain3(vec3(vL.x*9.,vL.y*6.+uTime*1.1,vL.z*9.)+vA.w*20.));
  } else if(vP.y<-.6&&m!=9.&&m!=33.) c=mix(c*(1.-.35*smoothstep(-.6,-3.,vP.y)),vec3(.085,.050,.205),smoothstep(-3.5,-10.5,vP.y)*.92);
  c+=(vec3(1.)+teamHi)*flash*(unit?.9:.35)*(.35+.65*pow(1.-max(dot(N,V),0.),1.2));
  if(dz>0.){ float ed=1.-smoothstep(.0,.085,dn-dz*1.1); c+=mix(vec3(1.6,.35,.06),teamHi*2.,.55)*ed*2.4; }
  o=vec4(clamp(c,0.,40.),1.); if(!(c.r+c.g+c.b<1e5)) o=vec4(0.,0.,0.,1.);
}
`;
/** 상대 미니언의 붉은 테두리: 조금씩 비껴 놓은 같은 모습을 몸보다 먼저 깐다 */
GLSL.PIECE_EDGE_FS = GLSL.NOISE + `
in vec3 vP,vN,vMat,vL; in vec2 vUv; flat in vec4 vA,vI,vD; out vec4 o; uniform float uTime;
void main(){ float m=floor(vMat.x+.5); if(vI.w>.5) discard; if(vD.z<.1&&(m==0.||m==1.||m==12.)&&grain3(vec3(vL.x*9.,vL.y*6.+uTime*1.1,vL.z*9.)+vA.w*20.)<smoothstep(.40,.10,vL.y)*.78) discard; o=vec4(1.05,.028,.022,1.); }
`;
/** 땅만 칠하는 셰이더. 위와 똑같이 칠하되, 땅에는 없는 것(유닛, 비침, 구멍)을 들어내 가려진 점을 그래픽 장치가 미리 건너뛸 수 있다 */
GLSL.LAND_FS = GLSL.PIECE_FS.replaceAll('discard;', '{}').replaceAll('uMirror>.5', 'false').replaceAll('vI.', 'LI.').replaceAll('vD.', 'LD.').replace('void main(){', 'const vec4 LI=vec4(0.),LD=vec4(0.,0.,2.,0.); void main(){');
GLSL.LAND_DEPTH_FS = `void main(){}`;
/** 숲의 깊이. 잎 사이로 뒤가 비친다: 여러 점으로 그릴 때는 덮인 만큼만 점을 채우고(gl_SampleMask, 웹에서는 alpha to coverage), 아니면 잘라 낸다. uHard = 점 하나를 몇으로 나누어 그리는지 (0, 1 이면 나누지 않음) */
GLSL.WOOD_DEPTH_FS = GLSL.LEAFY + `
in vec3 vP,vN,vMat,vL; in vec2 vUv; flat in vec4 vA,vI,vD; out vec4 o; uniform float uHard;
void main(){ float a=1.; if(vMat.x==34.){ float q,r,id,d=leafy(vUv,q,r,id), w=max(fwidth(d),.02); a=clamp(d/w+.5+max(0.,w-.5),0.,1.); if(a<.5/max(uHard,1.)) discard; } o=vec4(a);
#ifdef GL_core_profile
  if(uHard>1.5) gl_SampleMask[0]=(1<<int(a*uHard+.5))-1;
#endif
}
`;
GLSL.DEPTH_FS = GLSL.NOISE + `
in vec3 vP,vN,vMat,vL; in vec2 vUv; flat in vec4 vA,vI,vD;
void main(){ if(vI.w>.5||vMat.x==23.||vMat.x==33.) discard; float dz=vI.y; if(dz>0.&&grain3(vL*vec3(9.,7.,9.)+vA.w*31.)*.75+vL.y*.22<dz*1.1) discard; }
`;

// ---------------------------------------------------------------- 대륙 아래로 펼쳐진 달밤의 구름 바다
GLSL.BACK_VS = `layout(location=0) in vec3 aPos; uniform mat4 uVP; out vec3 vP; void main(){ vP=vec3(aPos.x*160.,-11.5,aPos.z*130.); gl_Position=uVP*vec4(vP,1.); }`;
GLSL.BACK_FS = GLSL.NOISE + `
in vec3 vP; out vec4 o; uniform float uTime,uNight; uniform vec3 uEye;
const vec3 ISLE[${ISLES.length}]=vec3[](${ISLES.map((s) => `vec3(${F(s.x)},${F(s.z)},${F(s.r)})`)});
float cloud(vec2 p){ float w=fbm3(p*.9+uTime*.010); return fbm(p+vec2(w*1.5,-w)+vec2(uTime*.018,uTime*.008)); }
void main(){ vec3 D=normalize(vP-uEye);
  vec2 p=vP.xz*.085, h=(vP.xz+D.xz/D.y*4.)*.12; // 위층은 더 가까이서 흐른다
  float a=cloud(p), a2=cloud(p+vec2(-.10,-.075)), lit=clamp((a-a2)*4.+.42,0.,1.), f=smoothstep(.34,.72,a);
  vec3 c=mix(vec3(.010,.007,.030),vec3(.060,.034,.150),f); c+=mix(vec3(.050,.030,.150),vec3(.34,.27,.62),lit)*f*f*(.30+.75*lit);
  float t=cloud(h*1.1+31.), t2=cloud(h*1.1+31.+vec2(-.09,-.07)), g=smoothstep(.50,.80,t); c=mix(c,mix(vec3(.050,.030,.125),vec3(.42,.34,.72),clamp((t-t2)*4.+.45,0.,1.)),g*.75);
  float deep=smoothstep(.40,.26,a)*(1.-g); vec2 st=floor(vP.xz*1.3), sf=fract(vP.xz*1.3)-.5; float k=hash12(st); c+=vec3(.8,.75,1.3)*step(.965,k)*exp(-dot(sf,sf)*70.)*deep*(.6+.4*sin(uTime*1.5+k*80.));
  float gl=0.; for(int i=0;i<${ISLES.length};i++) gl+=exp(-max(length(vP.xz-ISLE[i].xy+vec2(2.5,-1.5))-ISLE[i].z*.7,0.)*.30); c*=mix(1.,.62,clamp(gl,0.,1.)); c+=vec3(.14,.07,.42)*min(gl,1.4)*.13; o=vec4(c*.80*mix(1.,.22,uNight),1.); }
`;
// ---------------------------------------------------------------- 기술 효과: 네모 한 장마다 모양을 셰이더가 그린다
// mode 0 = 바닥에 눕힘, 1 = 화면을 봄, 2 = 두 점을 잇는 빛줄기
const FXT = {
  GLOW: 0, SPARK: 1, SMOKE: 2, ORB: 3, STAR: 4, BLOB: 5, FLAME: 6,
  CIRCLE: 10, CONE: 11, RECT: 12, RUNE: 13, SHOCK: 14, SLASH: 15, HEX: 16, SCORCH: 17, FRAME: 18, MARK: 19, LASER: 20, BOLT: 21, EYE: 22, ARC: 23, BUBBLE: 24,
  SWIRL: 25, PILLAR: 26, DOT: 27, SELECT: 28, FOG: 29, RANGE: 30, GROUND: 31, PORTAL: 32, OMEN: 33,
  DART: 34, DANGER: 35, SLASH_FOE: 36, LANE: 37, POST: 38, // 상대의 공격: 어두운 테두리와 밝은 심. 빛의 세기를 낮춰도 그대로 둔다
};
GLSL.FX_VS = `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3; layout(location=4) in vec4 a4;
uniform mat4 uVP; uniform vec3 uEye,uCR,uCU; out vec2 vUv; out vec3 vW; flat out vec4 vC,vQ; flat out int vT; flat out vec2 vS;
void main(){
  vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; int mode=int(a1.z+.5); vec3 P=a0.xyz; float s=sin(a0.w),c=cos(a0.w);
  if(mode==0) P+=vec3(c,0.,-s)*q.x*a1.x+vec3(s,0.,c)*q.y*a1.y;
  else if(mode==1){ vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*a1.xy; P+=uCR*r.x+uCU*r.y; }
  else { vec3 ax=a4.xyz-P; vec3 sd=normalize(cross(ax,uEye-P)+vec3(1e-5)); P=mix(P,a4.xyz,q.y*.5+.5)+sd*q.x*a1.x; }
  vUv=q; vC=a2; vQ=a3; vT=int(a1.w+.5); vS=mode==2?vec2(a1.x,length(a4.xyz-a0.xyz)*.5):a1.xy; vW=P; gl_Position=uVP*vec4(P,1.);
}
`;
GLSL.FX_FS = GLSL.NOISE + `
in vec2 vUv; in vec3 vW; flat in vec4 vC,vQ; flat in int vT; flat in vec2 vS; out vec4 o; uniform sampler2D uOrb; uniform float uTime,uGain;
float star4(vec2 p,float r){ p=abs(p)/r; return (pow(pow(p.x+1e-4,.5)+pow(p.y+1e-4,.5),2.)-1.)*r; }
float ln(float d,float w){ return 1.-smoothstep(w*.4,w,abs(d)); }
float aa(float d){ float w=fwidth(d)+1e-5; return 1.-smoothstep(-w,w,d); }
void main(){
  vec2 p=vUv; float r=length(p), t=vQ.x, a=0.; vec3 c=vec3(0.), C=vC.rgb; float al=vC.a; // c = 더하는 빛, a = 가리는 정도
  if(vT==0){ float k=max(1.-r,0.); c=C*(k*k*k*1.2+pow(k,9.)*2.); }
  else if(vT==1){ float k=exp(-p.x*p.x*7.)*smoothstep(1.,.2,abs(p.y))*smoothstep(-1.,.8,p.y); c=C*k*2.2+vec3(.6)*pow(k,5.); }
  else if(vT==2){ float n=fbm3(p*1.6+vQ.y*31.+t*.8); a=smoothstep(1.,.25,r+(n-.5)*1.1)*(.55+.45*n); c=C*a*(.55+.7*n); }
  else if(vT==3){ if(r>1.) discard; float i=vQ.y; vec2 cell=vec2(mod(i,5.),floor(i/5.)); vec4 q=texture(uOrb,(cell+p*vec2(.5,-.5)*.985+.5)/vec2(5.,4.)); c=q.rgb*q.rgb*1.5+C*vQ.z*(pow(r,4.)*1.4+.12); a=q.a; }
  else if(vT==4){ float s=star4(p,1.); c=C*(smoothstep(.0,-.9,s)*3.+exp(-r*5.)*1.2)+vec3(1.)*smoothstep(-.35,-1.,s); }
  else if(vT==5){ a=exp(-r*r*3.2)*smoothstep(1.,.7,r); }
  else if(vT==6){ vec2 q=vec2(p.x,p.y*.5+.5); float n=fbm3(vec2(p.x*2.2,p.y*1.5-uTime*2.3)+vQ.y*17.), w=(1.-q.y)*.62+.05, k=smoothstep(w,.0,abs(p.x+(n-.5)*.9*q.y))*smoothstep(1.,.35,q.y+n*.35)*smoothstep(-.02,.12,q.y); c=C*k*1.7+vec3(1.,.85,1.)*pow(k,5.)*.7; }
  else if(vT==10){ if(r>1.) discard; float w=.035/max(vS.x*.4,.4), e=ln(r-.97,w*1.6), f=smoothstep(t,t-.03,r); c=C*(e*1.6+f*(.16+.30*pow(r/max(t,.01),6.))+.05); a=.18; }
  else if(vT==30||vT==37){ // 사거리와 겨누는 곳 (롤처럼): 번지지 않는 가는 선 하나, 그 안쪽으로 금세 옅어지는 색. 30 은 원(vQ.z 가 있으면 부채꼴), 37 은 끝이 화살촉인 길
    float h=vQ.z, d, s=1.; bool on=vT==37||h>0.;
    if(vT==37){ vec2 q=vec2(abs(p.x),p.y)*vS; float H=min(vS.x*1.15,vS.y*.4); d=min(vS.x-q.x,((vS.y-q.y)/H*vS.x-q.x)*H/length(vec2(H,vS.x))); if(d<0.) discard; s=smoothstep(.3,1.1,(p.y+1.)*vS.y); }
    else { if(r>1.) discard; d=(1.-r)*vS.x; if(h>0.&&h<3.1){ float an=abs(atan(p.x,p.y)); if(an>h) discard; d=min(d,sin(min(h-an,1.5))*r*vS.x); s=smoothstep(.45,.9,r*vS.x); } }
    float x=fwidth(d)+.003, m=.05, e=1.-smoothstep(.014,.014+x*1.3,abs(d-m)), k=1.-smoothstep(.02,.06+x,abs(d-m)), g=on?(.10+.20*exp(-d*3.5))*(vT==37?mix(.6,1.15,p.y*.5+.5):1.):.17*exp(-d*2.2);
    c=mix(C*g,vec3(0.),k*.4); a=max(g,k*.4); c=mix(c,C,e); a=max(a,e*.95); c*=s; a*=s; }
  else if(vT==31){ // 공격이 나갈 쪽: 흐린 띠 하나
    vec2 q=(1.-abs(p))*vS; float f=smoothstep(0.,.07,q.x)*smoothstep(0.,.07,q.y)*smoothstep(-1.,-.6,p.y); c=C*f*.15; a=f*.13; }
  else if(vT==11){ float an=abs(atan(p.x,p.y)), h=vQ.z; if(r>1.||an>h) discard; float w=min(.05,.13/max(vS.x,.1)), e=max(ln(r-1.+w,w),ln((an-h)*r,w)); c=C*(e*1.4+step(r,t)*(.15+.3*pow(r/max(t,.01),6.))+.06); a=.15; }
  else if(vT==12){ vec2 q=(1.-abs(p))*vS; float e=max(ln(q.x-.03,.05),ln(q.y-.03,.05)), y=p.y*.5+.5; c=C*(e*1.2+step(y,t)*.22+.05+.25*smoothstep(.04,.0,abs(y-t))); a=.15; }
  else if(vT==13){ // 룬 원. vQ.z 가 있으면 그만큼 선이 가늘다: 크게 깔 때
  if(r>1.) discard; float f=vQ.z>0.?vQ.z:1., an=atan(p.x,p.y)+t*1.2, s1=star4(mat2(cos(t),sin(t),-sin(t),cos(t))*p,.72), k=max(max(ln(r-.95,.03*f),ln(r-.80,.014*f)),max(ln(s1,.022*f),step(mix(.985,.7,f),cos(an*24.))*step(mix(.86,.82,f),r)*step(r,.92)*.7)); vec2 h=vec2(an*24./6.2831,(r-.80)*8.); c=C*(k*1.7+.16*exp(-r*2.)+exp(-abs(r-.88)*10.)*.10); }
  else if(vT==14){ if(r>1.) discard; float w=vQ.z>0.?vQ.z:.16, n=fbm3(vec2(atan(p.x,p.y)*3.,r*4.-t*3.)+vQ.y*9.), d=r-(1.-w*.5), k=exp(-d*d/(w*w*.18))*(.55+.9*n)+smoothstep(1.-w*3.,1.,r)*.16*step(r,1.); c=C*k*2.+vec3(1.)*pow(k,6.)*.35; }
  else if(vT==15||vT==36){ // 베기: 초승달. 36 은 상대의 것: 바닥을 가리는 짙은 붉은색에 밝은 날
    float an=atan(p.x,p.y)*vQ.w, h=vQ.z, lead=mix(-h,h,smoothstep(0.,.62,t)), tail=mix(-h,h,smoothstep(.12,1.,t)); if(r>1.||an>lead||an<-h-.1) discard;
    float u=clamp((an-tail)/max(lead-tail,.05),0.,1.), th=.06+.40*pow(max(u,0.),1.4)*(1.-.5*t), n=fbm3(vec2(an*2.5,r*7.)+vQ.y*7.), k=smoothstep(1.-th,1.-th*.25,r)*smoothstep(1.,.975,r)*u; k*=.65+.6*n; float ed=exp(-abs(r-.955)*46.)*u; c=C*(k*1.7+ed*2.)+vec3(1.)*(ed*ed*1.3+pow(u,14.)*smoothstep(.55,.95,r)*.8); a=k*.12;
    if(vT==36){ float b=smoothstep(.04,.30,k); c=C*(b*.38+ed*.95)+mix(vec3(1.,.72,.54),vec3(.8,.66,1.),step(C.r,C.b))*pow(ed,1.6); a=clamp(b*.92+ed,0.,1.); } }
  else if(vT==16){ if(r>1.) discard; vec2 q=p*vS.x*1.5; vec2 rr=vec2(1.,1.7320508), h=rr*.5, g1=mod(q,rr)-h, g2=mod(q-h,rr)-h, g=dot(g1,g1)<dot(g2,g2)?g1:g2; vec2 id=q-g; g=abs(g); float hd=.5-max(g.x,g.x*.5+g.y*.8660254); float pl=.5+.5*sin(uTime*3.+hash12(id)*30.); float e=smoothstep(.09,.0,hd), ed=ln(r-.97,.05); c=C*(e*.8+pl*pl*.20+ed*1.5)*smoothstep(1.,.86,r+.1*(1.-t))+vec3(1.,.66,.22)*vQ.z*(e*.9+pl*.35); a=.12; }
  else if(vT==17){ float n=fbm3(p*2.4+vQ.y*31.), k=smoothstep(1.,.35,r+(n-.5)*.9), cr=smoothstep(.05,.0,abs(fbm3(p*4.+vQ.y*13.)-.5)); a=k*.7; c=C*cr*k*(1.-t)*1.5; }
  else if(vT==18){ vec2 q=abs(p); float d=max(q.x,q.y), k=ln(d-.93,.06)*step(.5,min(q.x,q.y)); c=C*(k*2.2+ln(r-.28,.05)*.9+exp(-r*4.)*.25); if(d>1.) discard; }
  else if(vT==19){ float k=max(ln(r-.62,.07),max(ln(p.x,.05)*step(.42,abs(p.y))*step(abs(p.y),.95),ln(p.y,.05)*step(.42,abs(p.x))*step(abs(p.x),.95))); c=C*(k*1.9+exp(-r*9.)*2.); }
  else if(vT==20){ float n=fbm3(vec2(p.x*2.,vUv.y*vS.y*1.5-uTime*7.)), k=exp(-p.x*p.x*9.), en=smoothstep(1.,.94,abs(p.y)); c=(C*(k*1.4+exp(-abs(p.x)*3.)*.35*n)+vec3(1.)*exp(-p.x*p.x*70.)*1.6)*en; }
  else if(vT==21){ float y=vUv.y*vS.y, sd=floor(uTime*22.)+vQ.y*7., x=(fbm3(vec2(y*2.2,sd))-.5)*1.1*smoothstep(1.,.75,abs(p.y))+(vnoise(vec2(y*7.,sd+9.))-.5)*.28; float d=abs(p.x-x); c=C*(exp(-d*13.)*2.3+exp(-d*3.)*.20)+vec3(1.)*exp(-d*40.)*2.2; }
  else if(vT==22){ // 눈
    float op=vQ.z, y=p.y/max(op,.02), lid=length(vec2(p.x*.62,abs(y)*.72+.42)); float in0=aa(lid-.78), e=ln(lid-.78,.05); float ir=length(p), pu=aa(ir-.13), ri=ln(ir-.30,.05); float ray=vnoise(vec2(atan(p.y,p.x)*9.,ir*4.-uTime)); c=in0*(C*(.25+smoothstep(.34,.12,ir)*1.6*ray+ri*2.)+vec3(1.,.9,.7)*pu*2.4)+C*e*2.6+C*exp(-abs(y)*3.-abs(p.x)*1.5)*.3; }
  else if(vT==23){ float an=abs(atan(p.x,p.y)), h=vQ.z; if(an>h||r>1.) discard; float k=0.; for(float i=0.;i<3.;i++){ float d=r-(t-i*.12); k+=exp(-d*d*900.)*(1.-i*.28); } c=C*k*2.*smoothstep(h,h-.12,an)*smoothstep(1.,.85,r); }
  else if(vT==24){ if(r>1.) discard; float f=pow(r,3.5), n=fbm3(p*3.+uTime*.4); vec2 q=p-vec2(-.35,.42); c=C*(f*1.1+.05+n*f*.6)+vec3(1.)*exp(-dot(q,q)*26.)*.5+C*ln(r-.965,.03)*1.6; }
  else if(vT==25){ if(r>1.) discard; float an=atan(p.x,p.y), n=fbm3(vec2(an*2.+r*4.-uTime*2.2,r*3.-t*4.)+vQ.y*7.); float k=smoothstep(1.,.5,r); a=k*.8*smoothstep(0.,.3,r+.2); c=C*(k*n*n*2.2+ln(r-.86,.08)*1.3); }
  else if(vT==26){ float y=p.y*.5+.5, n=fbm3(vec2(p.x*2.5,y*3.-uTime*2.)); float k=exp(-p.x*p.x*5.)*(1.-y)*smoothstep(0.,.16,y-.10*p.x*p.x)*1.15; c=C*k*(.8+.9*n)*1.5+vec3(1.)*exp(-p.x*p.x*60.)*(1.-y)*smoothstep(0.,.10,y)*.9; }
  else if(vT==27){ c=C*(aa(r-.34)*1.6+exp(-r*3.4)*.7)*smoothstep(1.,.8,r); }
  else if(vT==28){ if(r>1.) discard; float an=atan(p.x,p.y)-uTime*.9; float g=smoothstep(.20,.32,abs(fract(an*4./6.2831853)-.5)); vec2 q=p; float ar=max(abs(p.x)*1.5+(p.y-.98),-(p.y-.80)); c=C*(ln(r-.80,.055)*g*2.+ln(r-.68,.018)*.8+exp(-abs(r-.8)*9.)*.18)+C*aa(ar)*2.; }
  else if(vT==29){ float n=fbm(p*1.7+vQ.y*13.+vec2(uTime*.10,-uTime*.07)), n2=fbm3(p*4.-uTime*.15+vQ.y); a=smoothstep(1.,.45,r+(n-.5)*.8)*(.62+.5*n2); c=C*a*(.45+.9*n2*n); }
  else if(vT==32){ // 균열의 문: 검보랏빛 소용돌이. vQ.x 는 열린 정도
    float R=r/max(t,.02); if(R>1.12) discard; float an=(1.-R)*5.-uTime*.8; mat2 m=mat2(cos(an),sin(an),-sin(an),cos(an)); vec2 q=m*p/max(t,.02);
    float n=fbm(q*2.6+vec2(uTime*.12,0.)), n2=fbm3(q*6.-uTime*.2), arm=pow(.5+.5*sin(atan(q.y,q.x)*3.+n*5.),3.), rim=exp(-abs(R-.93+(n-.5)*.10)*16.);
    c=(C*(arm*n*1.3*smoothstep(.12,.75,R)+n2*n*.35*R+rim*1.7+exp(-R*7.)*.5)+vec3(1.,.75,1.2)*pow(rim,5.)*.8)*smoothstep(1.12,.98,R); a=(1.-smoothstep(.90,1.06,R+(n-.5)*.16))*.97; }
  else if(vT==34){ // 상대의 탄: 꼬리가 가는 물방울. 검은 테두리, 새빨간 몸, 하얀 심
    vec2 q=vUv*vS; float L=vS.y-vS.x, w=vS.x*mix(.22,1.,smoothstep(-1.,.55,p.y)), d=q.y>L?length(vec2(q.x,q.y-L))/vS.x:abs(q.x)/w, e=fwidth(d)+.02, fade=smoothstep(-1.,-.55,p.y);
    a=(1.-smoothstep(1.-e,1.,d))*fade; float b=1.-smoothstep(.62-e,.64+e,d), k=(1.-smoothstep(.16,.36,d))*smoothstep(-.2,.6,p.y); c=(vec3(.012,.0,.004)+C*.74*b+mix(vec3(1.3,1.1,.92),vec3(1.2,1.05,1.35),step(C.r,C.b))*k)*a; }
  else if(vT==35){ // 상대가 때릴 자리: vQ.z 가 0 이면 원, 양수면 부채꼴, 음수면 긴 네모. 어두운 바탕, 붉은 테두리, 안쪽부터 차오름
    float an=abs(atan(p.x,p.y)), h=vQ.z, e, f; if(h<0.){ vec2 q=(1.-abs(p))*vS; e=min(q.x,q.y); f=step(p.y*.5+.5,t); } else { if(r>1.||(h>0.&&an>h)) discard; e=(1.-r)*vS.x; if(h>0.) e=min(e,sin(min(h-an,1.5))*r*vS.x); f=step(r,t); }
    float x=fwidth(e)+.004, rim=smoothstep(.02-x,.02+x,e)*(1.-smoothstep(.13-x,.13+x,e)), band=1.-smoothstep(.20,.34,e), lead=h<0.?0.:exp(-abs(r-t)*vS.x*9.)*step(.02,t);
    c=C*(rim*.72+(1.-rim)*(f*.15+.05)+lead*.28)+mix(vec3(1.,.62,.42),vec3(.62,.5,1.),step(C.r,C.b))*rim*.40; a=max(rim,max(band*.82,mix(.46,.60,f))); }
  else if(vT==33){ // 균열의 조짐: 땅에 번지는 여덟 갈래 별. 바깥 고리가 한 바퀴 차면 열린다
    if(r>1.) discard; vec2 d=vec2(p.x+p.y,p.y-p.x)*.70710678; float s=min(star4(p,.93),star4(d,.60)), an=fract(atan(p.x,-p.y)/6.2831853+1.), cr=smoothstep(.05,.0,abs(fbm3(p*5.)-.5))*smoothstep(.9,.2,r);
    c=C*(ln(s,.028)*1.3+smoothstep(.0,-.25,s)*.28+ln(r-.66,.016)*.8+ln(r-.955,.024)*step(an,t)*1.5+ln(r-.955,.010)*.5+cr*.45+exp(-r*5.)*.9)+vec3(1.,.8,1.2)*exp(-r*16.)*1.1; a=smoothstep(1.,.5,r)*.4; }
  else if(vT==38){ // 거점의 둘레: 어두운 테두리 안의 띠에 점령도가 북쪽부터 시계 방향으로 차오른다. vQ.x 점령도, vQ.y 주인(0 없음, 1 우리, 2 상대), vQ.z 두 편이 다투는 중
    if(r>1.) discard; float d=(1.-r)*vS.x, x=fwidth(d)+.003, an=fract(atan(p.x,-p.y)/6.2831853+1.), f=fract(an*16.), gap=min(f,1.-f)*6.2831853*r*vS.x/16.;
    vec3 B=vQ.y<.5?vec3(.40,.36,.50):vQ.y<1.5?vec3(.07,.20,.78):vec3(.80,.06,.05);
    float rim=smoothstep(0.,x,d)*(1.-smoothstep(.32-x,.32+x,d)), band=smoothstep(.09-x,.09+x,d)*(1.-smoothstep(.23-x,.23+x,d))*smoothstep(.035,.035+x*1.5,gap), on=step(an,t)*step(.004,t);
    vec3 K=mix(B*(vQ.y<.5?.42:.85),C,on); K=mix(K,vec3(1.1,.78,.30),vQ.z*(.25+.22*sin(uTime*7.)));
    float own=vQ.y<.5?0.:1., in0=exp(-max(d-.32,0.)*1.1)*step(.32,d); c=K*band+mix(B*own,C,on*.7)*in0*.16; a=max(max(rim*.74,band*.96),in0*.10*own); }
  if(vT<34&&C.r>3.*max(C.g,C.b)) a=max(a,min(.8,.6*max(c.r,0.))); // 붉은 빛은 밑의 보랏빛 바닥을 가려 분홍이 되지 않게 한다
  a=clamp(a*al,0.,1.); o=vec4(max(c,0.)*al*(vT==3||vT==28||vT==30||vT==31||vT>33?1.:uGain),a); // 구슬과 사거리 표시는 그대로 둔다
}
`;

// ---------------------------------------------------------------- 빛 번짐과 마무리
GLSL.DOWN_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst;
vec3 f(vec2 d){ vec3 c=min(texture(uT,vUv+d*uPx).rgb,vec3(20.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,2.6,l); } return c; }
void main(){ vec3 c=f(vec2(0.))*4.+f(vec2(-1.,-1.))+f(vec2(1.,-1.))+f(vec2(-1.,1.))+f(vec2(1.,1.)); o=vec4(c/8.,1.); }
`;
GLSL.UP_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=texture(uT,vUv+vec2(-2.,0.)*uPx).rgb+texture(uT,vUv+vec2(2.,0.)*uPx).rgb+texture(uT,vUv+vec2(0.,-2.)*uPx).rgb+texture(uT,vUv+vec2(0.,2.)*uPx).rgb;
  c+=2.*(texture(uT,vUv+vec2(-1.,1.)*uPx).rgb+texture(uT,vUv+vec2(1.,1.)*uPx).rgb+texture(uT,vUv+vec2(-1.,-1.)*uPx).rgb+texture(uT,vUv+vec2(1.,-1.)*uPx).rgb); o=vec4(c/12.*uK,1.); }
`;
GLSL.FINAL_FS = GLSL.NOISE + `
in vec2 vUv; out vec4 o; uniform sampler2D uT,uBloom; uniform float uTime,uGray,uHurt,uShift,uDark,uBloomK; uniform vec3 uTint,uEye,uF,uR,uU,uSpot[9]; uniform int uNS;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 d=vUv-.5; float v=dot(d,d); vec3 s; if(uShift>.0005){ s=vec3(texture(uT,vUv+d*uShift).r,texture(uT,vUv).g,texture(uT,vUv-d*uShift).b); } else s=texture(uT,vUv).rgb;
  vec3 b=texture(uBloom,vUv).rgb; vec3 c=s*.86+b*uBloomK; c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.12*(1.-uGray)); c+=uTint*b*.2; c=pow(aces(c),vec3(1./2.2));
  c*=1.-smoothstep(.12,.62,v)*.55; c=mix(c,vec3(.55,.02,.04),smoothstep(.10,.55,v)*uHurt);
  if(uDark>.003){ // 암전: 바닥의 자리를 되짚어, 빛이 닿지 않는 곳을 일렁이는 어둠으로 덮는다
    vec3 ray=uF+uR*(vUv.x*2.-1.)+uU*(vUv.y*2.-1.); vec2 q=(uEye+ray*((.5-uEye.y)/min(ray.y,-.05))).xz; float n=fbm(q*.30+vec2(uTime*.07,-uTime*.05)), li=0.;
    for(int i=0;i<uNS;i++){ float r=uSpot[i].z; li=max(li,1.-smoothstep(r*.74,r*1.03,length(q-uSpot[i].xy)+(n-.5)*1.5)); }
    vec3 mist=vec3(.011,.007,.026)+vec3(.030,.018,.070)*smoothstep(.45,.85,n); c=mix(c,mix(mist,c,li),smoothstep(0.,.75,uDark)); }
  c+=(hash12(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.013; o=vec4(c,1.); }
`;
