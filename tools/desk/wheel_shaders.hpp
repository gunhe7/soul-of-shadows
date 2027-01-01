// 공용 원판의 셰이더. 금속과 비치는 홀은 대장간(forge_shaders.hpp)의 것을 함께 쓴다.
// 빛 계산은 보는 사람 기준 좌표(x 오른쪽, y 위, z 보는 쪽)에서 한다: 원판이 돌아도 빛은 제자리에 머문다.
#pragma once
#include "forge_shaders.hpp" // HEAD, NOISE_FN, FG_COMMON

/** uTurn = 도는 몸통의 회전, uView = 월드 -> 보는 사람 기준 회전 */
#define WH_OUT R"(
uniform mat4 uVP,uTurn,uView; out vec2 vUv,vP; out vec3 vW,vN,vL,vG,vMat;
void put(vec3 p,vec3 n){ vL=p; vec4 g=uTurn*vec4(p,1.); vG=g.xyz; vW=mat3(uView)*vG; vN=mat3(uView)*(mat3(uTurn)*n); vP=vec2(0.); gl_Position=uVP*g; }
)"
static const char WH_VS[] = WH_OUT R"(
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aM;
uniform vec4 uHole[7],uHi[7];
void main(){ vUv=aUv; vMat=aM; vec3 p=aP; int id=int(aM.y+.5); if(aM.x<.5&&id<7){ vec4 h=uHole[id]; float q=1.-max(h.z,min(uHi[id].a,1.)); vec2 d=normalize(p.xz-h.xy); p-=aN*.0115*q; p.xz-=d*.010*q; } put(p,aN); } // 빈 홈의 금테는 가늘어진다
)";
/** 구슬을 무는 발톱: 테에 달린 경첩에서 젖혀지고 솟는다. iA = 칸 가운데 xz, 방향, 젖힌 각 / iB = 길이, 칸 번호 */
static const char WH_CLAW_VS[] = WH_OUT R"(
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aM; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB;
void main(){ vUv=aUv; vMat=vec3(aM.x,iB.y,aM.z); vec3 p=aP*vec3(mix(.6,1.,min(iB.x,1.)),iB.x,iB.x), n=aN; float c=cos(iA.w),s=sin(iA.w);
  p=vec3(p.x,p.y*c-p.z*s,p.z*c+p.y*s); n=vec3(n.x,n.y*c-n.z*s,n.z*c+n.y*s); vec2 d=vec2(sin(iA.z),-cos(iA.z)), t=vec2(-d.y,d.x);
  put(vec3(iA.x+d.x*(.232+p.z)+t.x*p.x,.032+p.y,iA.y+d.y*(.232+p.z)+t.y*p.x),vec3(d.x*n.z+t.x*n.x,n.y,d.y*n.z+t.y*n.x)); }
)";

/** uHole = 칸 가운데(월드 xz), 구슬이 있는 정도, 구슬의 높이 / uHi = 칸의 강조 빛 / uCol = 구슬 빛깔, 발동 중인 정도
 *  uRun = 기운이 흐르는 칸의 방향 xz, 앞머리와 꼬리 반지름 / uRing = 룬을 훑는 빛: 시작 각, 나아간 각, 세기, 전체 밝기 */
static const char WH_FS[] = NOISE_FN FG_COMMON BUMP_FN TILE_FN R"(
in vec3 vN,vL,vG,vMat; uniform mat4 uView; uniform vec4 uHole[7],uHi[7],uCol[7],uRun,uRing; uniform vec3 uGlow; uniform float uLin,uDim; uniform sampler2D uSign;
float seg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
float glyph(vec2 f,float h){ float d=9.; vec2 a=vec2(-.16,-.3),b=vec2(-.16,.3),c=vec2(.16,.3),e=vec2(.16,-.3),m=vec2(0.);
  d=min(d,seg(f,a,b)); if(h>.3) d=min(d,seg(f,b,m)); if(h>.45) d=min(d,seg(f,m,e)); if(fract(h*7.)>.5) d=min(d,seg(f,c,m)); if(fract(h*13.)>.5) d=min(d,seg(f,a,e)); if(fract(h*23.)>.6) d=min(d,seg(f,c,e)); return d; }
/** 구슬이 둘레에 뿌리는 빛 */
vec3 spill(vec3 p){ vec3 s=vec3(0.); for(int i=0;i<7;i++){ float d=length(vec3(uHole[i].x,uHole[i].w,uHole[i].y)-p); s+=uCol[i].rgb*uHole[i].z*(1.+1.6*uCol[i].w)*exp(-max(d-.17,0.)*11.); } return s; }
/** 새긴 글자: r = 또렷한 글자, g = 번진 글자(높이). tx, ty = 그림의 가로와 세로가 놓인 방향 (보는 사람 기준) */
vec3 inlay(sampler2D T,vec2 uv,vec3 under,vec3 N,vec3 V,vec3 tx,vec3 ty,float glow){ vec2 e=1.6/vec2(textureSize(T,0)); float a=texture(T,uv).r; if(a<.004) return under*(1.-.55*texture(T,uv+vec2(0.,-2.2)*e).g);
  float gx=texture(T,uv+vec2(e.x,0.)).g-texture(T,uv-vec2(e.x,0.)).g, gy=texture(T,uv+vec2(0.,e.y)).g-texture(T,uv-vec2(0.,e.y)).g; vec3 n=normalize(N-(tx*gx+ty*gy)*2.4);
  vec3 g=metal(n,V,vW,vec3(1.,.70,.32),.26)*.72+vec3(.26,.155,.050)+vec3(1.,.62,.24)*glow; return mix(under*(1.-.55*texture(T,uv+vec2(0.,-2.2)*e).g),g,a); }
void main(){
  int m=int(vMat.x+.5), id=int(vMat.y+.5); vec3 V=normalize(uEye-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N; float ao=vMat.z, n=F(vL.xz*7.+3.), n2=F(vL.xz*26.+vL.y*19.), r=length(vL.xz); vec3 c=vec3(0.), sp=spill(vG);
  float nv=max(dot(N,V),0.); vec3 L=uKey-vW; float d2=dot(L,L); L/=sqrt(d2);
  if(m==0||m==10||m==11){ // 금: 0 = 매끈한 고리, 10 = 꼬아 엮은 고리, 11 = 구슬처럼 이은 고리
    if(m==10){ float k=fract(vUv.x*70.+vUv.y*.95); N=bump(N,vW,.012*sin(k*PI),1.); ao*=.30+.70*sin(k*PI); }
    if(m==11){ float k=fract(vUv.x*132.); ao*=mix(.35,1.,sin(k*PI)); N=bump(N,vW,.008*sqrt(max(1.-pow(2.*k-1.,2.),0.)),1.); }
    vec3 f0=mix(vec3(.60,.32,.10),vec3(1.,.68,.32),clamp(n*1.7-.35,0.,1.)); c=metal(N,V,vW,f0,.15+.20*n2)*(.55+.6*ao)*ao*.74; c+=f0*sp*(.30+1.1*pow(1.-nv,2.));
    if(m==10) c+=(uGlow+.3)*uRing.z*.9;
    if(id<7){ vec4 h=uHi[id]; c=mix(c,dot(c,vec3(.4,.5,.1))*vec3(.50,.40,.66),.88*(1.-max(uHole[id].z,min(h.a,1.)))); c=mix(c,c*h.rgb*1.6,min(h.a,1.)*.5)+h.rgb*h.a*(.34+.9*pow(1.-nv,2.)); } }
  else if(m==2){ // 룬이 도는 쇠 고리
    float k=vUv.x*84.; vec2 f=vec2(fract(k)-.5,vUv.y-.5); float h=hash12(vec2(floor(k),4.)), gd=h<.1?9.:glyph(vec2(f.x*1.25,-f.y*1.02),h), w=max(fwidth(k)*.55,.02), ru=1.-smoothstep(.050,.050+w,gd), hl=exp(-max(gd-.04,0.)*9.);
    float ed=min(vUv.y,1.-vUv.y); ao*=mix(.35,1.,smoothstep(0.,.22,ed)); vec3 f0=mix(vec3(.040,.032,.066),vec3(.105,.085,.160),n2); c=metal(bump(N,vW,-.006*ru+.0012*n2,1.),V,vW,f0,.34)*ao;
    float a=atan(vG.x,-vG.z), da=abs(mod(a-uRing.x+PI,2.*PI)-PI), hd=uRing.z*exp(-pow((da-uRing.y)/.10,2.)), tr=uRing.z*.55*step(da,uRing.y)*exp(-(uRing.y-da)*1.6);
    float br=.62+.26*sin(uTime*1.3+floor(k)*.9)+uRing.w; vec3 vi=vec3(.46,.20,1.30); c+=vi*(ru*1.25+hl*.16)*br+(uGlow*1.6+.5)*(ru*2.2+hl*.5)*(hd*1.7+tr)+sp*.12; }
  else if(m==3){ // 구슬이 앉는 그릇
    float k=vUv.y, pr=uHole[id].z; vec4 h=uHi[id]; float sh=mix(1.,.28,pr); vec3 alb=mix(vec3(.007,.005,.016),vec3(.030,.018,.066),n); N=normalize(N+(n2-.5)*.05);
    c=alb*(.12+.9*max(dot(N,L),0.))*sh+hall(reflect(-V,N),.13+.10*n2)*(.032+.6*pow(1.-nv,4.))*sh*.8+vec3(.10,.045,.30)*pow(k,3.)*.42*mix(1.,.4,pr); c*=mix(.35,1.,smoothstep(1.04,.80,k)); c+=uCol[id].rgb*pr*exp(-(1.-k)*5.)*.8; c+=h.rgb*h.a*(.018+.50*pow(k,11.)); }
  else if(m==4){ // 옆벽: 세로로 골을 판 쇠
    float k=fract(vUv.x*98.); N=bump(N,vW,.012*sin(k*PI),1.); c=metal(N,V,vW,vec3(.115,.080,.155),.34)*(.35+.65*sin(k*PI))*ao; }
  else if(m==12){ // 보유 구슬 받침의 윗면: 칠을 올린 흑단, 둘레의 금줄, 금으로 새긴 이름
    for(int i=0;i<6;i++){ vec2 q=vG.xz-vec2((float(i)-2.5)*.509,.118); float d=length(q); if(d<.222) discard; ao*=mix(.34,1.,smoothstep(.240,.330,d)); ao*=1.-.5*uHole[i].z*smoothstep(.31,.12,length(q-vec2(.085,.055))); }
    vec2 b=vec2(1.585,.475)-abs(vL.xz-vec2(0.,-.025)); float e=min(min(b.x,b.y),(b.x+b.y-.09)*.7071), px=fwidth(e)*1.1, g=F(vL.xz*vec2(1.3,9.)+3.), g2=F(vL.xz*vec2(3.,46.)); vec3 alb=mix(vec3(.008,.005,.014),vec3(.056,.027,.062),g*.65+g2*.35);
    float gd=1.-smoothstep(.0050,.0050+px,abs(e-.040)); gd=max(gd,1.-smoothstep(.0022,.0022+px,abs(e-.064)));
    c=alb*(vec3(.15,.12,.27)+vec3(1.,.90,.84)*max(dot(N,L),0.)*1.25)*ao+hall(reflect(-V,N),.12+.14*g2)*(.034+.70*pow(1.-nv,4.))*mix(.3,1.,ao)*.62; c=mix(c,metal(N,V,vW,vec3(1.,.70,.34),.26)*(.5+.5*ao)*.78,gd); c+=sp*(alb*4.5+.05+.42*gd)*mix(.5,1.,ao);
    vec2 t=vec2((vL.x+1.2)/2.4,(vL.z+.445)/.30); if(t.x>0.&&t.x<1.&&t.y>.02&&t.y<.98) c=inlay(uSign,vec2(t.x,t.y*.5),c,N,V,vec3(1,0,0),mat3(uView)*vec3(0.,0.,1.),.05); }
  else if(m==13){ // 어두운 돌: 받침의 옆면과 주머니 접시
    vec3 alb=mix(vec3(.013,.009,.024),vec3(.052,.036,.090),n)*(.6+.8*n2); c=alb*(vec3(.16,.13,.27)+vec3(1.,.90,.84)*max(dot(N,L),0.)*1.35)*ao+hall(reflect(-V,N),.22+.12*n2)*(.036+.6*pow(1.-nv,4.))*ao*.62; }
  else if(m==14){ // 주머니 명패: 어두운 칠보 위의 금 글씨
    float b=F(vUv*vec2(4.,1.)+7.); c=inlay(uSign,vec2(vUv.x*.775,.5+vUv.y*.5),vec3(.034,.018,.082)*(.5+.9*max(dot(N,L),0.))*(.7+.6*b)+hall(reflect(-V,N),.20)*.045,N,V,vec3(1,0,0),mat3(uView)*vec3(0.,-.697,.717),.07); }
  else if(m==15){ // 장착판의 윗면: 원판과 같은 흑요석, 보랏빛 결, 금실 상감
    for(int i=0;i<3;i++){ vec2 q=vL.xz-vec2(.42+float(i)*.53,0.); float d=length(q); if(d<.222) discard; ao*=mix(.30,1.,smoothstep(.240,.315,d)); ao*=1.-.55*uHole[i].z*smoothstep(.31,.12,length(q-vec2(.085,.055))); }
    float fd=length(vL.xz-vec2(-1.50,.0)); ao*=mix(.35,1.,smoothstep(.30,.40,fd)); vec2 b=vec2(1.87,.335)-abs(vL.xz); float e=min(min(b.x,b.y),(b.x+b.y-.10)*.7071), px=fwidth(e)*1.1; ao*=mix(.45,1.,smoothstep(0.,.05,e));
    float w1=F(vL.xz*2.6+3.), w=F(vL.xz*1.9+w1*2.2+1.7), ve=(1.-smoothstep(0.,.020,abs(w-.5)))*smoothstep(.35,.6,w1), tx=smoothstep(-1.16,-1.02,vL.x)*smoothstep(.18,.04,vL.x); vec3 alb=mix(vec3(.009,.006,.022),vec3(.052,.027,.122),smoothstep(.28,.72,w)); alb=mix(alb,vec3(.25,.17,.46),ve*.55*(1.-.6*tx)); alb*=1.-.35*tx; float ro=.10+.16*n2;
    float gd=1.-smoothstep(.0050,.0050+px,abs(e-.036)); gd=max(gd,1.-smoothstep(.0020,.0020+px,abs(e-.056))); float qx=fwidth(vL.x)*1.1; gd=max(gd,(1.-smoothstep(.0026,.0026+qx,abs(vL.x-.125)))*step(.09,e)*smoothstep(.045,.055,abs(vL.z)));
    { vec2 q=abs(vec2(vL.x-.125,vL.z)); float st=pow(q.x/.026,.62)+pow(q.y/.050,.62); gd=max(gd,1.-smoothstep(1.-px*14.,1.+px*14.,st)); }
    vec3 f0=vec3(.055); vec3 e2=hall(reflect(-V,N),ro+.06); c=alb*(vec3(.17,.14,.30)+vec3(1.,.90,.84)*max(dot(N,L),0.)*1.25)*ao+e2*(f0*.62+.80*pow(1.-nv,4.))*mix(.3,1.,ao)*.62;
    c=mix(c,metal(normalize(N+vec3(n2-.5,0.,0.)*.10),V,vW,vec3(1.,.70,.34),.26)*(.5+.5*ao)*.78,gd); c+=sp*(alb*4.5+.055+.42*gd)*mix(.5,1.,ao);
    if(uRun.w>0.){ float o2=abs(vL.z); float on=smoothstep(uRun.x-.05,uRun.x,vL.x)*smoothstep(uRun.y+.10,uRun.y,vL.x); c+=(uGlow*2.6*exp(-o2*42.)+vec3(1.5,1.4,1.2)*exp(-o2*150.))*on; } c+=(uGlow+.25)*uRing.z*exp(-max(fd-.28,0.)*13.)*1.4; }
  else { // 수정
    vec3 T=refract(-V,N,.66), t=vec3(.44,.20,1.25); float f=pow(1.-nv,3.); c=hall(reflect(-V,N),.05)*(.10+.9*f)+t*(.30+.9*pow(max(T.y*.5+.5,0.),2.))*(.8+.2*sin(uTime*2.2)); }
  c*=uAlpha*uDim; o=vec4(uLin>.5?c:tone(c),1.); }
)";

/** 보는 사람을 향한 원: uType 0 = 유리 구슬(깊이는 진짜 공), 1 = 더하는 빛, 2 = 바닥 그림자와 후광 (바닥에 눕는다)
 *  uPos = 가운데와 반지름, uA = 그림 칸 xy, 칸 수 xy, uB = 발동 빛 rgb, 세기
 *  uHeap = 주머니에 쌓인 구슬일 때: 더미를 감싸는 큰 공의 높이와 반지름 (이 겉면에서 깊이 들어간 틈은 어둡다), 그림을 돌린 각, 켬 */
static const char WH_ORB_VS[] = R"(
uniform mat4 uVP,uView; uniform vec4 uPos; uniform int uType; out vec2 vUv,vP; out vec3 vW;
void main(){ vec2 c=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(uType==0?1.06:1.); vP=c; bool fl=uType>=2; vUv=c*.5+.5; mat3 R=transpose(mat3(uView)); vec3 w=fl?uPos.xyz+vec3(c.x,0.,-c.y)*uPos.w:uPos.xyz+(R[0]*c.x+R[1]*c.y)*uPos.w; vW=w; gl_Position=uVP*vec4(w,1.); }
)";
static const char WH_ORB_FS[] = NOISE_FN FG_COMMON R"(
uniform mat4 uVP,uView; uniform vec4 uPos; uniform int uType; uniform float uLin,uDim,uGray; uniform vec4 uHeap;
/** 화면에 보일 색 -> 나중에 색을 맞추면 그 색이 되는 빛의 세기 */
vec3 inv(vec3 d){ vec3 y=min(pow(d,vec3(2.2)),vec3(.95)), a=2.51-2.43*y, b=.03-.59*y; return (-b+sqrt(b*b+.56*a*y))/(2.*a); }
void main(){ float d=length(vP);
  if(uType==1){ float g=pow(max(1.-d,0.),2.2); vec3 v=uB.rgb*uB.a*g*uDim; o=vec4(uLin>.5?v*v*1.6+v*.10:v,0.); gl_FragDepth=gl_FragCoord.z; return; }
  if(uType==3){ o=vec4(0.,0.,0.,pow(max(1.-d,0.),1.3))*uAlpha; gl_FragDepth=gl_FragCoord.z; return; }
  if(uType==2){ float r=d*uPos.w; float s=smoothstep(1.26,1.05,r)*.72, g=exp(-max(r-1.16,0.)*7.)*(.7+.3*sin(uTime*.9)); vec3 v=vec3(.12,.055,.32)*g*smoothstep(1.21,1.12,r); o=vec4(uLin>.5?v*v*1.4+v*.12:v,s)*uAlpha; gl_FragDepth=gl_FragCoord.z; return; }
  float w=fwidth(d); if(d>1.) discard; vec3 n=vec3(vP,sqrt(max(1.-d*d,0.))); mat3 R=transpose(mat3(uView)); vec3 nw=R*n, p=uPos.xyz+nw*uPos.w; vec4 q=uVP*vec4(p,1.); gl_FragDepth=clamp(q.z/q.w*.5+.5,0.,1.);
  float hc=cos(uHeap.z), hs=sin(uHeap.z); vec2 uv=(uA.xy+.5+mat2(hc,hs,-hs,hc)*vP*vec2(.5,-.5)*.968)/uA.zw; vec3 c=texture(uTex,uv).rgb; c*=c; // 구슬 그림 = 정면에서 본 유리 공
  float low=smoothstep(-.050,.085,p.y); c*=mix(.20,1.,low); // 그릇에 잠긴 아랫부분
  float bd=exp(-pow((p.y-.058)/.026,2.))*step(p.y,.12); c+=vec3(1.,.66,.28)*bd*(.10+.34*smoothstep(-.2,.9,-nw.x)+.20*smoothstep(.3,1.,nw.x))*smoothstep(-.1,.5,nw.z+.3); // 둘러싼 금테가 유리에 비친다
  if(uHeap.w>.5){ float k=(uHeap.y-length(p-vec3(0.,uHeap.x,0.)))/uPos.w; low=mix(1.,.10,smoothstep(.12,1.35,k)); c*=low; }
  float f=pow(1.-n.z,3.); c+=vec3(.20,.13,.48)*f*.55*low; c+=uB.rgb*uB.a*(.16+1.3*f);
  c+=vec3(1.,.97,.9)*pow(max(dot(n,normalize(vec3(-.42,.66,.62))),0.),240.)*.8;
  c=mix(c,vec3(dot(c,vec3(.3,.55,.15))),.38*uGray)*(1.-.36*uGray); c=pow(clamp(c,0.,1.),vec3(.5))*sqrt(uDim); o=vec4(uLin>.5?inv(c):c,1.)*(1.-smoothstep(1.-w*1.5,1.,d))*uAlpha; }
)";
