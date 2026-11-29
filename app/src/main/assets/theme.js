(function(){
  'use strict';
  if(document.getElementById('sicorp-theme-style'))return;
  const style=document.createElement('style');
  style.id='sicorp-theme-style';
  style.textContent=`
html[data-sicorp-theme="light"]{
  color-scheme:light;
  --canvas:#f5f6f8;--surface:#ffffff;--soft:#edf0f3;
  --text:#202936;--navy:#24374e;--blue:#345d8a;
  --muted:#616e7d;--line:#e1e5ea;--selected:#e8eef5;
  --on-primary:#ffffff;--danger-bg:#fbefef;--danger-text:#9e353a;
  --success-bg:#e8f1eb;--success-text:#285b42;--focus:#527da8;
}
html[data-sicorp-theme="dark"]{
  color-scheme:dark;
  --canvas:#101418;--surface:#191f26;--soft:#242c35;
  --text:#e2e7ed;--navy:#a9c2df;--blue:#adc8e6;
  --muted:#a5b0bf;--line:#36414d;--selected:#2b3c50;
  --on-primary:#18283b;--danger-bg:#40272c;--danger-text:#ffc4c4;
  --success-bg:#253f35;--success-text:#b7e4c9;--focus:#89a9cc;
}
html[data-sicorp-theme]{background:var(--canvas);color:var(--text)}
html[data-sicorp-theme] body{background:var(--canvas);color:var(--text)}
html[data-sicorp-theme] header{background:var(--surface);color:var(--text)}
html[data-sicorp-theme] .card,html[data-sicorp-theme] dialog,html[data-sicorp-theme] .product,html[data-sicorp-theme] .nav{background:var(--surface);color:var(--text);border-color:var(--line)}
html[data-sicorp-theme] input,html[data-sicorp-theme] select,html[data-sicorp-theme] textarea{background:var(--surface);color:var(--text);border-color:var(--line)}
html[data-sicorp-theme] .report{background:var(--canvas);border-color:var(--line);color:var(--text)}
html[data-sicorp-theme] .product img,html[data-sicorp-theme] #mainphoto,html[data-sicorp-theme] .photo-strip img{background:#fff}
html[data-sicorp-theme="dark"] .product img,html[data-sicorp-theme="dark"] #mainphoto,html[data-sicorp-theme="dark"] .photo-strip img{filter:brightness(.86)}
#sicorpThemeToggle{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:8px 10px;margin:5px 0 0;font-size:12px;line-height:1.2;background:var(--soft);color:var(--text);border:1px solid var(--line);border-radius:10px}
html[data-sicorp-theme="dark"] dialog::backdrop{background:#000a}
`;
  document.head.appendChild(style);
  const button=document.createElement('button');
  button.id='sicorpThemeToggle';button.type='button';
  const parent=document.querySelector('header .headcount')||document.querySelector('header')||document.body;
  parent.appendChild(button);
  const nativeTheme=!!(window.Native&&typeof Native.getAppearance==='function');
  let current='dark';
  try{const saved=nativeTheme?Native.getAppearance():localStorage.getItem('sicorp.theme');current=saved==='light'||saved==='dark'?saved:(!nativeTheme&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');}catch(e){}
  function apply(mode,save){
    current=mode;
    document.documentElement.dataset.sicorpTheme=mode;
    button.textContent=mode==='dark'?'☀ Claro':'☾ Oscuro';
    button.setAttribute('aria-label',mode==='dark'?'Activar modo claro':'Activar modo oscuro');
    if(save){try{if(nativeTheme)Native.setAppearance(mode);else localStorage.setItem('sicorp.theme',mode);}catch(e){}}
  }
  button.addEventListener('click',()=>apply(current==='dark'?'light':'dark',true));
  apply(current,false);
})();

/* SICORP Motion: presentation only, shared by Android and Web. */
(function(){
 'use strict';
 if(document.getElementById('sicorp-motion-style'))return;
 const style=document.createElement('style');style.id='sicorp-motion-style';
 style.textContent=`
 @media (prefers-reduced-motion: no-preference){
  html[data-sicorp-theme]{--motion-fast:150ms;--motion-standard:240ms;--motion-enter:320ms;--motion-ease:cubic-bezier(.2,.8,.2,1)}
  @keyframes sicorp-rise{from{opacity:.65;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
  @keyframes sicorp-dialog-in{from{opacity:.7;scale:.985;translate:0 8px}to{opacity:1;scale:1;translate:0 0}}
  @keyframes sicorp-fade{from{opacity:.55}to{opacity:1}}
  @keyframes sicorp-grow{from{transform:scaleX(.04)}to{transform:scaleX(1)}}
  @keyframes sicorp-confirm{0%{scale:.94}65%{scale:1.025}100%{scale:1}}
  html[data-sicorp-theme] body,html[data-sicorp-theme] header,html[data-sicorp-theme] .card,
  html[data-sicorp-theme] .nav,html[data-sicorp-theme] .product,html[data-sicorp-theme] dialog,
  html[data-sicorp-theme] .report,html[data-sicorp-theme] .store-metric,
  html[data-sicorp-theme] .guest-metric,html[data-sicorp-theme] .stats-panel{
   transition:background-color var(--motion-standard) ease,color var(--motion-standard) ease,border-color var(--motion-fast) ease,box-shadow var(--motion-fast) ease;
  }
  html[data-sicorp-theme] button,html[data-sicorp-theme] .product,html[data-sicorp-theme] .family-toggle{
   transition:scale var(--motion-fast) var(--motion-ease),background-color var(--motion-fast) ease,color var(--motion-fast) ease,border-color var(--motion-fast) ease,box-shadow var(--motion-fast) ease;
  }
  html[data-sicorp-theme] button:not(:disabled):active{scale:.97}
  html[data-sicorp-theme] .product:active{scale:.985}
  html[data-sicorp-theme] input,html[data-sicorp-theme] select,html[data-sicorp-theme] textarea{transition:border-color var(--motion-fast) ease,box-shadow var(--motion-fast) ease,background-color var(--motion-standard) ease,color var(--motion-standard) ease}
  html[data-sicorp-theme] .nav b{transition:background-color var(--motion-standard) ease,scale var(--motion-standard) var(--motion-ease)}
  html[data-sicorp-theme] .nav .active b{scale:1.06}
  html[data-sicorp-theme] dialog[open]{animation:sicorp-dialog-in var(--motion-enter) var(--motion-ease) both}
  html[data-sicorp-theme] dialog[open]::backdrop{animation:sicorp-fade var(--motion-standard) ease both}
  #sicorp-cloud-login[open] .login-mark{animation:sicorp-confirm 420ms var(--motion-ease) both}
  #sicorp-cloud-login[open] .login-brand,#sicorp-cloud-login[open] .login-welcome{animation:sicorp-rise var(--motion-enter) var(--motion-ease) both}
  #sicorp-store-selector[open] .welcome-stores>button{animation:sicorp-rise var(--motion-enter) var(--motion-ease) both}
  #sicorp-store-selector[open] .welcome-stores>button:nth-child(2){animation-delay:55ms}
  #sicorp-store-stats[open] .stats-panel,#sicorp-guest-results:not([hidden]) .guest-metric{animation:sicorp-rise var(--motion-enter) var(--motion-ease) both}
  #sicorp-guest-results .guest-metric:nth-child(2){animation-delay:35ms}
  #sicorp-guest-results .guest-metric:nth-child(3){animation-delay:70ms}
  .stats-track i{transform-origin:left center;animation:sicorp-grow 480ms var(--motion-ease) both;transition:width var(--motion-standard) var(--motion-ease)}
  .family-grid:not([hidden]),.frequent-grid{animation:sicorp-fade var(--motion-standard) ease both}
  #modal .batch-row{transition:background-color var(--motion-fast) ease,border-color var(--motion-fast) ease,box-shadow var(--motion-fast) ease}
  #modal .batch-row.selected{animation:sicorp-confirm 200ms var(--motion-ease)}
  html[data-sicorp-theme] .photo-strip img,html[data-sicorp-theme] .product img{transition:filter var(--motion-standard) ease,scale var(--motion-standard) var(--motion-ease)}
  .sicorp-motion-page{animation:sicorp-rise var(--motion-standard) var(--motion-ease) both}
  .sicorp-motion-copy{animation:sicorp-confirm var(--motion-standard) var(--motion-ease)}
  @media (hover:hover) and (pointer:fine){
   html[data-sicorp-theme] .product:hover,html[data-sicorp-theme] .frequent-item:hover,html[data-sicorp-theme] #sicorp-store-selector .welcome-stores>button:hover{border-color:var(--focus);box-shadow:0 4px 14px #0001;scale:1.012}
   html[data-sicorp-theme] .product:hover img{scale:1.025}
  }
 }
 @media (prefers-reduced-motion: reduce){
  html[data-sicorp-theme] *,html[data-sicorp-theme] *::before,html[data-sicorp-theme] *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
 }
 `;
 document.head.appendChild(style);
 const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function pulse(node,name){if(!node||reduced())return;node.classList.remove(name);void node.offsetWidth;node.classList.add(name);node.addEventListener('animationend',()=>node.classList.remove(name),{once:true});}
 // Visual feedback only; never intercept clicks, change data or assert a successful save.
 document.addEventListener('click',e=>{
  const button=e.target.closest?.('button');
  if(!button||button.disabled)return;
  const tab=button.closest('.nav [data-page]');
  if(tab)requestAnimationFrame(()=>{const section=document.getElementById(tab.dataset.page);if(section&&section.getClientRects().length)pulse(section,'sicorp-motion-page');});
  if(/^(copiar|copiado)/i.test(button.textContent.trim()))pulse(button,'sicorp-motion-copy');
 },{passive:true});
})();
