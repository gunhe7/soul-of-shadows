// 다섯 유닛의 셰이더: 뼈로 움직이고, 어두운 천 / 두건 / 청동 금테 / 은보랏빛 갑옷 / 푸른 보석 / 수정 날 / 룬이 흐르는 천을 칠한다
'use strict';
GLSL.HERO_VS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aMat; layout(location=2) in vec4 aNrm; layout(location=3) in vec2 aUv; layout(location=9) in uvec4 aBone;
layout(location=4) in vec4 iP; layout(location=5) in vec4 iA; layout(location=6) in vec4 iB; layout(location=7) in vec4 iC;
uniform mat4 uVP; uniform float uMirror,uSize,uGrow,uUvK; uniform highp sampler2D uBones; out vec3 vP,vN,vL; out vec2 vUv,vE; flat out int vM; flat out vec4 vA,vB,vC;
mat4x3 bone(uint b){ int x=int(b)*3, y=int(iC.x+.5); vec4 r0=texelFetch(uBones,ivec2(x,y),0), r1=texelFetch(uBones,ivec2(x+1,y),0), r2=texelFetch(uBones,ivec2(x+2,y),0); return mat4x3(r0.x,r1.x,r2.x,r0.y,r1.y,r2.y,r0.z,r1.z,r2.z,r0.w,r1.w,r2.w); }
void main(){
  float w=float(aBone.z)/255.; mat4x3 B=bone(aBone.x)*(1.-w)+bone(aBone.y)*w; vec3 p0=aPos*uSize;
  vec3 p=B*vec4(p0,1.); vN=mat3(B[0],B[1],B[2])*aNrm.xyz; p=p*iP.w; p.y*=iC.w; p+=iP.xyz; if(uGrow>0.) p+=normalize(vN+vec3(0.,1e-5,0.))*uGrow;
  vP=p; vL=p0; vUv=aUv*uUvK; vE=vec2(aNrm.w,aMat.y/255.); vM=int(aMat.x+.5); vA=iA; vB=iB; vC=iC; if(uMirror>.5) p.y=-p.y; gl_Position=uGrow>0.&&iA.w<7.?vec4(2.,2.,2.,1.):uVP*vec4(p,1.);
}
`;
GLSL.HERO_CUT = `
bool gone(vec3 L, vec4 A, vec4 B){ if(B.y<=0.) return false; float dn=grain3(L*vec3(9.,7.,9.)+A.w*31.)*.75+L.y*.12; return dn<B.y*1.1; }
`;
GLSL.HERO_DEPTH_FS = GLSL.NOISE + GLSL.HERO_CUT + `
in vec3 vP,vN,vL; in vec2 vUv,vE; flat in int vM; flat in vec4 vA,vB,vC; void main(){ if(vB.w>.5||vM==9||gone(vL,vA,vB)) discard; }
`;
/** 적의 테두리 (씨앗이 8 이상인 유닛만) */
GLSL.HERO_EDGE_FS = GLSL.NOISE + GLSL.HERO_CUT + `
in vec3 vP,vN,vL; in vec2 vUv,vE; flat in int vM; flat in vec4 vA,vB,vC; out vec4 o;
void main(){ if(vB.w>0.){ float q=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(q<vB.w) discard; } if(gone(vL,vA,vB)) discard; o=vec4(1.05,.028,.022,1.); }
`;
/** 구운 텍스처를 입은 유닛: uC 색, uN 법선과 빛나는 정도(색의 알파에 담긴다), uM 가려짐 거칠기 금속. 적은 보랏빛 천을 붉게 물들인다 */
GLSL.HERO_TEX_FS = GLSL.NOISE + GLSL.LIGHT + GLSL.HERO_CUT + `
in vec3 vP,vN,vL; in vec2 vUv,vE; flat in int vM; flat in vec4 vA,vB,vC; out vec4 o; uniform float uMirror,uFill; uniform sampler2D uC,uN,uM;
void main(){
  vec4 C=texture(uC,vUv); vec3 M=texture(uM,vUv).rgb; vec2 n=texture(uN,vUv).rg*2.-1.; vec3 dx=dFdx(vP), dy=dFdy(vP); vec2 ux=dFdx(vUv), uy=dFdy(vUv);
  if(uMirror>.5&&vP.y<.0) discard;
  float ghost=vB.w, dz=vB.y, real=vB.z; if(ghost>0.){ float q=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(q<ghost) discard; }
  if(gone(vL,vA,vB)) discard;
  vec3 V=normalize(uEye-vP), N=normalize(vN); if(uMirror>.5) V=normalize(vec3(uEye.x,-uEye.y,uEye.z)-vP); if(dot(N,V)<0.) N=-N;
  { vec3 a=cross(dy,N), b=cross(N,dx), T=a*ux.x+b*uy.x, B=-(a*ux.y+b*uy.y); float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); float q=vA.g<0.?1.3:1.; N=normalize(T*k*n.x*q+B*k*n.y*q+N*sqrt(max(1.-dot(n,n),.05))); } // 텍스처의 결을 따라 법선을 기울인다
  int m=vM; bool rift=vA.g<0., red=!rift&&vA.r>vA.b, cloth=m==0||m==1||m==11, glows=m==5||m==6||m==9;
  // 게임의 푸른 빛 아래에서도 시안의 보랏빛과 금빛으로 보이게 색을 맞춘다
  float au=m==2?1.:rift?(cloth?M.b:0.):cloth?smoothstep(.015,.075,C.r-C.b):0.; // 금테와, 천에 수놓은 금실
  vec3 c0=C.rgb, gd=mix(pow(c0,vec3(.68))*vec3(1.16,1.05,.86),vec3(1.,.64,.27)*(.16+1.25*pow(dot(c0,vec3(.30,.55,.15)),.62)),.72); { float y=dot(c0,vec3(.30,.55,.15)); c0=mix(vec3(y),c0,.80)*(cloth?mix(vec3(1.80,1.78,1.36),vec3(.98,.96,.80),smoothstep(.05,.16,y)):vec3(1.06,.98,.84)); }
  if(rift){ float y=dot(C.rgb,vec3(.30,.55,.15)); c0=mix(vec3(y),C.rgb,.84)*vec3(1.10,1.05,.94)*(cloth?mix(2.5,1.25,smoothstep(.0,.07,y)):mix(1.05,1.55,smoothstep(.0,.30,y))); } // 균열의 몬스터: 구운 색의 명암을 또렷하게
  if(red){ gd*=vec3(1.05,.92,.88); c0=mix(c0,c0.bgr*vec3(.80,.50,.52),cloth?1.:m==7?.75:.45); } // 적
  c0=mix(c0,gd,au);
  c0=mix(c0,c0*vec3(1.22,1.02,.80),real*.3);
  vec3 E=C.rgb; if(red){ float w=smoothstep(.25,1.,min(E.r,E.g)); E=vec3(E.b*1.15,mix(E.g*.24,E.g,w),mix(E.r*.35,E.r,w)); } E=mix(E,E*vec3(1.5,1.05,.5),real*.15);
  float nv=max(dot(N,V),0.), e=C.a; Surf s; s.alb=c0*(1.-.75*e)*vE.y; s.rough=clamp(m==2?M.g*.74:M.g,.06,1.); s.metal=M.b; s.ao=M.r*vE.y; s.wrap=cloth?.24*(1.-au):m==7?.12:0.; s.spec=cloth?mix(.55,1.,au):1.;
  vec3 ex=E*e*(glows?1.18+.35*pow(1.-nv,3.):.85)*(1.+(glows?.9:1.3)*max(vC.y,0.));
  if(m==9){ float q=grain3(vL*21.+vec3(0.,uTime*.5,uTime*.3)); ex*=.72+.62*smoothstep(.35,.85,q); ex+=E*pow(1.-nv,3.)*.6; } // 별을 담은 구슬
  if(cloth&&e>.02) ex*=.78+.30*sin(uTime*1.5-vL.y*7.+vA.w*20.);
  if(rift) ex*=glows?.80:.66+.24*sin(uTime*1.6-vL.y*2.4+vL.z*2.+vA.w*20.); // 돌 틈과 살 밑으로 공허가 흐른다
  if(m==4){ s.alb*=.25; s.ao*=.2; s.spec=.05; }
  if(m==5) ex+=envMap(reflect(-V,N),.08)*.22;
  if(vC.y<-.5){ float l=dot(C.rgb,vec3(.35,.40,.25)); s.alb=mix(vec3(.026,.021,.044),vec3(.215,.180,.290),smoothstep(.0,.42,l)); s.metal=0.; s.rough=.55; s.wrap=0.; ex=glows?E*e*.65:vec3(0.); } // 석상
  float sh=uMirror>.5?.8:shadowAt(vP,normalize(vN)); if(cloth) sh=mix(sh,1.,.18);
  s.emis=vec3(0.); vec3 c=shade(s,vP,N,V,sh,vec3(0.),0.);
  c+=s.alb*(vec3(.52,.47,.74)*uFill+vec3(.16,.14,.22))*(.35+.65*nv)*(rift&&!cloth?s.ao*s.ao:s.ao)*(1.-.55*s.metal); // 그린 색이 어두운 데서도 읽히게 하는 옅은 빛
  { float l=max(c.r,max(c.g,c.b)); if(l>.9) c*=(.9+(l-.9)*.28)/l; } c+=ex; // 금속의 번쩍임은 눌러서 번지지 않게
  // 뒤쪽 위에서 흘러드는 테두리 빛
  float rim=pow(1.-nv,2.8)*smoothstep(-.25,.8,dot(N,normalize(vec3(-.45,.55,-.7)))), rim2=pow(1.-nv,3.4)*smoothstep(-.1,.9,dot(N,normalize(vec3(.8,.15,-.5))));
  if(m!=4) c+=(red?vec3(1.05,.42,.46):rift?vec3(.74,.52,1.12):vec3(.60,.50,1.25))*rim*(cloth?.50:.80)*mix(.35,1.,s.ao)+(red?vec3(.9,.25,.2):vec3(.28,.34,1.1))*rim2*.28*s.ao;
  c=mix(c,(red?vec3(.16,.022,.05):vec3(.060,.030,.17)),smoothstep(.40,.0,(vP.y-vC.z))*.34); // 발치의 어스름
  if(m!=4) c+=vec3(1.,.70,.28)*pow(1.-nv,cloth?3.2:1.8)*real*.42;
  vec3 hot=red?vec3(1.7,.85,.55):rift?vec3(1.45,.90,1.95):vec3(.75,1.15,1.8); c+=(vec3(1.)+hot)*vB.x*.9*(.35+.65*pow(1.-nv,1.2));
  if(dz>0.){ float dn=grain3(vL*vec3(9.,7.,9.)+vA.w*31.)*.75+vL.y*.12, ed=1.-smoothstep(.0,.085,dn-dz*1.1); c+=mix(vec3(1.6,.35,.06),hot*2.,.55)*ed*2.4; }
  o=vec4(clamp(c,0.,40.),1.); if(!(c.r+c.g+c.b<1e5)) o=vec4(0.,0.,0.,1.);
}
`;
GLSL.HERO_FS = GLSL.NOISE + GLSL.LIGHT + GLSL.BUMP + GLSL.HERO_CUT + `
in vec3 vP,vN,vL; in vec2 vUv,vE; flat in int vM; flat in vec4 vA,vB,vC; out vec4 o; uniform float uMirror,uFill;
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float vox(vec3 p){ return grain3(p)*.62+grain3(p*2.17+3.1)*.38; }
float arcd(vec2 p,vec2 c,float r){ return abs(length(p-c)-r); }
/** 천에 흐르는 룬: 가운데 줄기에서 갈라지는 가지와 고리. q 는 미터 */
float runes(vec2 q){ q.x=abs(q.x); float y=mod(q.y,.21)-.105, d=abs(q.x)+.004;
  d=min(d,seg(vec2(q.x,y),vec2(0.,.05),vec2(.032,.02))); d=min(d,seg(vec2(q.x,y),vec2(.032,.02),vec2(.032,-.03))); d=min(d,seg(vec2(q.x,y),vec2(0.,-.02),vec2(.02,-.045))); d=min(d,arcd(vec2(q.x,y),vec2(0.,.0),.014)); return d; }
/** 넓은 옷자락의 룬: 서로 얽힌 원과 물결 */
float swirl(vec2 q){ float w=.36, k=floor(q.x/w); vec2 p=vec2(q.x-(k+.5)*w,q.y); p.y+=.18*mod(k,2.); float r=floor(p.y/.36); p.y-=(r+.5)*.36; vec2 a=abs(p); float d=arcd(p,vec2(0.),.074);
  d=min(d,max(arcd(p,vec2(0.),.092),.030-a.x)); d=min(d,abs(a.x+a.y-.052)*.707); d=min(d,abs(pow(a.x/.036,.7)+pow(a.y/.036,.7)-1.)*.02); // 두 겹의 고리 속 마름모와 별
  d=min(d,max(a.x,a.y-.18)+max(0.,.092-a.y)*1.6); d=min(d,seg(a,vec2(0.,.145),vec2(.040,.118))); d=min(d,seg(a,vec2(.040,.118),vec2(.058,.140))); d=min(d,seg(a,vec2(.092,0.),vec2(.150,0.))); d=min(d,seg(a,vec2(.150,0.),vec2(.170,.030))); return d; }
void main(){
  if(uMirror>.5&&vP.y<.0) discard;
  float ghost=vB.w, dz=vB.y, real=vB.z; if(ghost>0.){ float q=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(q<ghost) discard; }
  if(gone(vL,vA,vB)) discard;
  vec3 V=normalize(uEye-vP), N=normalize(vN); if(uMirror>.5) V=normalize(vec3(uEye.x,-uEye.y,uEye.z)-vP); if(dot(N,V)<0.) N=-N;
  vec3 N0=N, team=vA.rgb; bool rift=team.g<0., red=!rift&&team.r>team.b;
  vec3 hue=red?vec3(.62,.045,.085):vec3(.215,.085,.66), glowC=red?vec3(1.65,.26,.13):vec3(.16,.60,1.75), hot=red?vec3(1.7,.85,.55):vec3(.75,1.15,1.8), GOLD=vec3(.93,.60,.36); if(rift){ hue=vec3(.30,.085,.66); glowC=vec3(.80,.20,1.85); hot=vec3(1.45,.90,1.95); }
  hue=mix(hue,vec3(.60,.33,.09),real*.30); glowC=mix(glowC,vec3(1.5,.92,.32),real*.22);
  float e=vE.x*4., aw=max(fwidth(e),.02), ao=vE.y; Surf s; s.emis=vec3(0.); s.wrap=0.; s.metal=0.; s.ao=pow(ao,1.25); s.alb=vec3(.03); s.rough=.6; s.spec=1.; vec3 ex=vec3(0.);
  float nv=max(dot(N,V),0.), fr=pow(1.-nv,3.); int m=vM; bool cloth=m==0||m==1||m==8||m==11, trimmed=m==0||m==1||m==3||m==7||m==8||m==10;
  float g=trimmed?1.-smoothstep(1.-aw,1.+aw,e):0., line=trimmed?smoothstep(1.,1.25,e)*(1.-smoothstep(1.25,2.1,e)):0.;
  if(m==0){ float n=fbm3(vL.xy*vec2(9.,5.)+vL.z*7.); s.alb=vec3(.034,.026,.052)*(.55+.9*n)+hue*.012; s.rough=.72; s.wrap=.2; s.spec=.5; N=bump(N,vP,n*.012,1.); ex=hue*.05*fr; }
  else if(m==1){ float n=fbm3(vUv*vec2(5.,9.)+vL.yz*3.), w=.5+.5*sin((vL.x+vL.z)*900.)*sin(vL.y*900.), pf=1.-smoothstep(.2,.8,fwidth(vL.y)*900./6.28);
    s.alb=hue*(.10+.52*n*n+.18*n+.04*w*pf)*mix(.5,1.1,smoothstep(.3,1.75,vL.y)); s.rough=.60; s.wrap=.22; s.spec=.45; N=bump(N,vP,n*.010,1.); ex=hue*(.020+.40*fr); float st=(1.-smoothstep(.10,.10+aw,abs(e-1.75)))*step(aw,.5); s.alb=mix(s.alb,GOLD*.4,st*.7); }
  else if(m==11){ float n=vnoise(vUv*7.); s.alb=hue*(.12+.14*n); s.rough=.7; s.wrap=.3; s.spec=.3; ex=hue*(.02+.18*fr); }
  else if(m==3){ float n=fbm3(vL.xy*13.+vL.zx*9.), sc=1.-smoothstep(.0,.06,abs(vnoise(vec2(dot(vL.xy,vec2(.8,.6))*90.,dot(vL.zy,vec2(-.6,.8))*7.))-.5)); s.alb=mix(vec3(.235,.205,.31),vec3(.56,.50,.67),n*.75+.2)*mix(1.,.72,line); s.metal=.82; s.rough=.27+.16*n+.10*sc; ex=vec3(.020,.015,.034)+hue*.10*fr; }
  else if(m==10){ float n=fbm3(vL.xy*11.+vL.zx*8.); s.alb=mix(vec3(.060,.048,.095),vec3(.145,.118,.205),n)*mix(1.,.6,line); s.metal=.70; s.rough=.30+.18*n; ex=hue*(.018+.12*fr); }
  else if(m==7){ float n=fbm3(vL.xy*17.+vL.z*23.); s.alb=mix(vec3(.030,.023,.042),vec3(.088,.066,.105),n); s.rough=.42+.2*n; s.metal=.12; N=bump(N,vP,n*.008,1.); ex=hue*.05*fr; }
  else if(m==8){ float n=fbm3(vUv*vec2(6.,5.)+vA.w*3.); vec3 deep=red?vec3(.22,.018,.026):vec3(.045,.060,.30); s.alb=mix(vec3(.030,.022,.055),deep,.35+.6*n); s.rough=.58; s.wrap=.35; s.spec=.5;
    bool wide=vUv.y>1.3; vec2 q=wide?vec2(vUv.x,vUv.y-1.4):vUv; float d=wide?swirl(q*vec2(1.,1.05)):runes(q), px=fwidth(d), lo=wide?smoothstep(.30,.72,q.y):smoothstep(.16,.42,q.y), l=1.-smoothstep(.0035,.0035+max(px,.0022),d), a=exp(-d*55.);
    float pul=.72+.28*sin(uTime*1.5-q.y*7.+vA.w*20.); ex=(glowC*(l*1.25+a*.34)+hot*l*.25)*lo*pul*(1.+1.4*vC.y)*(1.-g)+hue*.18*fr; }
  else if(m==2){}
  else if(m==4){ s.alb=vec3(.0015); s.rough=.95; s.ao=.05; s.spec=.05; ex=hue*pow(1.-nv,4.)*.03; }
  else if(m==5){ // 깎은 보석: 면마다 다르게 빛난다
    vec3 r=refract(-V,N,.66), c=reflect(r,normalize(vec3(sin(vL.x*3.),.3,1.))); float f=.5+.5*sin(dot(N,vec3(7.1,11.3,5.7))+uTime*.7), t=pow(max(dot(r,normalize(vec3(-.3,-.6,-.4))),0.),2.);
    s.alb=glowC*.10; s.rough=.05; ex=glowC*(.30+.55*f+.8*t)+hot*(pow(f,7.)*.55+fr*.8); if(rift){ float hi=smoothstep(.0,1.5,vL.y); s.alb=vec3(.20,.06,.42); s.rough=.16; ex=mix(vec3(.17,.030,.46),vec3(.62,.24,1.10),pow(f,1.6))*(.55+.35*hi)+hot*(pow(f,9.)*.30+fr*.22+.10*(1.-smoothstep(.0,.35,e))); } ex*=1.+.8*vC.y; ex+=envMap(reflect(-V,N),.06)*.35; }
  else if(m==6){ // 수정 날: 날 끝이 가장 밝다
    float d=1.-clamp(vUv.x,0.,1.), ed=pow(d,3.), n=fbm3(vL.yz*9.+vL.x*5.); s.alb=mix(vec3(.10,.13,.26),vec3(.38,.46,.72),.4+.4*n); if(red) s.alb=s.alb.brg*vec3(1.2,.55,.6); s.metal=.35; s.rough=.10+.10*n; ex=glowC*(.26+.30*n+1.15*ed)+hot*ed*.55+hot*fr*.5; ex*=1.+1.1*vC.y; }
  else if(m==9){ // 별을 담은 구슬
    float n=grain3(vL*21.+vec3(0.,uTime*.5,uTime*.3)), n2=grain3(vL*44.-uTime*.4); s.alb=glowC*.05; s.rough=.06; ex=glowC*(.35+1.0*smoothstep(.35,.85,n)+.9*fr)+hot*(pow(n2,5.)*1.6+pow(1.-nv,5.)*1.1); ex*=1.+.9*vC.y; }
  else if(m==12){ // 깎인 바위: 모서리가 닳아 밝고, 틈으로 보랏빛이 샌다
    float n=vox(vL*7.), n2=vox(vL*23.+3.), w=1.-smoothstep(.0,1.7,e+(n2-.5)*1.6), k=(1.-smoothstep(.0,.030,abs(vox(vL*3.1+7.)-.5)))*smoothstep(.45,.7,n);
    s.alb=mix(vec3(.034,.027,.060),vec3(.125,.098,.205),n*.8+.25*n2); s.alb=mix(s.alb,vec3(.33,.27,.52),w*.62); s.rough=.62-.18*w; s.spec=.7; N=bump(N,vP,n2*.012,1.); ex=glowC*k*.5+hue*.10*fr; }
  else if(m==13){ // 각진 비늘
    float n=vox(vL*9.), n2=vnoise(vec2(vL.z*26.+vL.x*9.,vL.y*30.)), w=1.-smoothstep(.0,1.7,e+(n-.5)*1.5);
    s.alb=mix(vec3(.036,.022,.082),vec3(.165,.090,.36),clamp(n*.7+.35*n2-.05+.25*N.y,0.,1.)); s.alb=mix(s.alb,vec3(.40,.28,.70),w*.45); s.rough=.42+.16*n2; s.spec=.8; s.metal=.12; N=bump(N,vP,(n2*.6+n*.4)*.010,1.); ex=hue*(.015+.24*fr); }
  else if(m==14){ // 찢어진 옷자락과 날개막: 끝으로 갈수록 타오른다
    float v=clamp(vUv.y,0.,1.), n=vox(vL*vec3(6.,4.,6.)-vec3(0.,uTime*.35,0.)), vein=1.-smoothstep(.0,.05,abs(vox(vL*5.+3.)-.5));
    s.alb=mix(vec3(.040,.020,.095),vec3(.34,.10,.72),v*.8+.2*n); s.rough=.55; s.wrap=.5; s.spec=.35; ex=glowC*(.015+.34*pow(v,2.4)*(.45+.9*n)+.07*vein*v)+hot*pow(v,8.)*.22+hue*.25*fr; ex*=1.+vC.y; }
  if(vC.y<-.5){ float n=fbm3(vL.xy*5.+vL.z*4.), k=smoothstep(.05,.0,abs(fbm3(vL.xy*3.+vL.zx*2.)-.5)); s.alb=mix(vec3(.030,.024,.050),vec3(.135,.112,.185),n)*(1.-.5*k)*(m==4?.1:1.); s.metal=0.; s.rough=.55; s.wrap=0.; ex=m==5||m==9?glowC*.7:vec3(0.); } // 석상
  if(m==2) g=1.;
  if(g>0.){ float n=fbm3(vL.xy*26.+vL.z*19.); vec3 ga=GOLD*(.62+.42*n)*mix(.62,1.,smoothstep(.0,.6,ao)); s.alb=mix(s.alb,ga,g); s.metal=mix(s.metal,1.,g); s.rough=mix(s.rough,.27+.15*n,g); s.spec=mix(s.spec,1.,g); s.wrap*=1.-g; ex=mix(ex,GOLD*.030,g);
    if(cloth&&aw<.5) N=normalize(N0-slope(N0,vP,e)*clamp((e-.5)*2.,-1.,1.)*g*.010); }
  float sh=uMirror>.5?.8:shadowAt(vP,N); if(cloth) sh=mix(sh,1.,.15); sh*=mix(.45,1.,smoothstep(.15,.75,ao));
  s.emis=ex; vec3 c=shade(s,vP,N,V,sh,vec3(0.),0.);
  // 그림처럼: 뒤쪽 위에서 흘러드는 보랏빛 테두리 빛과, 앞쪽의 옅은 빛
  float rim=pow(1.-nv,2.6)*smoothstep(-.25,.8,dot(N,normalize(vec3(-.45,.55,-.7)))), rim2=pow(1.-nv,3.2)*smoothstep(-.1,.9,dot(N,normalize(vec3(.8,.15,-.5))));
  if(m!=4) c+=(red?vec3(1.05,.42,.46):rift?vec3(.85,.42,1.35):vec3(.62,.48,1.35))*rim*(cloth?.62:.95)*mix(.4,1.,ao)+(red?vec3(.9,.25,.2):vec3(.28,.34,1.2))*rim2*.35*ao;
  c+=s.alb*(vec3(.40,.35,.62)*uFill)*max(dot(N,V),0.)*ao*(1.-.6*s.metal);
  c=mix(c,(red?vec3(.16,.022,.05):vec3(.075,.030,.20)),smoothstep(.42,.0,(vP.y-vC.z))*.45); // 발치의 어스름
  float f2=pow(1.-nv,1.8); if(m!=4) c+=vec3(1.,.70,.28)*f2*real*.42;
  c+=(vec3(1.)+hot)*vB.x*.9*(.35+.65*pow(1.-nv,1.2));
  if(dz>0.){ float dn=grain3(vL*vec3(9.,7.,9.)+vA.w*31.)*.75+vL.y*.12, ed=1.-smoothstep(.0,.085,dn-dz*1.1); c+=mix(vec3(1.6,.35,.06),hot*2.,.55)*ed*2.4; }
  o=vec4(clamp(c,0.,40.),1.); if(!(c.r+c.g+c.b<1e5)) o=vec4(0.,0.,0.,1.);
}
`;
