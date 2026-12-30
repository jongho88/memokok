// 계절 입력창: 비어 있고 쓰지 않을 때는 입력창이 그 계절의 픽셀 장면이 되고, 누르면 보통 입력창으로 돌아와요.
// 겨울(12~2월) 얼음 연못 · 봄(3~5월) 들판 · 여름(6~8월) 바다 · 가을(9~11월) 들녘
(function () {
'use strict';
var S = 1.5, TOP = 36, W = 0, HH = 0, H = 0, size = '', seen = true, seed = 7, shade = '';
var cv = document.createElement('canvas'), g = cv.getContext('2d'), trail = document.createElement('canvas'), tg = trail.getContext('2d'), frost = document.createElement('canvas'), fg = frost.getContext('2d');
cv.className = 'sncv'; cv.setAttribute('aria-hidden', 'true');
var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; }).observe(cv);
function R(){seed=(seed*16807)%2147483647;return seed/2147483647}
function sprite(map,pal){var c=document.createElement('canvas');c.width=12;c.height=map.length;var x=c.getContext('2d');
 map.forEach(function(r,j){for(var i=0;i<r.length;i++){var k=pal[r[i]];if(k){x.fillStyle=k;x.fillRect(i,j,1,1)}}});return c}
function px(x,y,c,wd,ht){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),wd||1,ht||1)}
function line(ctx,x0,y0,x1,y1,c){x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);ctx.fillStyle=c;
 var dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1,e=dx+dy,n=0;
 while(n++<900){ctx.fillRect(x0,y0,1,1);if(x0==x1&&y0==y1)break;var e2=2*e;if(e2>=dy){e+=dy;x0+=sx}if(e2<=dx){e+=dx;y0+=sy}}}
function path(t,ph,ry,sp){var u=t*sp+ph;return{x:W*.5+Math.sin(u)*W*.39+Math.sin(u*2.3)*W*.04,y:HH*ry+Math.sin(u*2)*9+Math.cos(u*.7)*4,dir:Math.cos(u)>=0?1:-1}}
function shadow(x,y,wd){g.fillStyle=shade;g.fillRect(Math.round(x-wd/2),Math.round(y),wd,1);g.fillRect(Math.round(x-wd/2+2),Math.round(y+1),wd,1)}
function winter() {
shade = 'rgba(50,100,150,.2)';
var BODY=[
"....ww......",
"...ohho.....",
"..ohHHho....",
"..ohhhho....",
".owwwwwwo...",
"..offfeo....",
"..offffo....",
".ossssso....",
".occCCcco...",
"occcCCccco..",
"ofocccccofo.",
"..occccco...",
"..owwwwwo..."];
var LEGS=[["..oppoppo...","..opo.opo...",".obbo.obbo..",".iiii.iiii.."],
          ["...opppo....","..oppopp....",".obbo..obbo.","iiii....iiii"],
          ["...opppo....","...oppo.....","...obbbo....","..iiiiii...."]];
var SIT=["..occccco...","..opppppppo.","..obbbbbobbo"];
function pal(hat,hatL,coat,coatL,scarf){return{o:'#2b3446',h:hat,H:hatL,w:'#fdfdff',f:'#f6c9a4',e:'#2b3446',s:scarf,c:coat,C:coatL,p:'#3d4a66',b:'#6b4334',i:'#8fa3b8'}}
function kid(p){return{p:p,st:LEGS.map(function(l){return sprite(BODY.concat(l),p)}),sit:sprite(BODY.slice(0,11).concat(SIT),p)}}
var A=kid(pal('#d9452b','#f0765a','#d9452b','#ee6b4e','#ffd166')),
    B=kid(pal('#2f6fb0','#5c9bd6','#2f6fb0','#4d8cca','#e85d75')),
    C=kid(pal('#3f8f63','#66b586','#e8a33a','#f7c35f','#3f8f63')),
    D=kid(pal('#7a57b5','#a283d8','#7a57b5','#977ace','#ffffff'));
function fern(x,y,a,len,d){var x2=x+Math.cos(a)*len,y2=y+Math.sin(a)*len;line(fg,x,y,x2,y2,d>1?'rgba(255,255,255,.95)':'rgba(255,255,255,.7)');
 line(fg,x+1,y+1,x2+1,y2+1,'rgba(110,170,215,.28)');if(d<=0)return;
 for(var i=1;i<=3;i++){var t=i/4,bx=x+(x2-x)*t,by=y+(y2-y)*t;fern(bx,by,a-.85,len*.34*(1.2-t),d-1);fern(bx,by,a+.85,len*.34*(1.2-t),d-1)}}
var flakes=[];for(var i=0;i<34;i++)flakes.push({x:R(),y:R(),v:.04+R()*.08,p:R()*6,z:R()<.22?2:1});
function draw(img,x,y,dir){var X=Math.round(x-6),Y=Math.round(y-img.height);g.save();g.translate(X+(dir<0?12:0),Y);g.scale(dir<0?-1:1,1);g.drawImage(img,0,0);
 g.globalAlpha=.16;g.translate(0,img.height*2+1);g.scale(1,-.8);g.drawImage(img,0,img.height*.25);g.restore()}
function scarf(x,y,dir,c,t){for(var i=0;i<6;i++)px(x-dir*(4+i),y-11+Math.round(Math.sin(t*9-i*.9)*(i>1?1:0)),c,1,i<4?2:1)}
function skater(k,q,t,off){var f=[0,1,0,2][Math.floor(t*5+off)%4];shadow(q.x,q.y,10);scarf(q.x,q.y,q.dir,k.p.s,t+off);draw(k.st[f],q.x,q.y-(f==1?1:0),q.dir);
 var fade='rgba(255,255,255,.95)';tg.fillStyle=fade;tg.fillRect(Math.round(q.x-3),Math.round(q.y),1,1);tg.fillRect(Math.round(q.x+2),Math.round(q.y+(f==1?1:0)),1,1)}
function sled(q){var x=Math.round(q.x),y=Math.round(q.y);shadow(x,y+1,14);px(x-8,y-3,'#8a5a3b',16,2);px(x-8,y-3,'#c08a5e',16,1);px(x-6,y-1,'#5b3a28',1,1);px(x+5,y-1,'#5b3a28',1,1);
 px(x-9,y,'#2b3446',17,1);px(x+(q.dir>0?8:-10),y-2,'#2b3446',2,2);draw(D.sit,x,y-3,q.dir);
 tg.fillStyle='rgba(255,255,255,.7)';tg.fillRect(x-7,y,1,1);tg.fillRect(x+6,y,1,1)}
function kite(t,hx,hy){var x=Math.round(Math.max(14,Math.min(W-14,hx-38+Math.sin(t*.9)*10))),y=Math.round(13+Math.sin(t*1.7)*4);
 var mx=(hx+x)/2,my=(hy+y)/2+9;line(g,hx,hy,mx,my,'#6a7f99');line(g,mx,my,x,y+8,'#6a7f99');
 for(var j=-8;j<=8;j++){var half=j<0?Math.round((8+j)*.8):Math.round((8-j)*.8);px(x-half-1,y+j,'#2b3446',half*2+3,1);
  if(half>0){px(x-half,y+j,j<0?'#f4683f':'#ffd166',half,1);px(x,y+j,j<0?'#ffd166':'#f4683f',half+1,1)}}
 px(x,y-8,'#2b3446',1,17);for(var i=1;i<16;i++){var tx=x+Math.round(Math.sin(t*6-i*.6)*2)+Math.round(i*.5),ty=y+8+i;px(tx,ty,'#d9452b');if(i%5==0)px(tx-1,ty,'#2f6fb0',3,2)}}
function snowman(x,y,t){function ball(cx,cy,r){for(var j=-r;j<=r;j++){var h=Math.floor(Math.sqrt(r*r-j*j)+.5);px(cx-h-1,cy+j,'#6f93b8',h*2+3,1);px(cx-h,cy+j,'#fff',h*2+1,1);if(j>0)px(cx+Math.max(0,h-3),cy+j,'#d6e9f8',Math.min(h,3)+1,1)}}
 shadow(x,y,18);ball(x,y-7,7);ball(x,y-17,5);px(x-4,y-22,'#2b3446',9,1);px(x-3,y-27,'#2b3446',7,5);px(x-3,y-24,'#d9452b',7,1);
 px(x-2,y-19,'#2b3446');px(x+2,y-19,'#2b3446');px(x,y-17,'#f08a2e',4,1);px(x-5,y-13,'#3f8f63',11,2);px(x+3,y-11,'#3f8f63',2,3);
 var a=Math.sin(t*2)>.6?-2:0;line(g,x-7,y-9,x-12,y-13,'#6b4334');line(g,x+7,y-9,x+12,y-13+a,'#6b4334')}
function build(){
 
 var t=Math.round(TOP/S),b=HH-2;seed=7;
 [[0,t+2,.62,34],[3,t,.16,24],[0,t+14,1.15,20],[W,t+2,2.45,40],[W-3,t,2.95,26],[W,t+18,2.0,24],[W,b,-2.6,26],[0,b,-.6,22]].forEach(function(f){fern(f[0],f[1],f[2],f[3],2)});
 [[.3,.95,-1.9],[.7,.3,.9],[.12,.55,.1]].forEach(function(s){var x=W*s[0],y=t+(HH-t)*s[1],a=s[2];
  for(var i=0;i<7;i++){a+=(R()-.5)*1.1;var nx=x+Math.cos(a)*(6+R()*9),ny=Math.max(t+4,Math.min(b,y+Math.sin(a)*(6+R()*9)));
   line(fg,x,y,nx,ny,'rgba(255,255,255,.9)');line(fg,x,y+1,nx,ny+1,'rgba(90,150,200,.3)');x=nx;y=ny}});
 for(var i=0;i<260;i++){var side=R()<.5,x=side?R()*W:(R()<.5?R()*9:W-R()*9),y=side?(R()<.5?t+R()*7:b-R()*7):t+R()*(b-t);fg.fillStyle='rgba(255,255,255,'+(.35+R()*.6)+')';fg.fillRect(x|0,y|0,1,1)}
}
return { build: build, scene: function (t) {
 var lead=path(t,0,.64,.55),rider=path(t-1.15,0,.64,.55),b=path(t,3.5,.55,.47),c=path(t,2.1,.71,.38);
 var list=[{y:HH*.5,f:function(){snowman(Math.round(W-20),Math.round(HH*.55),t)}},
  {y:lead.y,f:function(){line(g,lead.x-lead.dir*4,lead.y-6,rider.x+rider.dir*7,rider.y-5,'#5d7894');skater(A,lead,t,0)}},
  {y:rider.y,f:function(){sled(rider)}},
  {y:b.y,f:function(){skater(B,b,t,1.3);kite(t,b.x+b.dir*4,b.y-6)}},
  {y:c.y,f:function(){skater(C,c,t,2.6)}}];
 list.sort(function(a,b){return a.y-b.y}).forEach(function(o){o.f()});
 flakes.forEach(function(f){var y=((f.y+t*f.v)%1)*HH,x=(f.x*W+Math.sin(t*.8+f.p)*6+W)%W;px(x+1,y+1,'rgba(80,140,195,.25)',f.z,f.z);px(x,y,'#fff',f.z,f.z)});
} };
}
function spring() {
shade = 'rgba(50,100,40,.25)';
var BODY=[
"............",
"...ohhho....",
"..ohhHHho...",
".ohhhhhhho..",
".ohhhfffo...",
".ohhffeo....",
"..offffo....",
"...offo.....",
"..occCCco...",
".occcCCccco.",
".ofocccofo..",
"..occccco...",
"..opppppo..."];
var STRAW=["............","...ottto....","..otttTTo...",".ossssssso..","oottttttttoo","..hhffeo....","..offffo...."].concat(BODY.slice(7));
var LEGS=[["..oppoppo...","..opo.opo...",".obbo.obbo..",".iiii.iiii.."],
          ["...opppo....","..oppopp....",".obbo..obbo.","iiii....iiii"],
          ["...opppo....","...oppo.....","...obbbo....","..iiiiii...."]];
var SIT=["..occccco...","..opppppppo.","..obbbbbobbo"];
function pal(hair,hairL,shirt,shirtL,band,pants){return{o:'#3a3f52',h:hair,H:hairL,f:'#f6c9a4',e:'#2b3446',s:band,t:'#e8c46a',T:'#f6dc94',c:shirt,C:shirtL,p:pants,b:'#f4f6fb',i:'#8a94a8'}}
function kid(p,map){var m=map||BODY;return{p:p,st:LEGS.map(function(l){return sprite(m.concat(l),p)}),sit:sprite(m.slice(0,11).concat(SIT),p)}}
var A=kid(pal('#5a3d2e','#7a5540','#ffd45c','#ffe58f','#5cbf9a','#4a78b5')),
    B=kid(pal('#2f2a33','#4a4350','#8ed2f0','#b9e5f8','#ff9fc0','#51627f'),STRAW),
    C=kid(pal('#8a5a3b','#a9754f','#8fd6a4','#b7e8c4','#ff9fc0','#7a6aa8')),
    D=kid(pal('#3b2b28','#5b453f','#c7a8f0','#ddc8f8','#ffffff','#4a78b5'));
function tuft(x,y){line(fg,x,y,x-2,y-3,'#7fb75a');line(fg,x,y,x,y-4,'#6aa548');line(fg,x,y,x+2,y-3,'#8cc466')}
function flower(x,y,c){fg.fillStyle='#5f9a44';fg.fillRect(x,y+1,1,2);fg.fillStyle=c;fg.fillRect(x-1,y,3,1);fg.fillRect(x,y-1,1,3);fg.fillStyle='#ffd23f';fg.fillRect(x,y,1,1)}
function draw(img,x,y,dir){var X=Math.round(x-6),Y=Math.round(y-img.height);g.save();g.translate(X+(dir<0?12:0),Y);g.scale(dir<0?-1:1,1);g.drawImage(img,0,0);
g.restore()}
function skater(k,q,t,off){var f=[0,1,0,2][Math.floor(t*7+off)%4];shadow(q.x,q.y,10);draw(k.st[f],q.x,q.y-(f==1?1:0),q.dir);
}
function wheelr(cx,cy,t){for(var a=0;a<6.3;a+=.28)px(cx+Math.cos(a)*4,cy+Math.sin(a)*4,'#2b3446');line(g,cx,cy,cx+Math.cos(t)*3,cy+Math.sin(t)*3,'#8b98ab');px(cx,cy,'#d9452b')}
function sled(q){var x=Math.round(q.x),y=Math.round(q.y),d=q.dir,sp=q.x*.35;shadow(x,y+1,18);
 draw(D.sit,x-d,y-6,d);wheelr(x-7,y-4,sp);wheelr(x+7,y-4,sp);
 line(g,x-7*d,y-4,x-d,y-4,'#d9452b');line(g,x-d,y-4,x-3*d,y-9,'#d9452b');line(g,x-3*d,y-9,x+4*d,y-9,'#d9452b');line(g,x+4*d,y-9,x-d,y-4,'#d9452b');line(g,x+4*d,y-12,x+7*d,y-4,'#d9452b');line(g,x+4*d,y-12,x+6*d,y-13,'#2b3446')}
function puppy(q,t){var x=Math.round(q.x),y=Math.round(q.y),d=q.dir,f=Math.floor(t*9)%2;shadow(x,y,10);
 function r(dx,dy,wd,ht,c){px(d>0?x+dx:x-dx-wd,y+dy,c,wd,ht)}
 r(-6,-7,10,5,'#2b3446');r(-5,-6,8,3,'#d99a55');r(3,-12,5,1,'#2b3446');r(2,-11,7,6,'#2b3446');r(3,-4,5,1,'#2b3446');r(3,-11,5,7,'#e8ad6a');r(8,-8,3,4,'#2b3446');r(8,-7,2,2,'#f6d3a8');r(10,-8,1,1,'#2b3446');r(2,-11,3,6,'#8a5a3b');r(6,-9,1,2,'#2b3446');
 r(-8,-10+f,2,4,'#2b3446');r(f?-5:-6,-2,2,2,'#2b3446');r(f?1:2,-2,2,2,'#2b3446')}
function butterfly(x,y,t,c){var o=Math.abs(Math.sin(t*11))*3|0;px(x,y,'#2b3446',1,3);px(x-1-o,y-1,c,o+1,3);px(x+1,y-1,c,o+1,3)}
function net(q,t){var d=q.dir,hx=q.x+d*4,hy=q.y-7,sw=Math.sin(t*4)*3,nx=hx+d*10,ny=hy-12+sw;line(g,hx,hy,nx,ny,'#8a5a3b');
 for(var a=0;a<6.3;a+=.3)px(nx+Math.cos(a)*5,ny-2+Math.sin(a)*4,'#5f7d99');g.fillStyle='rgba(255,255,255,.65)';g.fillRect(Math.round(nx-3),Math.round(ny-3),7,3);g.fillRect(Math.round(nx-d*3-2),Math.round(ny),4,3);
 butterfly(Math.round(nx+d*12+Math.sin(t*2.4)*5),Math.round(ny-6+Math.sin(t*3.7)*5),t+1,'#ff8a3d')}
function snowman(x,y,t){shadow(x,y,26);px(x-3,y-18,'#5b3a28',7,18);px(x-2,y-18,'#8a5a3b',4,18);line(g,x,y-16,x-8,y-25,'#5b3a28');line(g,x+1,y-18,x+9,y-27,'#5b3a28');
 var sw=Math.round(Math.sin(t*1.4));
 function blob(cx,cy,r,c){for(var j=-r;j<=r;j++){var h=Math.floor(Math.sqrt(r*r-j*j)+.5);px(cx-h,cy+j,c,h*2+1,1)}}
 [[-10,-27,9],[9,-29,10],[0,-37,11],[-2,-26,9]].forEach(function(b){blob(x+b[0]+sw,y+b[1],b[2]+1,'#4f8a3a')});
 [[-10,-27,9],[9,-29,10],[0,-37,11],[-2,-26,9]].forEach(function(b){blob(x+b[0]+sw,y+b[1],b[2],'#86c25a')});
 [[-13,-31],[-5,-42],[3,-40],[8,-34],[-6,-28],[12,-28],[1,-31]].forEach(function(p){px(x+p[0]+sw,y+p[1],'#aedb7c',3,2);px(x+p[0]+sw+1,y+p[1]+1,'#d4f0a8')})}
function build(){
 
 var t=Math.round(TOP/S),b=HH-3,g0=Math.round(HH*.46);seed=11;
 for(var x=0;x<W;x++){var h=Math.round(Math.sin(x*.035)*5+Math.sin(x*.11)*1.5);fg.fillStyle='rgba(150,200,120,.45)';fg.fillRect(x,g0+h-7,1,7);fg.fillStyle='#9ccb77';fg.fillRect(x,g0+h-7,1,1)}
 for(var i=0;i<70;i++)tuft(Math.round(R()*W),Math.round(g0+R()*(b-g0)));
 var cols=['#ffffff','#ff8fb1','#ffb347','#b79cf0'];
 for(var i=0;i<34;i++)flower(Math.round(4+R()*(W-8)),Math.round(g0+2+R()*(b-g0-4)),cols[i%4]);
}
return { build: build, scene: function (t) {
 var lead=path(t,0,.66,.55),dog=path(t-.75,0,.69,.55),rider=path(t,3.6,.56,.5),b=path(t,2.1,.73,.38),c=path(t,5.0,.62,.33);
 var list=[{y:HH*.58,f:function(){snowman(Math.round(W-24),Math.round(HH*.6),t)}},
  {y:lead.y,f:function(){skater(A,lead,t,0)}},
  {y:dog.y,f:function(){puppy(dog,t)}},
  {y:rider.y,f:function(){sled(rider)}},
  {y:b.y,f:function(){skater(B,b,t,1.3);net(b,t)}},
  {y:c.y,f:function(){skater(C,c,t,2.6);butterfly(Math.round(c.x+c.dir*14+Math.sin(t*2)*4),Math.round(c.y-18+Math.sin(t*3.3)*4),t,'#ffcf3f')}}];
 list.sort(function(a,b){return a.y-b.y}).forEach(function(o){o.f()});
} };
}
function summer() {
shade = 'rgba(50,100,40,.25)';
var BODY=[
"............",
"...ohhho....",
"..ohhHHho...",
".ohhhhhhho..",
".ohhhfffo...",
".ohhffeo....",
"..offffo....",
"...offo.....",
"..occCCco...",
".offcCCcffo.",
".ofocccofo..",
"..occccco...",
"..opppppo..."];
var STRAW=["............","...ottto....","..otttTTo...",".ossssssso..","oottttttttoo","..hhffeo....","..offffo...."].concat(BODY.slice(7));
var LEGS=[["..oppoppo...","..opo.opo...",".obbo.obbo..",".iiii.iiii.."],
          ["...opppo....","..oppopp....",".obbo..obbo.","iiii....iiii"],
          ["...opppo....","...oppo.....","...obbbo....","..iiiiii...."]];
var SIT=["..occccco...","..opppppppo.","..obbbbbobbo"];
function pal(hair,hairL,shirt,shirtL,band,pants){return{o:'#3a3f52',h:hair,H:hairL,f:'#f6c9a4',e:'#2b3446',s:band,t:'#e8c46a',T:'#f6dc94',c:shirt,C:shirtL,p:pants,b:'#f4f6fb',i:'#8a94a8'}}
function kid(p,map){var m=map||BODY;return{p:p,st:LEGS.map(function(l){return sprite(m.concat(l),p)}),sit:sprite(m.slice(0,11).concat(SIT),p)}}
var A=kid(pal('#5a3d2e','#7a5540','#ffd45c','#ffe58f','#5cbf9a','#4a78b5')),
    B=kid(pal('#2f2a33','#4a4350','#8ed2f0','#b9e5f8','#ff9fc0','#51627f'),STRAW),
    C=kid(pal('#8a5a3b','#a9754f','#8fd6a4','#b7e8c4','#ff9fc0','#7a6aa8')),
    D=kid(pal('#3b2b28','#5b453f','#c7a8f0','#ddc8f8','#ffffff','#4a78b5'));
function draw(img,x,y,dir){var X=Math.round(x-6),Y=Math.round(y-img.height);g.save();g.translate(X+(dir<0?12:0),Y);g.scale(dir<0?-1:1,1);g.drawImage(img,0,0);
g.restore()}
function ripple(x,y,wd){g.fillStyle='rgba(255,255,255,.9)';g.fillRect(Math.round(x-wd/2),Math.round(y),3,1);g.fillRect(Math.round(x+wd/2-3),Math.round(y),3,1);g.fillRect(Math.round(x-3),Math.round(y+2),6,1)}
function wake(q){tg.fillStyle='rgba(255,255,255,.8)';tg.fillRect(Math.round(q.x-q.dir*8),Math.round(q.y+1),3,1)}
function swimmer(k,q,t,off,tube){var bob=Math.round(Math.sin(t*3+off)),x=Math.round(q.x),y=Math.round(q.y)+bob,d=q.dir,img=k.st[0];
 g.save();g.translate(x-6+(d<0?12:0),y-9);g.scale(d<0?-1:1,1);g.drawImage(img,0,0,12,10,0,0,12,10);g.restore();
 if(tube){for(var i=-8;i<=8;i++){var c=Math.floor((i+8)/4)%2?'#ffffff':tube;px(x+i,y,c,1,4)}px(x-8,y-1,'#2b3446',17,1);px(x-8,y+4,'#2b3446',17,1);px(x-9,y,'#2b3446',1,4);px(x+9,y,'#2b3446',1,4);ripple(x,y+5,24)}
 else{var a=Math.floor(t*4+off)%2;px(x+d*(a?6:4),y-(a?4:1),'#f6c9a4',2,3);ripple(x,y+1,18)}
 wake(q)}
function boat(q,t){var x=Math.round(q.x),y=Math.round(q.y+Math.sin(t*2.5)),d=q.dir;
 for(var j=0;j<14;j++){var wd=Math.round(j*.65)+1;px(d>0?x-wd:x+1,y-19+j,j>8?'#ffd23f':'#ffffff',wd,1);px(d>0?x-wd-1:x+1+wd,y-19+j,'#2f6f8f')}
 px(x,y-21,'#6b4334',1,17);px(d>0?x+1:x-4,y-21,'#2f8fd0',4,2);
 for(var j=0;j<5;j++){px(x-11+j,y-4+j,'#2b3446',23-j*2,1);if(j>0&&j<4)px(x-10+j,y-4+j,'#2f8fd0',21-j*2,1)}ripple(x,y+2,28);wake(q)}
function ball(x,y){var x=Math.round(x),y=Math.round(y);for(var j=-5;j<=5;j++){var h=Math.floor(Math.sqrt(25-j*j)+.5);px(x-h-1,y+j,'#2b3446',h*2+3,1);px(x-h,y+j,'#fff',h*2+1,1);px(x-h,y+j,'#2f8fd0',Math.max(0,h-2),1);px(x+3,y+j,'#ffc52e',Math.max(0,h-2),1)}}
function parasol(x,y,t){shadow(x,y,24);line(g,x,y,x-4,y-26,'#8a5a3b');line(g,x+1,y,x-3,y-26,'#6b4334');var cx=x-4,cy=y-24;
 for(var j=0;j<=10;j++){var h=Math.round(17*Math.sqrt(1-Math.pow((10-j)/10.5,2)));px(cx-h-1,cy-10+j,'#2b3446',h*2+3,1);for(var i=-h;i<=h;i++)px(cx+i,cy-10+j,Math.floor((i/(h+1)+1)*3)%2?'#ffd23f':'#2f8fd0')}
 px(cx-17,cy+1,'#2b3446',35,1);px(cx,cy-12,'#2b3446',1,2);
}
function build(){
 
 var t=Math.round(TOP/S),sea=Math.round(HH*.47);seed=5;
 function blob(cx,cy,rx,ry,c){fg.fillStyle=c;for(var j=-ry;j<=ry;j++){var h=Math.round(rx*Math.sqrt(1-j*j/(ry*ry+.1)));fg.fillRect(cx-h,cy+j,h*2+1,1)}}
 blob(W-20,t+13,6,6,'#ffd23f');blob(W-20,t+13,4,4,'#ffe680');
 fg.fillStyle='#4fb4d4';fg.fillRect(2,sea,W-4,1);
 for(var i=0;i<46;i++){var x=Math.round(5+R()*(W-16)),y=Math.round(sea+3+R()*(HH-sea-22)),l=3+(R()*6|0);fg.fillStyle='rgba(255,255,255,.55)';fg.fillRect(x,y,l,1)}
 for(var x=0;x<W;x++){var y=Math.round(HH-19+Math.sin(x*.09)*3-(x>W*.72?(x-W*.72)*.75:0));fg.fillStyle='#fff';fg.fillRect(x,y-2,1,2);fg.fillStyle='#f4dca0';fg.fillRect(x,y,1,HH-y)}
 for(var i=0;i<90;i++){var x=Math.round(R()*W),y=Math.round(HH-14+R()*12);fg.fillStyle=R()<.5?'#e2c27c':'#fff0c4';fg.fillRect(x,y,1,1)}
}
return { build: build, scene: function (t) {
 var a=path(t,0,.68,.45),b=path(t,3.7,.6,.36),bt=path(t,1.9,.53,.26),c={x:W*.34+Math.sin(t*.5)*6,y:HH*.74,dir:1},d={x:W*.57+Math.sin(t*.5)*6,y:HH*.73,dir:-1};
 var u=(Math.sin(t*2.1)+1)/2,air=Math.abs(Math.cos(t*2.1));
 var list=[{y:bt.y,f:function(){boat(bt,t)}},
  {y:b.y,f:function(){swimmer(B,b,t,1.3)}},
  {y:a.y,f:function(){swimmer(A,a,t,0,'#ffc52e')}},
  {y:c.y,f:function(){swimmer(C,c,t,2.6,'#3fbf8f')}},
  {y:d.y,f:function(){swimmer(D,d,t,4)}},
  {y:HH,f:function(){parasol(Math.round(W-22),Math.round(HH*.68),t);ball(c.x+8+(d.x-c.x-16)*u,c.y-16-air*16)}}];
 list.sort(function(a,b){return a.y-b.y}).forEach(function(o){o.f()});
} };
}
function autumn() {
shade = 'rgba(120,80,20,.25)';
var BODY=[
"............",
"...ohhho....",
"..ohhHHho...",
".ohhhhhhho..",
".ohhhfffo...",
".ohhffeo....",
"..offffo....",
"...offo.....",
"..occCCco...",
".occcCCccco.",
".ofocccofo..",
"..occccco...",
"..opppppo..."];
var STRAW=["............","...ottto....","..otttTTo...",".ossssssso..","oottttttttoo","..hhffeo....","..offffo...."].concat(BODY.slice(7));
var LEGS=[["..oppoppo...","..opo.opo...",".obbo.obbo..",".iiii.iiii.."],
          ["...opppo....","..oppopp....",".obbo..obbo.","iiii....iiii"],
          ["...opppo....","...oppo.....","...obbbo....","..iiiiii...."]];
var SIT=["..occccco...","..opppppppo.","..obbbbbobbo"];
function pal(hair,hairL,shirt,shirtL,band,pants){return{o:'#3a3f52',h:hair,H:hairL,f:'#f6c9a4',e:'#2b3446',s:band,t:'#e8c46a',T:'#f6dc94',c:shirt,C:shirtL,p:pants,b:'#f4f6fb',i:'#8a94a8'}}
function kid(p,map){var m=map||BODY;return{p:p,st:LEGS.map(function(l){return sprite(m.concat(l),p)}),sit:sprite(m.slice(0,11).concat(SIT),p)}}
var A=kid(pal('#3b2b28','#5b453f','#7a8c3a','#98ab52','#f0c04a','#5a4632')),
    B=kid(pal('#2f2a33','#4a4350','#3f5f8f','#557aaf','#e8a33a','#4a3b30'),STRAW),
    C=kid(pal('#8a5a3b','#a9754f','#c9772e','#e0954a','#f6dc94','#3f5f8f')),
    D=kid(pal('#3b2b28','#5b453f','#e3b23c','#f2cc62','#ffffff','#51627f'));
function stalk(x,y){line(fg,x,y,x-1,y-4,'#c99a3c');line(fg,x,y,x+2,y-4,'#dcae48');fg.fillStyle='#a87a26';fg.fillRect(x-2,y-5,2,2);fg.fillRect(x+2,y-5,2,2)}
function pile(x,y){var c=['#d9822b','#b85c24','#e8b33a','#8f5a2a'];for(var j=0;j<6;j++)for(var i=-(3+j);i<=3+j;i+=2){fg.fillStyle=c[(R()*4)|0];fg.fillRect(x+i,y-5+j,3,2)}}
function draw(img,x,y,dir){var X=Math.round(x-6),Y=Math.round(y-img.height);g.save();g.translate(X+(dir<0?12:0),Y);g.scale(dir<0?-1:1,1);g.drawImage(img,0,0);
g.restore()}
function skater(k,q,t,off){var f=[0,1,0,2][Math.floor(t*7+off)%4];shadow(q.x,q.y,10);draw(k.st[f],q.x,q.y-(f==1?1:0),q.dir);
}
function wheelr(cx,cy,t){for(var a=0;a<6.3;a+=.28)px(cx+Math.cos(a)*4,cy+Math.sin(a)*4,'#2b3446');line(g,cx,cy,cx+Math.cos(t)*3,cy+Math.sin(t)*3,'#8b98ab');px(cx,cy,'#d9452b')}
function sled(q){var x=Math.round(q.x),y=Math.round(q.y),d=q.dir,sp=q.x*.35;shadow(x,y+1,18);
 draw(D.sit,x-d,y-6,d);wheelr(x-7,y-4,sp);wheelr(x+7,y-4,sp);
 line(g,x-7*d,y-4,x-d,y-4,'#d9452b');line(g,x-d,y-4,x-3*d,y-9,'#d9452b');line(g,x-3*d,y-9,x+4*d,y-9,'#d9452b');line(g,x+4*d,y-9,x-d,y-4,'#d9452b');line(g,x+4*d,y-12,x+7*d,y-4,'#d9452b');line(g,x+4*d,y-12,x+6*d,y-13,'#2b3446')}
function puppy(q,t){var x=Math.round(q.x),y=Math.round(q.y),d=q.dir,f=Math.floor(t*9)%2;shadow(x,y,10);
 function r(dx,dy,wd,ht,c){px(d>0?x+dx:x-dx-wd,y+dy,c,wd,ht)}
 r(-6,-7,10,5,'#2b3446');r(-5,-6,8,3,'#d99a55');r(3,-12,5,1,'#2b3446');r(2,-11,7,6,'#2b3446');r(3,-4,5,1,'#2b3446');r(3,-11,5,7,'#e8ad6a');r(8,-8,3,4,'#2b3446');r(8,-7,2,2,'#f6d3a8');r(10,-8,1,1,'#2b3446');r(2,-11,3,6,'#8a5a3b');r(6,-9,1,2,'#2b3446');
 r(-8,-10+f,2,4,'#2b3446');r(f?-5:-6,-2,2,2,'#2b3446');r(f?1:2,-2,2,2,'#2b3446')}
function butterfly(x,y,t,c){var o=Math.abs(Math.sin(t*11))*3|0;px(x,y,'#2b3446',1,3);px(x-1-o,y-1,c,o+1,3);px(x+1,y-1,c,o+1,3)}
function dragonfly(x,y,t){x=Math.round(x);y=Math.round(y);var f=Math.sin(t*25)>0?0:1;px(x-3,y,'#d9622b',6,1);px(x+3,y-1,'#8a3f1c',2,2);px(x-1,y-3+f,'rgba(95,130,160,.85)',2,3-f);px(x-1,y+1,'rgba(95,130,160,.85)',2,3-f)}
function persimmon(x,y){px(x-1,y,'#e8741f',3,3);px(x-2,y+1,'#e8741f',5,1);px(x,y-1,'#5f8a32')}
function cart(q){var x=Math.round(q.x),y=Math.round(q.y),d=q.dir;shadow(x,y+1,20);
 [[-5,-12],[0,-13],[5,-12],[-2,-15],[3,-15]].forEach(function(p){px(x+p[0]-2,y+p[1],'#e8862a',5,4);px(x+p[0],y+p[1]-1,'#5f8a32')});
 px(x-10,y-9,'#2b3446',20,6);px(x-9,y-8,'#b9814f',18,4);px(x-9,y-6,'#8a5a3b',18,1);line(g,x+d*9,y-6,x+d*15,y-9,'#6b4334');
 for(var a=0;a<6.3;a+=.3)px(x+Math.cos(a)*4,y-3+Math.sin(a)*4,'#2b3446');line(g,x,y-3,x+Math.cos(q.x*.3)*3,y-3+Math.sin(q.x*.3)*3,'#8a5a3b')}
function basket(q){var x=Math.round(q.x+q.dir*8),y=Math.round(q.y-6);line(g,x-4,y,x,y-4,'#6b4334');line(g,x,y-4,x+4,y,'#6b4334');persimmon(x-2,y-2);persimmon(x+2,y-2);px(x-5,y,'#2b3446',11,5);px(x-4,y+1,'#b9814f',9,3)}
function snowman(x,y,t){shadow(x,y,24);px(x-3,y-22,'#5b3a28',7,22);px(x-2,y-22,'#8a5a3b',4,22);line(g,x,y-20,x-9,y-28,'#5b3a28');line(g,x+1,y-22,x+9,y-31,'#5b3a28');
 function blob(cx,cy,r,c){for(var j=-r;j<=r;j++){var h=Math.floor(Math.sqrt(r*r-j*j)+.5);px(cx-h,cy+j,c,h*2+1,1)}}
 var L=[[-9,-31,9],[9,-32,9],[0,-40,10]];L.forEach(function(b){blob(x+b[0],y+b[1],b[2]+1,'#8a6a22')});L.forEach(function(b){blob(x+b[0],y+b[1],b[2],'#c9a13a')});
 [[-12,-33],[-5,-44],[4,-43],[11,-34],[-3,-33],[3,-28],[-10,-26]].forEach(function(p){persimmon(x+p[0],y+p[1])})}
function scarecrow(x,y,t){var a=Math.round(Math.sin(t*1.3));shadow(x,y,12);px(x,y-20,'#6b4334',2,20);line(g,x-10,y-15+a,x+11,y-15-a,'#6b4334');
 px(x-5,y-18,'#3f5f8f',12,9);px(x-10,y-17+a,'#3f5f8f',5,4);px(x+7,y-17-a,'#3f5f8f',5,4);px(x-4,y-9,'#e8b33a',10,2);
 px(x-3,y-26,'#f1d9a0',8,8);px(x-1,y-23,'#2b3446');px(x+3,y-23,'#2b3446');px(x,y-20,'#2b3446',3,1);px(x-7,y-27,'#8a5a3b',16,2);px(x-3,y-31,'#a8743c',8,4)}
function build(){
 
 var t=Math.round(TOP/S),b=HH-3,g0=Math.round(HH*.47);seed=23;
 for(var x=0;x<W;x++){var h=Math.round(Math.sin(x*.03+2)*6+Math.sin(x*.09)*2);fg.fillStyle='rgba(206,140,70,.45)';fg.fillRect(x,g0+h-9,1,9);fg.fillStyle='#cf9250';fg.fillRect(x,g0+h-9,1,1)}
 for(var i=0;i<42;i++)stalk(Math.round(R()*W),Math.round(g0+5+R()*(b-g0-5)));
 pile(Math.round(W*.33),Math.round(HH*.56));pile(Math.round(W*.52),Math.round(HH*.6));pile(Math.round(W*.66),Math.round(HH*.8));
}
return { build: build, scene: function (t) {
 var lead=path(t,0,.67,.42),load=path(t-1.0,0,.67,.42),b=path(t,3.2,.57,.34),c=path(t,4.9,.71,.3),dog=path(t-.8,4.9,.72,.3);
 var list=[{y:HH*.6,f:function(){snowman(Math.round(W-24),Math.round(HH*.62),t);scarecrow(Math.round(W*.13),Math.round(HH*.57),t);
    dragonfly(W*.55+Math.sin(t*.8)*30,HH*.4+Math.sin(t*2.3)*5,t);dragonfly(W*.2+Math.cos(t*.6)*18,HH*.46+Math.cos(t*1.9)*4,t+1)}},
  {y:lead.y,f:function(){line(g,lead.x-lead.dir*4,lead.y-7,load.x+load.dir*14,load.y-9,'#6b4334');skater(A,lead,t,0)}},
  {y:load.y,f:function(){cart(load)}},
  {y:b.y,f:function(){skater(B,b,t,1.3);basket(b)}},
  {y:c.y,f:function(){skater(C,c,t,2.6)}},
  {y:dog.y,f:function(){puppy(dog,t)}}];
 list.sort(function(a,b){return a.y-b.y}).forEach(function(o){o.f()});
} };
}
var NAMES = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
var MAKE = { winter: winter, spring: spring, summer: summer, autumn: autumn }, name = '', season = null;
function build(cw, h) {
  H = h; W = Math.round(cw / S); HH = Math.round((H + TOP) / S);
  [cv, trail, frost].forEach(function (c) { c.width = W; c.height = HH; }); cv.style.width = cw + 'px'; cv.style.height = (H + TOP) + 'px';
  if (fg.roundRect) { fg.beginPath(); fg.roundRect(1, Math.round(TOP / S) + 1, W - 2, HH - Math.round(TOP / S) - 2, 14); fg.clip(); } // 둥근 모서리 안에만
  season.build();
}
var last = 0, clock = 2.2, acc = 0, drawn = false;
function draw1(dt) {
  acc += dt; if (acc > .12) { acc = 0; tg.globalCompositeOperation = 'destination-out'; tg.fillStyle = 'rgba(0,0,0,.035)'; tg.fillRect(0, 0, W, HH); tg.globalCompositeOperation = 'source-over'; }
  g.clearRect(0, 0, W, HH); g.drawImage(frost, 0, 0); g.drawImage(trail, 0, 0);
  season.scene(clock);
}
function frame(ms) {
  requestAnimationFrame(frame);
  var ta = document.getElementById('cmp'), c = ta && ta.parentNode;
  if (!c) return;
  if (cv.parentNode !== c) {
    var now = NAMES[new Date().getMonth()];
    if (now !== name) { name = now; season = MAKE[now](); size = ''; }
    c.appendChild(cv); drawn = false;
  }
  c.classList.add('season', name); c.classList.toggle('has', ta.value.trim() !== '');
  c.classList.toggle('attop', window.scrollY < 3); // 맨 위에 있을 때만 날짜 위로 (내려가면 날짜 줄 밑으로 지나가요)
  if (!c.offsetWidth) return;
  var key = c.offsetWidth + 'x' + c.offsetHeight;
  if (key !== size) { size = key; build(c.offsetWidth, c.offsetHeight); drawn = false; }
  if (drawn && (reduce || !seen || document.activeElement === ta || c.classList.contains('has'))) { last = ms; return; }
  if (drawn && ms - last < 32) return; // 초당 30번이면 충분해요 (배터리)
  var dt = drawn ? Math.min(.05, (ms - last) / 1000) : 0; last = ms; clock += dt; draw1(dt); drawn = true;
}
requestAnimationFrame(frame);
})();
