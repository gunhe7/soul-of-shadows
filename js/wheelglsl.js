// SHADOWS 원본 원판의 셰이더 (four-shadows/cpp/wheel_shaders.hpp, forge_shaders.hpp, hall_shaders.hpp). 재질과 빛은 원본 그대로다.
// 더한 것은 셋: 원판 위에 선 유닛의 그림자, 기술이 뿌리는 빛, 남은 시간을 가리키는 숫자 단추의 불빛.
'use strict';
const WHEEL_GLSL = (() => {
const COMMON = `
in vec2 vUv,vP; in vec3 vW; out vec4 o;
uniform mat4 uM; uniform vec3 uEye,uKey,uTint,uHotC; uniform vec4 uA,uB,uC,uD; uniform float uTime,uSweep,uHot,uAlpha; uniform sampler2D uTex;
const float PI=3.14159265; const vec3 GOLD=vec3(1.,.70,.31), BRONZE=vec3(.46,.27,.12);
/** 금속과 유리에 비치는 밤의 홀: 왼쪽 위 고딕 창, 오른쪽 위 달, 지평선의 촛불 띠, 천천히 훑고 가는 빛 */
vec3 hall(vec3 R,float ro){
  float s=mix(.015,.42,ro), k=1./(1.+ro*2.6);
  vec3 c=mix(vec3(.020,.012,.034),vec3(.125,.095,.27),smoothstep(-.9,1.,R.y));
  float hz=exp(-pow((R.y+.13)/(.085+s),2.)); c+=vec3(1.30,.72,.30)*hz*(.42+.34*sin(R.x*11.+1.3)*(1.-ro)+.10*sin(R.x*27.))*mix(1.25,.8,ro);
  vec3 wn=vec3(-.471,.624,.624), wx=normalize(cross(vec3(0,1,0),wn)), wy=cross(wn,wx); float f=dot(R,wn);
  if(f>0.){ vec2 u=vec2(dot(R,wx),dot(R,wy))/f; float x=abs(u.x), e=.015+s; float arch=.54-x*x*2.6;
    float in1=smoothstep(.34+e,.34-e,x)*smoothstep(-.52-e,-.52+e,u.y)*smoothstep(arch+e,arch-e,u.y);
    float bar=mix(smoothstep(.014,.034,x)*smoothstep(.012,.030,abs(u.y+.12)),.9,smoothstep(.0,.35,ro)); c+=vec3(1.02,1.0,1.12)*in1*bar*(3.1*k+.35); }
  c+=vec3(.60,.52,1.35)*pow(max(dot(R,vec3(.635,.555,.537)),0.),mix(70.,5.,ro))*mix(3.0,.55,ro);
  c+=vec3(1.35,.60,.18)*pow(max(dot(R,vec3(.72,-.42,.552)),0.),mix(150.,8.,ro))*mix(3.4,.45,ro);
  float u=R.x*.88+R.y*.40; c+=vec3(1.45,1.22,.92)*exp(-pow((u-uSweep)/(.045+s*.7),2.))*2.3*k;
  return c; }
float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
/** 금속: 비침 + 손끝을 따라다니는 등불 + 보랏빛 역광 */
vec3 metal(vec3 N,vec3 V,vec3 P,vec3 f0,float ro){
  float nv=clamp(dot(N,V),0.,1.); vec3 F=f0+(1.-f0)*pow(1.-nv,5.)*(1.-ro); vec3 e=hall(reflect(-V,N),ro); e=mix(e,vec3(1.10,.96,.78)*dot(e,vec3(.35,.45,.20)),.62);
  vec3 c=e*F*1.05, L=uKey-P; float d2=dot(L,L); L/=sqrt(d2); float nl=max(dot(N,L),0.), nh=max(dot(N,normalize(L+V)),0.), at=1./(1.+d2*uD.w);
  c+=f0*vec3(1.12,1.,.86)*nl*(.30+min(ggx(nh,ro*ro)*.24,3.4))*(.35+1.1*at);
  vec3 L2=vec3(.62,.38,.686); c+=f0*vec3(.42,.32,1.)*(max(dot(N,L2),0.)*.10+min(ggx(max(dot(N,normalize(L2+V)),0.),max(ro*ro,.06))*.05,1.2));
  return c+f0*.035; }
vec3 tone(vec3 c){ c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(.4545)); }
`;
const TILE = `
uniform sampler2D uTile; float F(vec2 p){ return texture(uTile,p*.125).r; } float F2(vec2 p){ return texture(uTile,p*.125).g; } float F1(vec2 p){ return texture(uTile,p*.0625).b; }
`;
const OUT = `
uniform mat4 uVP,uTurn,uView; out vec2 vUv,vP; out vec3 vW,vN,vL,vG,vMat;
void put(vec3 p,vec3 n){ vL=p; vec4 g=uTurn*vec4(p,1.); vG=g.xyz; vW=mat3(uView)*vG; vN=mat3(uView)*(mat3(uTurn)*n); vP=vec2(0.); gl_Position=uVP*g; }
`;
return {
  VS: OUT + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aM;
void main(){ vUv=aUv; vMat=aM; put(aP,aN); }
`,
  CLAW_VS: OUT + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aM; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB;
void main(){ vUv=aUv; vMat=vec3(aM.x,iB.y,aM.z); vec3 p=aP*vec3(mix(.6,1.,min(iB.x,1.)),iB.x,iB.x), n=aN; float c=cos(iA.w),s=sin(iA.w);
  p=vec3(p.x,p.y*c-p.z*s,p.z*c+p.y*s); n=vec3(n.x,n.y*c-n.z*s,n.z*c+n.y*s); vec2 d=vec2(sin(iA.z),-cos(iA.z)), t=vec2(-d.y,d.x);
  put(vec3(iA.x+d.x*(.232+p.z)+t.x*p.x,.032+p.y,iA.y+d.y*(.232+p.z)+t.y*p.x),vec3(d.x*n.z+t.x*n.x,n.y,d.y*n.z+t.y*n.x)); }
`,
  FS: GLSL.NOISE + COMMON + GLSL.BUMP + TILE + `
in vec3 vN,vL,vG,vMat; uniform mat4 uView; uniform vec4 uHole[7],uHi[7],uCol[7],uRun,uRing; uniform vec3 uGlow; uniform float uLit,uLin,uDim; uniform sampler2D uTag;
uniform float uStud,uNight; uniform vec4 uPlace; uniform mat4 uLightVP; uniform highp sampler2DShadow uShadow; uniform int uNL; uniform vec4 uLP[16]; uniform vec3 uLC[16];
/** 원판 위에 선 것들의 그림자 */
float shadowAt(vec3 p){ vec4 q=uLightVP*vec4(p,1.); vec3 s=q.xyz/q.w*.5+.5; if(s.x<.002||s.y<.002||s.x>.998||s.y>.998||s.z>1.) return 1.; float a=hash12(gl_FragCoord.xy)*6.2831, t=0.; for(float i=0.;i<6.;i++) t+=texture(uShadow,vec3(s.xy+vec2(cos(a+i*2.4),sin(a+i*2.4))*sqrt((i+.5)/6.)*.0021,s.z-.0022)); return t/6.; }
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
    if(id<7){ vec4 h=uHi[id]; c=mix(c,c*h.rgb*1.6,min(h.a,1.)*.5)+h.rgb*h.a*(.34+.9*pow(1.-nv,2.)); } }
  else if(m==1){ // 흑요석 원반: 보랏빛 결, 금실 상감
    for(int i=0;i<7;i++){ vec2 q=vG.xz-uHole[i].xy; float d=length(q); if(d<.222) discard; ao*=mix(.30,1.,smoothstep(.240,.315,d)); ao*=1.-.55*uHole[i].z*smoothstep(.31,.12,length(q-vec2(.085,.055))); }
    if(r<.288) discard; ao*=mix(.36,1.,smoothstep(.306,.38,r))*mix(.42,1.,smoothstep(.850,.79,r));
    float w1=F(vL.xz*5.+3.), w=F(vL.xz*3.7+w1*2.2+1.7), ve=(1.-smoothstep(0.,.022,abs(w-.5)))*smoothstep(.35,.6,w1); vec3 alb=mix(vec3(.007,.0045,.017),vec3(.044,.023,.104),smoothstep(.28,.72,w)); alb=mix(alb,vec3(.25,.17,.46),ve*.6); float ro=.10+.16*n2;
    float px=fwidth(r)*1.1, an=atan(vL.x,-vL.z)/(2.*PI)*7., dl=abs(fract(an)-.5)*2.*PI/7.*r; // 칸 사이 가운데 줄
    float gd=1.-smoothstep(.0028,.0028+px,abs(r-.826)); gd=max(gd,1.-smoothstep(.0018,.0018+px,abs(r-.812))); gd=max(gd,1.-smoothstep(.0024,.0024+px,abs(r-.336))); gd=max(gd,(1.-smoothstep(.0026,.0026+px,dl))*(smoothstep(.336,.342,r)-smoothstep(.42,.43,r)+smoothstep(.70,.71,r)-smoothstep(.808,.812,r)));
    { vec2 q=vec2((fract(an)-.5)*2.*PI/7.*r,r-.757); q=abs(q); float st=pow(q.x/.030,.62)+pow(q.y/.046,.62); gd=max(gd,1.-smoothstep(1.-px*14.,1.+px*14.,st)); } // 칸 사이의 네 갈래 별
    vec3 f0=vec3(.055); vec3 e=hall(reflect(-V,N),ro+.06); c=alb*(vec3(.15,.12,.27)+vec3(1.,.90,.84)*max(dot(N,L),0.)*1.15)*ao+e*(f0*.62+.80*pow(1.-nv,4.))*mix(.3,1.,ao)*.62;
    c=mix(c,metal(normalize(N+vec3(n2-.5,0.,0.)*.10),V,vW,vec3(1.,.70,.34),.26)*(.5+.5*ao)*.74,gd); c+=sp*(alb*4.5+.055+.42*gd)*mix(.5,1.,ao);
    if(uRun.w>0.){ vec2 d=uRun.xy; float t=dot(vG.xz,d), o=abs(vG.x*d.y-vG.z*d.x); float on=smoothstep(uRun.z-.05,uRun.z,t)*smoothstep(uRun.w+.10,uRun.w,t)*step(0.,t); c+=(uGlow*2.6*exp(-o*42.)+vec3(1.5,1.4,1.2)*exp(-o*150.))*on; } }
  else if(m==2){ // 룬이 도는 쇠 고리
    float k=vUv.x*84.; vec2 f=vec2(fract(k)-.5,vUv.y-.5); float h=hash12(vec2(floor(k),4.)), gd=h<.1?9.:glyph(vec2(f.x*1.25,-f.y*1.02),h), w=max(fwidth(k)*.55,.02), ru=1.-smoothstep(.050,.050+w,gd), hl=exp(-max(gd-.04,0.)*9.);
    float ed=min(vUv.y,1.-vUv.y); ao*=mix(.35,1.,smoothstep(0.,.22,ed)); vec3 f0=mix(vec3(.040,.032,.066),vec3(.105,.085,.160),n2); c=metal(bump(N,vW,-.006*ru+.0012*n2,1.),V,vW,f0,.34)*ao;
    float a=atan(vG.x,-vG.z), da=abs(mod(a-uRing.x+PI,2.*PI)-PI), hd=uRing.z*exp(-pow((da-uRing.y)/.10,2.)), tr=uRing.z*.55*step(da,uRing.y)*exp(-(uRing.y-da)*1.6);
    float br=.62+.26*sin(uTime*1.3+floor(k)*.9)+uRing.w; vec3 vi=vec3(.46,.20,1.30); c+=vi*(ru*1.25+hl*.16)*br+(uGlow*1.6+.5)*(ru*2.2+hl*.5)*(hd*1.7+tr)+sp*.12; }
  else if(m==3){ // 구슬이 앉는 그릇
    float k=vUv.y, pr=uHole[id].z; vec4 h=uHi[id]; float sh=mix(1.,.28,pr); vec3 alb=mix(vec3(.007,.005,.016),vec3(.030,.018,.066),n); N=normalize(N+(n2-.5)*.05);
    c=alb*(.12+.9*max(dot(N,L),0.))*sh+hall(reflect(-V,N),.13+.10*n2)*(.032+.6*pow(1.-nv,4.))*sh*.8+vec3(.10,.045,.30)*pow(k,3.)*.42*mix(1.,.4,pr); c*=mix(.35,1.,smoothstep(1.04,.80,k)); c+=uCol[id].rgb*pr*exp(-(1.-k)*5.)*.8; c+=h.rgb*h.a*(.035+.62*pow(k,7.)); }
  else if(m==4){ // 옆벽: 세로로 골을 판 쇠
    float k=fract(vUv.x*98.); N=bump(N,vW,.012*sin(k*PI),1.); c=metal(N,V,vW,vec3(.115,.080,.155),.34)*(.35+.65*sin(k*PI))*ao; }
  else if(m==5){ // 받침: 움직이지 않는 돌 고리
    vec3 alb=mix(vec3(.011,.008,.020),vec3(.046,.032,.078),n)*(.6+.8*n2); float k=vUv.x*98.+.5, tk=(1.-smoothstep(.030,.075,abs(fract(k)-.5)))*step(.955,vUv.y); ao*=mix(.40,1.,smoothstep(1.0,1.05,r)); c=alb*(vec3(.16,.13,.27)+vec3(1.,.90,.84)*max(dot(N,L),0.)*1.35)*ao+hall(reflect(-V,N),.30)*(.035+.6*pow(1.-nv,4.))*ao*.6; c=mix(c,metal(N,V,vW,vec3(.95,.62,.28),.30)*ao*.6,tk*.75); c+=vec3(.10,.045,.30)*exp(-(r-1.0)*26.)*(.5+uRing.w); }
  else if(m==6){ // 가운데 축: 보랏빛 칠보 위의 금 숫자
    vec2 q=vL.xz/.288; float k=length(q), a=atan(q.y,q.x); float ray=.5+.5*cos(a*24.+sin(k*9.)*.4), wv=.5+.5*cos(k*46.+cos(a*12.)*1.6); float gu=(ray*.5+wv*.5); vec3 e=mix(vec3(.016,.006,.062),vec3(.072,.022,.250),gu)*mix(1.2,.5,k*k); // 유리 아래 부챗살 새김
    float pl=.5+.5*sin(uTime*1.6); c=e*(.45+1.1*max(dot(N,L),0.))+vec3(.20,.08,.62)*pow(k,4.)*.55+uGlow*uRing.z*.18+hall(reflect(-V,N),.06)*(.030+.7*pow(1.-nv,5.)); c+=vec3(.42,.24,1.1)*exp(-k*k*3.)*(.045+.045*pl);
    float rr=abs(k-.86); c=mix(c,metal(N,V,vW,vec3(1.,.68,.32),.25)*.74,1.-smoothstep(.014,.028,rr)); c*=mix(.45,1.,smoothstep(1.02,.90,k)); }
  else if(m==7){ // 남은 턴 숫자를 새긴 단추
    float k=length(vUv), on=1.-step(.5,abs(float(id)-uStud)); vec3 e=mix(vec3(.030,.018,.070),vec3(.012,.008,.026),k)+vec3(1.5,.56,.10)*on*(.8+.2*sin(uTime*3.)); c=e*(.4+1.2*max(dot(N,L),0.))+hall(reflect(-V,N),.12)*(.025+.6*pow(1.-nv,4.)); c*=mix(.4,1.,smoothstep(1.02,.8,k)); vec2 q=vUv*.62; if(max(abs(q.x),abs(q.y))<.5) c=inlay(uTag,vec2((q.x+.5+float(id))/8.,(q.y+.5)*.5),c,N,V,vec3(1,0,0),mat3(uView)*vec3(0.,-.42,.91),.05+1.5*on); }
  else if(m==8){ // 발동 명패
    float lt=uLit*(.86+.14*sin(uTime*2.6)), b=F(vUv*vec2(3.,1.)+7.); vec3 T=vec3(1,0,0), S=mat3(uView)*vec3(0.,-.9,.42); vec2 q=vec2(vUv.x*.375,.5+vUv.y*.5); float lk=max(dot(N,L),0.);
    vec3 off=inlay(uTag,q,vec3(.030,.018,.072)*(.5+.9*lk)*(.7+.6*b)+hall(reflect(-V,N),.22)*.05,N,V,T,S,.0); vec3 gold=metal(normalize(N+(b-.5)*.12),V,vW,vec3(1.,.62,.22),.34)*.55+vec3(.62,.30,.055)*(.72+.35*b)*lt+vec3(1.,.55,.14)*.16*lt; float a=texture(uTag,q).r, g=texture(uTag,q+vec2(-.0012,.010)).g;
    vec3 on=mix(gold*(1.-.45*texture(uTag,q).g)+vec3(1.,.8,.4)*max(g-texture(uTag,q).g,0.)*.5,vec3(.055,.020,.006),a); c=mix(off,on,uLit); }
  else { // 수정
    vec3 T=refract(-V,N,.66), t=mix(vec3(.44,.20,1.25),vec3(1.25,.62,.16),uLit); float f=pow(1.-nv,3.); c=hall(reflect(-V,N),.05)*(.10+.9*f)+t*(.30+.9*pow(max(T.y*.5+.5,0.),2.))*(.8+.2*sin(uTime*2.2)); }
  vec3 w=uPlace.xyz+vG*uPlace.w, dl=vec3(0.); c*=mix(.42,1.,shadowAt(w)); for(int i=0;i<uNL;i++){ vec3 d=uLP[i].xyz-w; float q2=dot(d,d), R=uLP[i].w; if(q2<R*R){ float k=1.-q2/(R*R); dl+=uLC[i]*k*k/(q2*.45+.7); } }
  c*=uDim*(1.+min(dl*.16,vec3(1.6))); o=vec4(c,1.); }
`,
  ORB_VS: `
uniform mat4 uVP,uView; uniform vec4 uPos; uniform int uType; out vec2 vUv,vP; out vec3 vW;
void main(){ vec2 c=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(uType==0?1.06:1.); vP=c; bool fl=uType>=2; vUv=c*.5+.5; mat3 R=transpose(mat3(uView)); vec3 w=fl?uPos.xyz+vec3(c.x,0.,-c.y)*uPos.w:uPos.xyz+(R[0]*c.x+R[1]*c.y)*uPos.w; vW=w; gl_Position=uVP*vec4(w,1.); }
`,
  ORB_FS: GLSL.NOISE + COMMON + `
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
`,
  TILE_FS: `
in vec2 vUv; out vec4 o;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p,float w,float s){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,w)+s,b=mod(i+1.,w)+s; return mix(mix(h(a),h(vec2(b.x,a.y)),f.x),mix(h(vec2(a.x,b.y)),h(b),f.x),f.y); }
float fb(vec2 p,float s){ float v=0.,a=.5,w=8.; for(int i=0;i<5;i++){ v+=a*n(p,w,s+float(i)*37.); p*=2.; w*=2.; a*=.5; } return v/.97; }
void main(){ vec2 p=vUv*8.; o=vec4(fb(p,3.),fb(p+3.7,211.),n(vUv*16.,16.,97.),1.); }
`,
};
})();
