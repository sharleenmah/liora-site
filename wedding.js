(function(){
/* Parts of a wedding day, with rough hours for the "day ribbon" (24h clock). */
var PARTS=[
 {k:"prep",name:"Getting ready",title:"Getting ready",from:9,to:12,text:"Hair, make-up, buttonholes and the quiet nerves before everything begins."},
 {k:"details",nr:1,name:"Details",title:"The details",from:12,to:12.6,text:"The small touches that made the day theirs."},
 {k:"ceremony",name:"Ceremony",title:"The ceremony",from:12.8,to:14,text:"The walk down the aisle, the vows and the first moments as a married couple."},
 {k:"couple",name:"Couple portraits",short:"Couple",title:"Couple portraits",from:14.2,to:15.2,text:"Time set aside for the two of them, away from the crowd."},
 {k:"group",name:"Group portraits",short:"Group",title:"Group portraits",from:15.5,to:16.5,text:"The wedding party, family and friends together."},
 {k:"reception",name:"Reception",title:"The reception",from:16.8,to:23.5,text:"The celebration itself, from the speeches to the dance floor."}
];
/* Layout pattern for photos (cycles), and placeholder labels when no photos are uploaded yet. */
var ROWS=[["w6"],["w2","w2","w2"],["w4","w2"],["w3","w3"]],FILL={1:["w6"],2:["w3","w3"],3:["w2","w2","w2"]};
/* Give every photo a size so each row of the grid is completely filled. */
function sizes(n){var out=[],r=0;while(out.length<n){var row=ROWS[r++%ROWS.length],left=n-out.length;out=out.concat(left>=row.length?row:(FILL[left]||row.slice(0,left)))}return out.slice(0,n)}
var AR={w6:16/9,w4:4/3,w3:4/5,w2:3/4};
var PLACE={details:["Details","Details","Details"],prep:["Details","Getting ready","Moments"],ceremony:["Ceremony","Moments","Guests"],couple:["Couple","Couple","Couple"],group:["Family","Friends","Wedding party"],reception:["Guests","Candid","Celebration","Moments"]};
var CAM='<svg viewBox="0 0 48 48"><path d="M6 15h8l3-5h14l3 5h8v22H6z"/><circle cx="24" cy="25" r="7"/></svg>';
var $=function(id){return document.getElementById(id)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
var byK=function(k){return PARTS.filter(function(p){return p.k==k})[0]};
var W=[],lbList=[],lbI=0,io,RATIO={};

function tone(i){var a=["#5b4a2a","#6a5a48","#4d3b33","#3e4048"][i%4];return"linear-gradient(140deg,"+a+" 10%,#1f1e22 75%)"}
function ph(src,i,label,alt,pos){
 if(src)return'<span class="ph" style="--g:#1f1e22"><img src="'+esc(src)+'" alt="'+esc(alt||label||"")+'" loading="lazy" decoding="async"'+(pos?' style="object-position:'+esc(pos)+'"':"")+'></span>';
 return'<span class="ph empty" style="--g:'+tone(i)+'" data-l="'+esc(label||"")+'">'+CAM+'</span>';
}
function dl(w){return((w.date||"")+(w.location?" · "+w.location:"")).toUpperCase()}
function parts(w){return PARTS.filter(function(p){return w[p.k]})}
function chips(w){var all=PARTS.filter(function(p){return!p.nr}),p=parts(w).filter(function(x){return!x.nr});return'<div class="chips">'+(p.length==all.length?'<span class="chip">Full day</span>':p.map(function(x){return'<span class="chip">'+x.name+'</span>'}).join(""))+'</div>'}
function photosOf(w,k){return(w[k+"_photos"]||[]).filter(function(p){return p&&p.img})}

function ribbon(w){
 var S=9,E=24,pct=function(h){return(h-S)/(E-S)*100},tm=function(p){return(w.times&&w.times[p.k])||[p.from,p.to]};
 return'<div class="rib"><div class="base"></div>'+PARTS.filter(function(p){return!p.nr&&w[p.k]}).map(function(p,i){var on=w[p.k];
  return'<a class="seg'+(on?" lit":"")+'" '+(on?'href="#'+w.id+'" data-go="'+p.k+'"':'aria-hidden="true"')+' style="left:'+pct(tm(p)[0]).toFixed(2)+'%;width:'+(pct(tm(p)[1])-pct(tm(p)[0])).toFixed(2)+'%;animation-delay:'+(.2+i*.15)+'s" title="'+p.name+'"><span>'+(p.short||p.name)+'</span></a>'}).join("")+'</div>'+
 '<div class="hrs"><span>Morning</span><span>Afternoon</span><span>Evening</span><span>Midnight</span></div>'+
 '<div class="key">'+PARTS.filter(function(p){return!p.nr}).map(function(p){return'<span class="'+(w[p.k]?"":"off")+'"><i></i><b>'+p.name+'</b></span>'}).join("")+'</div>';
}

function drawIndex(){
 $("idx").innerHTML=W.map(function(w,i){return'<li class="wr" tabindex="0" role="link" data-i="'+i+'"><h2>'+esc(w.name1)+' <em>&amp;</em> '+esc(w.name2)+'</h2>'+chips(w)+'<span class="when sm">'+esc(dl(w))+' <span class="arr">&#8594;</span></span><span class="mp">'+ph(w.mobile||w.cover,i,"")+'</span></li>'}).join("");
 var mid=new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle("act",e.isIntersecting)})},{rootMargin:"-49% 0px -49% 0px"});
 var pv=$("pv");
 document.querySelectorAll(".wr").forEach(function(r){
  var w=W[r.dataset.i];mid.observe(r);
  r.addEventListener("mouseenter",function(){pv.innerHTML=ph(w.hover||w.cover,+r.dataset.i,w.name1+" & "+w.name2);pv.classList.add("on")});
  r.addEventListener("mouseleave",function(){pv.classList.remove("on")});
  r.addEventListener("mousemove",function(e){pv.style.left=e.clientX+"px";pv.style.top=e.clientY+"px"});
  r.addEventListener("click",function(){pv.classList.remove("on");location.hash=w.id});
  r.addEventListener("keydown",function(e){if(e.key=="Enter")location.hash=w.id});
 });
}

function probe(w,cb){
 var srcs=[];PARTS.forEach(function(p){photosOf(w,p.k).forEach(function(x){if(x.ar&&!RATIO[x.img])RATIO[x.img]=+x.ar;if(!RATIO[x.img])srcs.push(x.img)})});
 if(!srcs.length)return cb();
 var left=srcs.length,done=false,fin=function(){if(!done){done=true;cb()}};
 setTimeout(fin,4000);
 srcs.forEach(function(u){var im=new Image();im.onload=function(){RATIO[u]=im.naturalWidth/im.naturalHeight;if(--left==0)fin()};im.onerror=function(){if(--left==0)fin()};im.src=u});
}
function fixRib(){
 document.querySelectorAll(".rib").forEach(function(r){
  var sp=[].slice.call(r.querySelectorAll(".seg span")),G=14,W=r.clientWidth,two=false;
  sp.sort(function(a,b){return a.parentNode.offsetLeft-b.parentNode.offsetLeft});
  sp.forEach(function(x){x.style.left="";x.parentNode.classList.remove("lo")});
  r.classList.remove("two");
  if(!sp.length||getComputedStyle(sp[0]).display=="none")return;
  var L=sp.map(function(x){return x.parentNode.offsetLeft}),w=sp.map(function(x){return x.offsetWidth}),i;
  for(i=1;i<sp.length;i++)if(L[i]<L[i-1]+w[i-1]+G)L[i]=L[i-1]+w[i-1]+G;
  if(sp.length&&L[sp.length-1]+w[sp.length-1]>W){L[sp.length-1]=W-w[sp.length-1];for(i=sp.length-2;i>=0;i--)if(L[i]+w[i]+G>L[i+1])L[i]=L[i+1]-w[i]-G}
  if(L[0]<0){two=true}
  if(!two){sp.forEach(function(x,j){x.style.left=(L[j]-x.parentNode.offsetLeft)+"px"})}
  else{var rows=[-1e9,-1e9];sp.forEach(function(x){var l=x.parentNode.offsetLeft,rt=l+x.offsetWidth,row=0;
   if(l<rows[0]+12){row=1;if(l<rows[1]+12)row=0}
   if(row==1)x.parentNode.classList.add("lo");
   rows[row]=rt});r.classList.add("two")}})}
window.addEventListener("resize",fixRib);
function story(id){
 var i=0;W.forEach(function(w,j){if(w.id==id)i=j});
 var w=W[i],nx=W[(i+1)%W.length],n=0;lbList=[];
 var chs=parts(w).map(function(p,pi){
  var real=photosOf(w,p.k),items=real.length?real.map(function(x){return{src:x.img,hd:x.hd||x.img,l:x.caption||p.name}}):PLACE[p.k].map(function(l){return{src:"",hd:"",l:l}});var sz=sizes(items.length);items.forEach(function(it,j){it.sz=sz[j]});
  var body;
  if(real.length){body='<div class="ph-grid just">'+items.map(function(s){n++;lbList.push({w:w,src:s.hd,i:n,l:s.l,ar:.8});var r=RATIO[s.src]||1.5;return'<button class="fr" style="--r:'+r.toFixed(3)+'" data-n="'+(lbList.length-1)+'" aria-label="Enlarge '+esc(s.l)+' photo">'+ph(s.src,n,s.l)+'</button>'}).join("")+'</div>'}
  else{body='<div class="ph-grid">'+items.map(function(s){n++;lbList.push({w:w,src:s.hd,i:n,l:s.l,ar:AR[s.sz]});return'<button class="fr '+s.sz+'" data-n="'+(lbList.length-1)+'" aria-label="Enlarge '+esc(s.l)+' photo">'+ph(s.src,n,s.l)+'</button>'}).join("")+'</div>'}
  return'<section class="ch" id="'+w.id+"-"+p.k+'"><div class="chs"><span class="sm">'+p.name.toUpperCase()+'</span><h2>'+p.title+'</h2><p>'+esc(w[p.k+"_note"]||p.text)+'</p></div>'+body+'</section>'}).join("");
 $("story").innerHTML='<button class="back sm" id="bk">&#8592; ALL WEDDINGS</button>'+
 '<div class="cover" style="--cr:'+(+w.cover_ar||1.5)+'">'+ph(w.cover,i,"","",w.cover_pos)+'<div class="ct"><p class="sm">'+esc(dl(w))+'</p><h1>'+esc(w.name1)+' <em>&amp;</em> '+esc(w.name2)+'</h1></div></div>'+
 '<div class="intro"><p>'+esc(w.story)+'</p><div class="covered"><h3>WHAT I COVERED</h3>'+ribbon(w)+'</div></div>'+chs+
 '<div class="nx"><button class="btn sm" id="bk2">&#8592; ALL WEDDINGS</button><button class="nxw" data-id="'+esc(nx.id)+'"><span class="sm" style="color:var(--yel)">NEXT WEDDING</span><h3>'+esc(nx.name1)+' &amp; '+esc(nx.name2)+' &#8594;</h3></button></div>';
 $("bk").onclick=$("bk2").onclick=function(){location.hash="all"};
 document.querySelector(".nxw").onclick=function(e){location.hash=e.currentTarget.dataset.id};
 fixRib();
 var cv=document.querySelector(".cover img");if(cv){var sc=function(){if(cv.naturalWidth)cv.parentNode.parentNode.style.setProperty("--cr",(cv.naturalWidth/cv.naturalHeight).toFixed(3))};cv.complete?sc():cv.addEventListener("load",sc)}
 document.querySelectorAll(".fr").forEach(function(f){var im=f.querySelector("img");if(!im)return;var sr=function(){if(im.naturalWidth)f.style.setProperty("--r",(im.naturalWidth/im.naturalHeight).toFixed(3))};im.complete?sr():im.addEventListener("load",sr)});
 document.querySelectorAll(".seg.lit").forEach(function(s){s.onclick=function(e){e.preventDefault();$(w.id+"-"+s.dataset.go).scrollIntoView()}});
 document.querySelectorAll(".fr").forEach(function(f){f.onclick=function(){openLb(+f.dataset.n)};io.observe(f)});
}

function openLb(n){lbI=n;drawLb();$("lb").classList.add("on");$("lbx").focus()}
function drawLb(){var x=lbList[lbI],b=$("lbph");
 if(x.src){b.className="lbph real";b.style.removeProperty("--ar");b.innerHTML='<img src="'+esc(x.src)+'" alt="'+esc(x.l)+'">';var li=b.querySelector("img"),pt=function(){b.classList.toggle("pt",li.naturalHeight>li.naturalWidth*1.1)};li.complete?pt():li.addEventListener("load",pt)}
 else{b.className="lbph";b.style.setProperty("--ar",x.ar);b.innerHTML=ph("",x.i,x.l)}
 $("lbc").textContent=x.w.year||""}
function step(d){lbI=(lbI+d+lbList.length)%lbList.length;drawLb()}
function route(){
 var h=location.hash.slice(1),hit=W.some(function(w){return w.id==h});
 $("all").classList.toggle("on",!hit);$("story").classList.toggle("on",hit);
 if(hit){var w=W.filter(function(x){return x.id==h})[0];probe(w,function(){if(location.hash.slice(1)==h){story(h);scrollTo(0,0)}})}else scrollTo(0,0);
}

io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}})},{threshold:.15});
$("lbx").onclick=function(){$("lb").classList.remove("on")};
$("lbp").onclick=function(){step(-1)};$("lbn").onclick=function(){step(1)};
addEventListener("keydown",function(e){if(!$("lb").classList.contains("on"))return;if(e.key=="Escape")$("lb").classList.remove("on");if(e.key=="ArrowLeft")step(-1);if(e.key=="ArrowRight")step(1)});
document.querySelector(".mb").onclick=function(){var h=$("hd"),o=h.classList.toggle("open");this.setAttribute("aria-expanded",o)};
addEventListener("hashchange",route);

fetch("/content/weddings.json",{cache:"no-cache"}).then(function(r){return r.json()}).then(function(d){
 W=(d.weddings||[]).filter(function(w){return w&&w.id});
 $("i1").textContent=d.intro||"";$("i2").textContent=d.intro2||"";$("tg").textContent=d.tagline||"";
 drawIndex();route();
}).catch(function(){$("idx").innerHTML='<li style="padding:2rem 0">Couldn’t load the weddings just now. Please refresh.</li>'});
})();
