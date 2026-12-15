(function(){
var $=function(s,r){return(r||document).querySelector(s)},$$=function(s,r){return[].slice.call((r||document).querySelectorAll(s))};
var cfg=window.__FICV||{};
// revelar ao rolar
var rv=$$('.rv');if(rv.length){if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});rv.forEach(function(x,i){x.style.transitionDelay=(i%4)*70+'ms';io.observe(x)})}else rv.forEach(function(x){x.classList.add('in')})}
// vídeo de fundo do topo: só carrega com conexão normal e sem "reduzir movimento"
$$('.hv-e').forEach(function(d){var cn=navigator.connection||{};if(cn.saveData||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;var f=document.createElement('iframe'),y=d.dataset.yt;f.src=y?'https://www.youtube-nocookie.com/embed/'+y+'?autoplay=1&mute=1&controls=0&loop=1&playlist='+y+'&playsinline=1&modestbranding=1&rel=0&disablekb=1&iv_load_policy=3':'https://player.vimeo.com/video/'+d.dataset.vm+'?background=1&autoplay=1&muted=1&loop=1';f.allow='autoplay; encrypted-media';f.tabIndex=-1;f.title='';f.setAttribute('aria-hidden','true');d.appendChild(f)});
$$('video.hv').forEach(function(v){var cn=navigator.connection||{};if(cn.saveData||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;v.src=v.dataset.src;v.muted=true;var pl=v.play();if(pl&&pl.catch)pl.catch(function(){})});
// carrossel de cursos: passa sozinho, pausa com mouse/toque e tem setas
$$('[data-cr]').forEach(function(c){var t=$('.cr-t',c),p=$('.cr-p',c),n=$('.cr-n',c),pausa=false,reduz=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function passo(){var k=t.firstElementChild;return k?k.getBoundingClientRect().width+28:300}
function ir(d){var fim=t.scrollLeft+t.clientWidth>=t.scrollWidth-8;if(d>0&&fim)t.scrollTo({left:0});else if(d<0&&t.scrollLeft<8)t.scrollTo({left:t.scrollWidth});else t.scrollBy({left:d*passo()})}
if(p)p.addEventListener('click',function(){ir(-1)});if(n)n.addEventListener('click',function(){ir(1)});
['mouseenter','focusin','touchstart'].forEach(function(e){c.addEventListener(e,function(){pausa=true})});['mouseleave','focusout'].forEach(function(e){c.addEventListener(e,function(){pausa=false})});c.addEventListener('touchend',function(){setTimeout(function(){pausa=false},4000)});
if(!reduz)setInterval(function(){if(!pausa&&!document.hidden)ir(1)},3500)});
// menu do celular
var mb=$('.menu-bt'),gv=$('.gav');
if(mb&&gv)mb.addEventListener('click',function(){var on=gv.classList.toggle('on');mb.setAttribute('aria-expanded',on);mb.textContent=on?'✕':'☰';document.body.classList.toggle('gav-on',on)});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&gv&&gv.classList.contains('on'))mb.click()});
// vídeo leve: o player do YouTube só carrega no clique
$$('.vd button').forEach(function(b){b.addEventListener('click',function(){var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+b.dataset.id+'?autoplay=1&rel=0';f.allow='autoplay; encrypted-media; picture-in-picture';f.allowFullscreen=true;f.title=b.getAttribute('aria-label')||'Vídeo';b.parentNode.replaceChild(f,b)})});
// UTM e origem, guardadas por 30 dias
var UTM={};
try{var q=new URLSearchParams(location.search),ks=['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'];var s=JSON.parse(localStorage.getItem('ficv_utm')||'null');if(!s||Date.now()-s.t>2592e6)s={t:Date.now(),d:{}};var ach=false;ks.forEach(function(k){if(q.get(k)){s.d[k]=q.get(k);ach=true}});if(ach||!localStorage.getItem('ficv_utm')){if(!s.d.ref&&document.referrer)s.d.referrer=document.referrer;localStorage.setItem('ficv_utm',JSON.stringify(s))}UTM=s.d}catch(e){}
// formulários ligados ao Marketing do sistema
$$('form.fm').forEach(function(f){
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var msg=$('.msg',f),btn=$('button[type=submit]',f),vals={};
    $$('[data-f]',f).forEach(function(el){
      if(el.type==='checkbox')vals[el.dataset.f]=el.checked?(el.dataset.v||'Sim'):'';
      else if(el.type==='radio'){if(el.checked)vals[el.dataset.f]=el.value}
      else vals[el.dataset.f]=el.value});
    btn.disabled=true;msg.className='msg';msg.textContent='Enviando…';
    fetch(cfg.api+'/functions/v1/marketing-form-submit',{method:'POST',headers:{'Content-Type':'application/json',apikey:cfg.anon,Authorization:'Bearer '+cfg.anon},body:JSON.stringify({slug:f.dataset.slug,values:vals,utm:UTM,honeypot:f.hp.value,referrer_hint:location.href})})
    .then(function(r){return r.json().then(function(j){return[r.ok,j]})})
    .then(function(a){
      if(a[0]&&a[1].ok){
        if(window.dataLayer)window.dataLayer.push({event:'lead',form:f.dataset.slug});
        if(window.fbq)try{fbq('track','Lead')}catch(x){}
        if(a[1].redirect_url){msg.className='msg ok';msg.textContent='Recebemos seus dados! Abrindo o atendimento…';location.href=a[1].redirect_url;return}
        msg.className='msg ok';msg.textContent=a[1].message||'Recebemos seus dados! Em breve entraremos em contato.';f.reset()
      }else{msg.className='msg er';msg.textContent=(a[1]&&a[1].error)||'Não foi possível enviar. Tente de novo.';btn.disabled=false}})
    .catch(function(){msg.className='msg er';msg.textContent='Sem conexão. Tente de novo.';btn.disabled=false})
  });
  $$('input[type=tel]',f).forEach(function(i){i.addEventListener('input',function(){var d=i.value.replace(/\D/g,'').slice(0,11);i.value=d.length>10?'('+d.slice(0,2)+') '+d.slice(2,7)+'-'+d.slice(7):d.length>6?'('+d.slice(0,2)+') '+d.slice(2,6)+'-'+d.slice(6):d.length>2?'('+d.slice(0,2)+') '+d.slice(2):d})})
});
// popups gerenciados pelo painel
var P=cfg.popups||[];
function visto(id){try{var t=+localStorage.getItem('ficv_pp_'+id);return t&&Date.now()<t}catch(e){return false}}
function fechou(p){try{localStorage.setItem('ficv_pp_'+p.id,Date.now()+(p.freq||3)*864e5)}catch(e){}}
function mostrar(p){
  if(visto(p.id)||$('[data-pp="'+p.id+'"]'))return;
  var el=document.createElement('div');el.dataset.pp=p.id;
  var btn=p.bt&&p.bu?'<a class="bt p" href="'+p.bu+'">'+p.bt+'</a>':'';
  var img=p.im?'<img src="'+p.im+'" alt="" loading="lazy">':'';
  if(p.t==='barra'){el.className='pb';el.setAttribute('role','region');el.innerHTML='<span>'+(p.ti?'<b>'+p.ti+'</b> ':'')+(p.tx||'')+'</span>'+(p.bt&&p.bu?'<a href="'+p.bu+'"><u>'+p.bt+'</u></a>':'')+'<button class="x" aria-label="Fechar">×</button>'}
  else if(p.t==='canto'){el.className='pc';el.setAttribute('role','region');el.innerHTML='<button class="x" aria-label="Fechar">×</button>'+(p.ti?'<h3>'+p.ti+'</h3>':'')+(p.tx?'<p>'+p.tx+'</p>':'')+btn}
  else{el.className='pp';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.innerHTML='<div class="bx"><button class="x" aria-label="Fechar">×</button>'+img+'<div class="tx">'+(p.ti?'<h2>'+p.ti+'</h2>':'')+(p.tx?'<p>'+p.tx+'</p>':'')+btn+'</div></div>'}
  document.body.appendChild(el);
  function fechar(){fechou(p);el.remove();document.removeEventListener('keydown',esc)}
  function esc(e){if(e.key==='Escape')fechar()}
  document.addEventListener('keydown',esc);
  $('.x',el).addEventListener('click',fechar);
  if(p.t==='modal')el.addEventListener('click',function(e){if(e.target===el)fechar()});
  var x=$('.x',el);if(p.t==='modal')x.focus()
}
var path=location.pathname,agora=Date.now();
P.forEach(function(p){
  if(p.i&&agora<p.i||p.f&&agora>p.f)return;
  if(p.p&&p.p.length&&!p.p.some(function(x){return path.indexOf(x)===0}))return;
  if(p.g==='saida'){if(matchMedia('(hover:hover)').matches)document.addEventListener('mouseout',function h(e){if(e.clientY<=0&&!e.relatedTarget){document.removeEventListener('mouseout',h);mostrar(p)}})}
  else if(p.g==='rolagem'){addEventListener('scroll',function h(){if(scrollY>innerHeight*.6){removeEventListener('scroll',h);mostrar(p)}},{passive:true})}
  else setTimeout(function(){mostrar(p)},(p.a||8)*1000)
});
// medição (GTM / GA4 / Meta) só depois de a página estar pronta e a pessoa interagir ou o navegador ficar ocioso
var M=cfg.m||{};
function medir(){
  if(medir.ok)return;medir.ok=1;window.dataLayer=window.dataLayer||[];
  if(M.gtm){dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});var s=document.createElement('script');s.async=1;s.src='https://www.googletagmanager.com/gtm.js?id='+M.gtm;document.head.appendChild(s)}
  else if(M.ga4){var g=document.createElement('script');g.async=1;g.src='https://www.googletagmanager.com/gtag/js?id='+M.ga4;document.head.appendChild(g);window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config',M.ga4)}
  if(M.pixel){!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',M.pixel);fbq('track','PageView')}
}
if(M.gtm||M.ga4||M.pixel){['pointerdown','scroll','keydown'].forEach(function(ev){addEventListener(ev,medir,{once:true,passive:true})});addEventListener('load',function(){(window.requestIdleCallback||setTimeout)(medir,4000)})}
})();
// polo de origem: guarda o código do link (?polo=) por 30 dias e repassa aos links de matrícula
(function(){
var k='ficv_polo',polo='';
try{
var m=(location.search.match(/[?&]polo=([a-z0-9-]+)/i)||[])[1];
if(m){polo=m.toLowerCase();localStorage.setItem(k,JSON.stringify({c:polo,t:Date.now()}))}
else{var v=JSON.parse(localStorage.getItem(k)||'null');if(v&&v.c&&Date.now()-v.t<2592000000)polo=v.c}
}catch(e){}
if(!polo)return;
[].slice.call(document.querySelectorAll('a[href*="/matricula/"]')).forEach(function(a){
var h=a.getAttribute('href');if(/[?&]polo=/.test(h))return;
a.setAttribute('href',h+(h.indexOf('?')<0?'?':'&')+'polo='+encodeURIComponent(polo))})
})();
