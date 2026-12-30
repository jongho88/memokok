// 겨울 입력창 (12·1·2월): 비어 있고 쓰지 않을 때는 입력창이 얼음 연못이 되고, 누르면 보통 입력창으로 돌아와요.
(function () {
'use strict';
if (![11, 0, 1].includes(new Date().getMonth())) return;
var S = 1.5, TOP = 36, W = 0, HH = 0, size = '', box = null, seen = true;
var cv = document.createElement('canvas'), g = cv.getContext('2d'), trail = document.createElement('canvas'), tg = trail.getContext('2d'), frost = document.createElement('canvas'), fg = frost.getContext('2d');
cv.className = 'icecv'; cv.setAttribute('aria-hidden', 'true');
var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
var io = window.IntersectionObserver ? new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; }) : null;
if (io) io.observe(cv);
var seed=7;function R(){seed=(seed*16807)%2147483647;return seed/2147483647}
/* sprites: o outline, h hat, H hat light, f face, e eye, c coat, C coat light, s scarf, p pants, b boot, i blade, w white */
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
function sprite(map,pal){var c=document.createElement('canvas');c.width=12;c.height=map.length;var x=c.getContext('2d');
 map.forEach(function(r,j){for(var i=0;i<r.length;i++){var k=pal[r[i]];if(k){x.fillStyle=k;x.fillRect(i,j,1,1)}}});return c}
function pal(hat,hatL,coat,coatL,scarf){return{o:'#2b3446',h:hat,H:hatL,w:'#fdfdff',f:'#f6c9a4',e:'#2b3446',s:scarf,c:coat,C:coatL,p:'#3d4a66',b:'#6b4334',i:'#8fa3b8'}}
function kid(p){return{p:p,st:LEGS.map(function(l){return sprite(BODY.concat(l),p)}),sit:sprite(BODY.slice(0,11).concat(SIT),p)}}
var A=kid(pal('#d9452b','#f0765a','#d9452b','#ee6b4e','#ffd166')),
    B=kid(pal('#2f6fb0','#5c9bd6','#2f6fb0','#4d8cca','#e85d75')),
    C=kid(pal('#3f8f63','#66b586','#e8a33a','#f7c35f','#3f8f63')),
    D=kid(pal('#7a57b5','#a283d8','#7a57b5','#977ace','#ffffff'));
function px(x,y,c,wd,ht){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),wd||1,ht||1)}
function line(ctx,x0,y0,x1,y1,c){x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);ctx.fillStyle=c;
 var dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1,e=dx+dy,n=0;
 while(n++<900){ctx.fillRect(x0,y0,1,1);if(x0==x1&&y0==y1)break;var e2=2*e;if(e2>=dy){e+=dy;x0+=sx}if(e2<=dx){e+=dx;y0+=sy}}}
function fern(x,y,a,len,d){var x2=x+Math.cos(a)*len,y2=y+Math.sin(a)*len;line(fg,x,y,x2,y2,d>1?'rgba(255,255,255,.95)':'rgba(255,255,255,.7)');
 line(fg,x+1,y+1,x2+1,y2+1,'rgba(110,170,215,.28)');if(d<=0)return;
 for(var i=1;i<=3;i++){var t=i/4,bx=x+(x2-x)*t,by=y+(y2-y)*t;fern(bx,by,a-.85,len*.34*(1.2-t),d-1);fern(bx,by,a+.85,len*.34*(1.2-t),d-1)}}
function build(cw, H){
 W=Math.round(cw/S);HH=Math.round((H+TOP)/S);
 [cv,trail,frost].forEach(function(c){c.width=W;c.height=HH});cv.style.width=cw+'px';cv.style.height=(H+TOP)+'px';
 var t=Math.round(TOP/S),b=HH-2;seed=7;
 [[0,t+2,.62,34],[3,t,.16,24],[0,t+14,1.15,20],[W,t+2,2.45,40],[W-3,t,2.95,26],[W,t+18,2.0,24],[W,b,-2.6,26],[0,b,-.6,22]].forEach(function(f){fern(f[0],f[1],f[2],f[3],2)});
 [[.3,.95,-1.9],[.7,.3,.9],[.12,.55,.1]].forEach(function(s){var x=W*s[0],y=t+(HH-t)*s[1],a=s[2];
  for(var i=0;i<7;i++){a+=(R()-.5)*1.1;var nx=x+Math.cos(a)*(6+R()*9),ny=Math.max(t+4,Math.min(b,y+Math.sin(a)*(6+R()*9)));
   line(fg,x,y,nx,ny,'rgba(255,255,255,.9)');line(fg,x,y+1,nx,ny+1,'rgba(90,150,200,.3)');x=nx;y=ny}});
 for(var i=0;i<260;i++){var side=R()<.5,x=side?R()*W:(R()<.5?R()*9:W-R()*9),y=side?(R()<.5?t+R()*7:b-R()*7):t+R()*(b-t);fg.fillStyle='rgba(255,255,255,'+(.35+R()*.6)+')';fg.fillRect(x|0,y|0,1,1)}
}
var flakes=[];for(var i=0;i<34;i++)flakes.push({x:R(),y:R(),v:.04+R()*.08,p:R()*6,z:R()<.22?2:1});
/* skating paths: smooth loops across the pond */
function path(t,ph,ry,sp){var u=t*sp+ph;return{x:W*.5+Math.sin(u)*W*.39+Math.sin(u*2.3)*W*.04,y:HH*ry+Math.sin(u*2)*9+Math.cos(u*.7)*4,dir:Math.cos(u)>=0?1:-1}}
function shadow(x,y,wd){g.fillStyle='rgba(50,100,150,.2)';g.fillRect(Math.round(x-wd/2),Math.round(y),wd,1);g.fillRect(Math.round(x-wd/2+2),Math.round(y+1),wd,1)}
function draw(img,x,y,dir){var X=Math.round(x-6),Y=Math.round(y-img.height);g.save();g.translate(X+(dir<0?12:0),Y);g.scale(dir<0?-1:1,1);g.drawImage(img,0,0);
 g.globalAlpha=.16;g.translate(0,img.height*2+1);g.scale(1,-.8);g.drawImage(img,0,img.height*.25);g.restore()}
function scarf(x,y,dir,c,t){for(var i=0;i<6;i++)px(x-dir*(4+i),y-11+Math.round(Math.sin(t*9-i*.9)*(i>1?1:0)),c,1,i<4?2:1)}
function skater(k,q,t,off){var f=[0,1,0,2][Math.floor(t*5+off)%4];shadow(q.x,q.y,10);scarf(q.x,q.y,q.dir,k.p.s,t+off);draw(k.st[f],q.x,q.y-(f==1?1:0),q.dir);
 var fade='rgba(255,255,255,.95)';tg.fillStyle=fade;tg.fillRect(Math.round(q.x-3),Math.round(q.y),1,1);tg.fillRect(Math.round(q.x+2),Math.round(q.y+(f==1?1:0)),1,1)}
function sled(q){var x=Math.round(q.x),y=Math.round(q.y);shadow(x,y+1,14);px(x-8,y-3,'#8a5a3b',16,2);px(x-8,y-3,'#c08a5e',16,1);px(x-6,y-1,'#5b3a28',1,1);px(x+5,y-1,'#5b3a28',1,1);
 px(x-9,y,'#2b3446',17,1);px(x+(q.dir>0?8:-10),y-2,'#2b3446',2,2);draw(D.sit,x,y-3,q.dir);
 tg.fillStyle='rgba(255,255,255,.7)';tg.fillRect(x-7,y,1,1);tg.fillRect(x+6,y,1,1)}
function kite(t,hx,hy){var x=Math.round(Math.max(14,Math.min(W-14,hx-38+Math.sin(t*.9)*10))),y=Math.round(27+Math.sin(t*1.7)*3);
 var mx=(hx+x)/2,my=(hy+y)/2+9;line(g,hx,hy,mx,my,'#6a7f99');line(g,mx,my,x,y+8,'#6a7f99');
 for(var j=-8;j<=8;j++){var half=j<0?Math.round((8+j)*.8):Math.round((8-j)*.8);px(x-half-1,y+j,'#2b3446',half*2+3,1);
  if(half>0){px(x-half,y+j,j<0?'#f4683f':'#ffd166',half,1);px(x,y+j,j<0?'#ffd166':'#f4683f',half+1,1)}}
 px(x,y-8,'#2b3446',1,17);for(var i=1;i<16;i++){var tx=x+Math.round(Math.sin(t*6-i*.6)*2)+Math.round(i*.5),ty=y+8+i;px(tx,ty,'#d9452b');if(i%5==0)px(tx-1,ty,'#2f6fb0',3,2)}}
function snowman(x,y,t){function ball(cx,cy,r){for(var j=-r;j<=r;j++){var h=Math.floor(Math.sqrt(r*r-j*j)+.5);px(cx-h-1,cy+j,'#6f93b8',h*2+3,1);px(cx-h,cy+j,'#fff',h*2+1,1);if(j>0)px(cx+Math.max(0,h-3),cy+j,'#d6e9f8',Math.min(h,3)+1,1)}}
 shadow(x,y,18);ball(x,y-7,7);ball(x,y-17,5);px(x-4,y-22,'#2b3446',9,1);px(x-3,y-27,'#2b3446',7,5);px(x-3,y-24,'#d9452b',7,1);
 px(x-2,y-19,'#2b3446');px(x+2,y-19,'#2b3446');px(x,y-17,'#f08a2e',4,1);px(x-5,y-13,'#3f8f63',11,2);px(x+3,y-11,'#3f8f63',2,3);
 var a=Math.sin(t*2)>.6?-2:0;line(g,x-7,y-9,x-12,y-13,'#6b4334');line(g,x+7,y-9,x+12,y-13+a,'#6b4334')}
var last = 0, clock = 2.2, acc = 0;
function draw1(dt){
 var t = clock;
 acc+=dt;if(acc>.12){acc=0;tg.globalCompositeOperation='destination-out';tg.fillStyle='rgba(0,0,0,.035)';tg.fillRect(0,0,W,HH);tg.globalCompositeOperation='source-over'}
 g.clearRect(0,0,W,HH);g.drawImage(frost,0,0);g.drawImage(trail,0,0);
 var lead=path(t,0,.64,.55),rider=path(t-1.15,0,.64,.55),b=path(t,3.5,.55,.47),c=path(t,2.1,.71,.38);
 var list=[{y:HH*.5,f:function(){snowman(Math.round(W-20),Math.round(HH*.55),t)}},
  {y:lead.y,f:function(){line(g,lead.x-lead.dir*4,lead.y-6,rider.x+rider.dir*7,rider.y-5,'#5d7894');skater(A,lead,t,0)}},
  {y:rider.y,f:function(){sled(rider)}},
  {y:b.y,f:function(){skater(B,b,t,1.3);kite(t,b.x+b.dir*4,b.y-6)}},
  {y:c.y,f:function(){skater(C,c,t,2.6)}}];
 list.sort(function(a,b){return a.y-b.y}).forEach(function(o){o.f()});
 flakes.forEach(function(f){var y=((f.y+t*f.v)%1)*HH,x=(f.x*W+Math.sin(t*.8+f.p)*6+W)%W;px(x+1,y+1,'rgba(80,140,195,.25)',f.z,f.z);px(x,y,'#fff',f.z,f.z)});
}
var drawn = false;
function frame(ms){
  requestAnimationFrame(frame);
  var ta = document.getElementById('cmp'), c = ta && ta.parentNode;
  if (!c) { box = null; return; }
  if (cv.parentNode !== c) { c.appendChild(cv); box = c; drawn = false; }
  c.classList.add('winter'); c.classList.toggle('has', ta.value.trim() !== '');
  var key = c.offsetWidth + 'x' + c.offsetHeight;
  if (!c.offsetWidth) return;
  if (key !== size) { size = key; build(c.offsetWidth, c.offsetHeight); drawn = false; }
  if (drawn && (reduce || !seen || document.activeElement === ta || c.classList.contains('has'))) { last = ms; return; }
  if (drawn && ms - last < 32) return; // 초당 30번이면 충분해요 (배터리)
  var dt = drawn ? Math.min(.05, (ms - last) / 1000) : 0; last = ms; clock += dt; draw1(dt); drawn = true;
}
requestAnimationFrame(frame);
})();
