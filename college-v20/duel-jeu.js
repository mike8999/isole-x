/* Duel à deux sur le même écran : ce fichier tourne dans chacun des deux cadres de duel.html.
   Il ne fait rien quand le jeu est ouvert normalement (pas de paramètre ?duel=). */
(()=>{
  const SIDE=window.DUEL_SIDE;if(!SIDE)return;
  const P=new URLSearchParams(location.search),SEED=P.get('seed')||'0';
  const TH=(P.get('th')||'add,mul,frac,mix,dev').split(',').filter(k=>THEMES.some(t=>t.k===k));
  const DIFF=P.get('d')||'p'; // p = progressif, 0/1/2 = fixe
  const CAT=['Balance non équilibrée','Terme passé seul de l’autre côté du =','Simplification de fraction','Calcul dans un produit','Termes non semblables','Factorisation','Développement','Fonction réciproque','Inéquation'];
  document.body.classList.add('duel');
  const css=document.createElement('style');
  css.textContent=`body.duel #btnBack,body.duel #btnHint,body.duel #btnHelp,body.duel #btnIdeesG,body.duel #btnHist,body.duel .bwalk,body.duel #history{display:none!important}
body.duel #pet.bout{visibility:visible}`;
  document.head.appendChild(css);
  const send=(ev,o)=>{try{parent.postMessage(Object.assign({src:'isolex-duel',side:SIDE,ev},o||{}),'*')}catch(e){}};
  const D={on:false,k:0,t0:0,eq:'',th:''};

  /* chaque coup refusé part vers l'écran du duel (pénalité + bilan) */
  const fail0=fail;
  fail=function(msg){const quiet=SILENT;const r=fail0(msg);
    if(!quiet&&D.on&&!state.won){const wi=WHY.findIndex(w=>w.re.test(msg));
      send('fail',{k:D.k,eq:D.eq,cat:wi>=0?CAT[wi]:'Autre',msg:String(msg).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()})}
    return r};
  maybeIntroAfter=function(){};
  backFromGame=function(){};

  /* même graine pour les deux joueurs : mêmes équations, dans le même ordre */
  function load(k){
    D.k=k;const d=DIFF==='p'?(k<3?0:k<7?1:2):+DIFF;const R=Math.random;Math.random=seeded('duel|'+SEED+'|'+k);let g,th;
    try{th=TH.length?pick(TH):'add';g=genEq(th,d);state.mode='duel';
      setup({eq:g.eq,rel:parseRel(g.e),target:'x',goal:g.goal,box:d===0,label:'⚔️ '+(k+1),title:'Duel · équation '+(k+1),tip:''})}
    finally{Math.random=R}
    D.eq=prettySol(g.e);D.th=(THEMES.find(t=>t.k===th)||{}).n||th;D.t0=Date.now();
    send('eq',{k,eq:D.eq,theme:D.th});
  }
  showWin=function(){
    if(!D.on)return;
    send('solved',{k:D.k,eq:D.eq,theme:D.th,ms:Date.now()-D.t0,moves:state.moves,par:state.par||0,simp:fullySimplified()});
    setTimeout(()=>{if(D.on)load(D.k+1)},450);
  };
  window.addEventListener('message',e=>{const m=e.data;if(!m||m.src!=='isolex-duel-hote')return;
    if(m.cmd==='start'){D.on=true;showScreen('game');load(0)}
    else if(m.cmd==='stop'){D.on=false;state.won=true;closeModal();hideToast()}
    else if(m.cmd==='mute'){OPTS.mute=!!m.on}
  });
  ['home','world','train','exp'].forEach(k=>{const el=document.getElementById(k);if(el)el.classList.add('hidden')});
  send('ready');
})();
