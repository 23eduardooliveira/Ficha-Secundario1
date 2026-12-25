/* Central de Aparência/Preferências + personalização do personagem.
   Preferências são do aparelho (localStorage). Personalização do
   personagem é dado da ficha e viaja para a arena no combatente. */
(function(){
'use strict';
var CHAVE='grimorio_preferencias_v1';
var CORES={
  laranja:{rotulo:'Laranja da forja',forte:'#ff7a1a',claro:'#ffb347',fundo:'rgba(255,122,26,.16)',texto:'#1c0e02'},
  azul:{rotulo:'Azul arcano',forte:'#3f8cff',claro:'#8fd0ff',fundo:'rgba(63,140,255,.18)',texto:'#071426'},
  roxo:{rotulo:'Roxo psíquico',forte:'#a05cff',claro:'#d3a6ff',fundo:'rgba(160,92,255,.18)',texto:'#18082e'},
  verde:{rotulo:'Verde floresta',forte:'#57c785',claro:'#9fe8bb',fundo:'rgba(87,199,133,.16)',texto:'#062114'},
  vermelho:{rotulo:'Vermelho brasa',forte:'#e5483c',claro:'#ff9a7a',fundo:'rgba(229,72,60,.18)',texto:'#260705'},
  dourado:{rotulo:'Dourado',forte:'#d9a441',claro:'#ffe3a3',fundo:'rgba(217,164,65,.18)',texto:'#241603'}
};
var PADRAO={destaque:'laranja',fonte:'normal',densidade:'confortavel',animacao:'normal',
  dados:'site',registro:'resumido',mover:'sempre',capituloFicha:'atributos',
  abaArena:'acao',comandoCelular:'normal'};
var VALIDOS={destaque:Object.keys(CORES),fonte:['compacta','normal','grande'],
  densidade:['compacta','confortavel'],animacao:['normal','rapida','sem'],
  dados:['site','fisico'],registro:['resumido','detalhado'],
  mover:['sempre','escolha','secundaria','principal'],
  capituloFicha:['atributos','batalha','habilidades','inventario','radar'],
  abaArena:['acao','monstros','mapa','mesa','espolios','biblioteca'],
  comandoCelular:['minima','normal','expandida']};
var MOLDURAS=['simples','forja','arcana','sombria'];
var FUNDOS=['obsidiana','pergaminho','azul','floresta'];
var personagem={cor:'',aro:'',moldura:'simples',fundo:'obsidiana',fraseToken:''};
var focoAnterior=null;

function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function normalizarPreferencias(bruto){
  var out=Object.assign({},PADRAO), src=(bruto&&typeof bruto==='object')?bruto:{};
  Object.keys(PADRAO).forEach(function(k){ if(VALIDOS[k].includes(src[k])) out[k]=src[k]; });
  return out;
}
function ler(){
  try{return normalizarPreferencias(JSON.parse(localStorage.getItem(CHAVE)||'null'));}
  catch(e){return Object.assign({},PADRAO);}
}
var preferencias=ler();
function cor(nome){return CORES[nome]||CORES.laranja;}
function aplicar(){
  var c=cor(personagem.cor||preferencias.destaque);
  var aro=personagem.aro?cor(personagem.aro).forte:c.forte;
  var raiz=document.documentElement, corpo=document.body;
  raiz.dataset.fonte=preferencias.fonte;
  if(corpo){
    corpo.dataset.densidade=preferencias.densidade;
    corpo.dataset.animacao=preferencias.animacao;
    corpo.dataset.molduraPersonagem=personagem.moldura;
    corpo.dataset.fundoPersonagem=personagem.fundo;
  }
  raiz.style.setProperty('--pref-destaque',cor(preferencias.destaque).forte);
  raiz.style.setProperty('--pref-destaque-claro',cor(preferencias.destaque).claro);
  raiz.style.setProperty('--pref-destaque-fundo',cor(preferencias.destaque).fundo);
  raiz.style.setProperty('--pref-destaque-texto',cor(preferencias.destaque).texto);
  raiz.style.setProperty('--personagem-destaque',c.forte);
  raiz.style.setProperty('--personagem-destaque-claro',c.claro);
  raiz.style.setProperty('--personagem-aro',aro);
  document.dispatchEvent(new CustomEvent('grimorio-preferencias',{detail:Object.assign({},preferencias)}));
}
function salvar(){try{localStorage.setItem(CHAVE,JSON.stringify(preferencias));}catch(e){}}
function definir(parcial){
  preferencias=normalizarPreferencias(Object.assign({},preferencias,parcial||{}));
  salvar(); aplicar(); sincronizarModal();
  return Object.assign({},preferencias);
}
function restaurar(){preferencias=Object.assign({},PADRAO);salvar();aplicar();sincronizarModal();return Object.assign({},preferencias);}
function duracaoAnimacao(base){
  base=Number(base)||750;
  if(preferencias.animacao==='sem')return 0;
  if(preferencias.animacao==='rapida')return Math.max(80,Math.round(base*.35));
  return base;
}
function normalizarPersonagem(bruto){
  var p=(bruto&&typeof bruto==='object')?bruto:{};
  return {
    cor:CORES[p.cor]?p.cor:'',
    aro:CORES[p.aro]?p.aro:'',
    moldura:MOLDURAS.includes(p.moldura)?p.moldura:'simples',
    fundo:FUNDOS.includes(p.fundo)?p.fundo:'obsidiana',
    fraseToken:String(p.fraseToken||'').slice(0,60)
  };
}
function definirPersonagem(bruto,opcoes){
  personagem=normalizarPersonagem(bruto);
  aplicar(); sincronizarPersonagem();
  if(!(opcoes&&opcoes.semSalvar)&&typeof window.salvarAutomaticamente==='function')window.salvarAutomaticamente();
  return Object.assign({},personagem);
}
function opcoesHtml(lista,atual){
  return lista.map(function(item){return '<option value="'+esc(item[0])+'"'+(item[0]===atual?' selected':'')+'>'+esc(item[1])+'</option>';}).join('');
}
function ajudaBtn(titulo,texto){
  return '<button type="button" class="ajuda-btn" data-ajuda-titulo="'+esc(titulo)+'" data-ajuda="'+esc(texto)+'" aria-label="Ajuda: '+esc(titulo)+'" aria-expanded="false" aria-controls="ajuda-popover">?</button>';
}
function campoSelect(id,rotulo,lista,atual,ajuda){
  return '<div class="pref-campo"><div class="rotulo-linha"><label for="'+id+'">'+esc(rotulo)+'</label>'+
    (ajuda?ajudaBtn(rotulo,ajuda):'')+'</div>'+
    '<select id="'+id+'" data-pref-campo="'+id.replace('pref-','')+'">'+opcoesHtml(lista,atual)+'</select></div>';
}
function garantirModal(){
  var modal=document.getElementById('preferencias-modal');
  if(modal)return modal;
  modal=document.createElement('div');
  modal.id='preferencias-modal'; modal.className='pref-backdrop';
  modal.innerHTML='<div class="pref-caixa" role="dialog" aria-modal="true" aria-labelledby="preferencias-titulo">'+
    '<div class="pref-topo"><div class="rotulo-linha"><h2 id="preferencias-titulo">Aparência</h2>'+
    ajudaBtn('Aparência e preferências','Valem neste aparelho, na ficha e na arena. A cor salva no personagem pode passar por cima da cor daqui.')+'</div>'+
    '<button type="button" class="pref-fechar" data-pref-fechar aria-label="Fechar preferências">×</button></div>'+
    '<section class="pref-secao"><h3>Visual</h3><div class="pref-campo"><div class="rotulo-linha"><span>Cor</span>'+
    ajudaBtn('Cor de destaque','Cor dos destaques e dos botões principais, na ficha e na arena.')+'</div>'+
    '<div class="pref-cores" role="group" aria-label="Cor de destaque">'+
    Object.keys(CORES).map(function(nome){var c=CORES[nome];return '<button type="button" class="pref-cor" data-pref-cor="'+nome+'" aria-label="'+esc(c.rotulo)+'" title="'+esc(c.rotulo)+'" aria-pressed="false"><i style="background:'+c.forte+'"></i></button>';}).join('')+
    '</div></div><div class="pref-grade" style="margin-top:14px">'+
    campoSelect('pref-fonte','Fonte',[['compacta','Compacto'],['normal','Normal'],['grande','Grande']],preferencias.fonte,'Tamanho do texto da ficha e da arena.')+
    campoSelect('pref-densidade','Densidade',[['compacta','Compacta'],['confortavel','Confortável']],preferencias.densidade,'Compacta aperta os espaços; confortável dá mais respiro.')+
    campoSelect('pref-animacao','Animação',[['normal','Normal'],['rapida','Rápida'],['sem','Sem animação']],preferencias.animacao,'Velocidade dos dadinhos ao rolar.')+
    campoSelect('pref-comandoCelular','Comando no celular',[['minima','Mínimo'],['normal','Normal'],['expandida','Expandido']],preferencias.comandoCelular,'Altura inicial do comando do jogador no celular. Também dá para trocar no botão de altura do comando.')+
    '</div></section>'+
    '<section class="pref-secao"><h3>Mesa</h3><div class="pref-grade">'+
    campoSelect('pref-dados','Dados',[['site','Rolar no site'],['fisico','Digitar dado físico']],preferencias.dados,'Como os dados abrem por padrão: rolando no site ou digitando o dado físico.')+
    campoSelect('pref-registro','Registro',[['resumido','Resumido'],['detalhado','Detalhado']],preferencias.registro,'Resumido mostra só as ações; detalhado mostra as contas. O sigilo do monstro continua igual nos dois.')+
    campoSelect('pref-mover','Mover',[['sempre','Sempre'],['escolha','Só quando houver escolha real'],['secundaria','Usar secundária direto'],['principal','Usar principal direto']],preferencias.mover,'Ao mover a peça: sempre pergunta qual ação gastar, só pergunta quando há escolha real, ou usa direto a secundária/principal.')+
    '</div></section>'+
    '<section class="pref-secao"><h3>Ao abrir</h3><div class="pref-grade">'+
    campoSelect('pref-capituloFicha','Capítulo inicial',[['atributos','I — Atributos'],['batalha','II — Combate'],['habilidades','III — Habilidades'],['inventario','IV — Inventário'],['radar','V — Personagem']],preferencias.capituloFicha,'Capítulo que abre ao entrar na ficha. Vale na próxima abertura; link com capítulo na URL continua mandando.')+
    campoSelect('pref-abaArena','Aba inicial',[['acao','I — Ação'],['monstros','II — Monstros'],['mapa','III — Mapa'],['mesa','IV — Mesa'],['espolios','V — Espólios'],['biblioteca','VI — Biblioteca']],preferencias.abaArena,'Aba que abre ao entrar na arena. Vale na próxima abertura; link com aba na URL continua mandando. Biblioteca continua só do mestre.')+
    '</div></section>'+
    '<div class="pref-acoes"><button type="button" class="pref-btn pref-btn-secundario" data-pref-restaurar>Restaurar padrão</button>'+
    '<button type="button" class="pref-btn pref-btn-primario" data-pref-fechar>Pronto</button></div></div>';
  document.body.appendChild(modal);
  modal.addEventListener('click',function(e){
    if(e.target===modal||e.target.closest('[data-pref-fechar]'))fechar();
    var corBtn=e.target.closest('[data-pref-cor]');
    if(corBtn)definir({destaque:corBtn.dataset.prefCor});
    if(e.target.closest('[data-pref-restaurar]'))restaurar();
  });
  modal.addEventListener('change',function(e){
    var campo=e.target.closest('[data-pref-campo]');
    if(!campo)return;
    var parcial={}; parcial[campo.dataset.prefCampo]=campo.value; definir(parcial);
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal.classList.contains('aberto'))fechar();});
  return modal;
}
function sincronizarModal(){
  var modal=document.getElementById('preferencias-modal'); if(!modal)return;
  modal.querySelectorAll('[data-pref-cor]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.prefCor===preferencias.destaque?'true':'false');});
  modal.querySelectorAll('[data-pref-campo]').forEach(function(campo){campo.value=preferencias[campo.dataset.prefCampo];});
}
function abrir(origem){
  var modal=garantirModal(); focoAnterior=origem||document.activeElement;
  sincronizarModal(); modal.classList.add('aberto');
  var fecharBtn=modal.querySelector('.pref-fechar'); if(fecharBtn)fecharBtn.focus();
  return modal;
}
function fechar(){
  fecharAjuda(false);
  var modal=document.getElementById('preferencias-modal');
  if(modal)modal.classList.remove('aberto');
  if(focoAnterior&&document.contains(focoAnterior))focoAnterior.focus();
}
function preencherCoresPersonagem(){
  document.querySelectorAll('[data-personagem-cor-opcoes]').forEach(function(caixa){
    var campo=caixa.dataset.personagemCorOpcoes;
    caixa.innerHTML='<button type="button" class="pref-cor" data-personagem-cor-campo="'+campo+'" data-personagem-cor="" aria-label="Usar cor das preferências" title="Usar cor das preferências" aria-pressed="false"><i style="background:linear-gradient(135deg,#ff7a1a 0 33%,#3f8cff 33% 66%,#57c785 66%)"></i></button>'+
      Object.keys(CORES).map(function(nome){var c=CORES[nome];return '<button type="button" class="pref-cor" data-personagem-cor-campo="'+campo+'" data-personagem-cor="'+nome+'" aria-label="'+esc(c.rotulo)+'" title="'+esc(c.rotulo)+'" aria-pressed="false"><i style="background:'+c.forte+'"></i></button>';}).join('');
  });
}
function favoritasOrdenadas(){
  return Array.prototype.slice.call(document.querySelectorAll('.skill-item'))
    .filter(function(item){return item.dataset.fixada==='1';})
    .sort(function(a,b){
      var oa=parseFloat(a.dataset.ordemFavorita), ob=parseFloat(b.dataset.ordemFavorita);
      if(!Number.isFinite(oa))oa=1000+(parseFloat(a.dataset.ordem)||0);
      if(!Number.isFinite(ob))ob=1000+(parseFloat(b.dataset.ordem)||0);
      return oa-ob;
    });
}
function sincronizarFavoritas(){
  var lista=document.getElementById('favoritas-ordem-lista'); if(!lista)return;
  var itens=favoritasOrdenadas();
  if(!itens.length){lista.innerHTML='<p class="favoritas-ordem-vazio">Nenhuma fixada.</p>';return;}
  lista.innerHTML=itens.map(function(item,i){
    var nome=(item.querySelector('.skill-nome')||{}).value||'Habilidade';
    return '<div class="favorita-ordem-item"><strong>'+esc(nome)+'</strong>'+
      '<button type="button" data-favorita-mover="-1" data-favorita-id="'+esc(item.dataset.skillId||'')+'" '+(i===0?'disabled':'')+' aria-label="Subir '+esc(nome)+'">↑</button>'+
      '<button type="button" data-favorita-mover="1" data-favorita-id="'+esc(item.dataset.skillId||'')+'" '+(i===itens.length-1?'disabled':'')+' aria-label="Descer '+esc(nome)+'">↓</button></div>';
  }).join('');
}
function sincronizarPersonagem(){
  document.querySelectorAll('[data-personagem-cor-campo]').forEach(function(b){
    b.setAttribute('aria-pressed',personagem[b.dataset.personagemCorCampo]===b.dataset.personagemCor?'true':'false');
  });
  var moldura=document.getElementById('personagem-moldura'); if(moldura)moldura.value=personagem.moldura;
  var fundo=document.getElementById('personagem-fundo'); if(fundo)fundo.value=personagem.fundo;
  var frase=document.getElementById('personagem-frase-token'); if(frase&&frase.value!==personagem.fraseToken)frase.value=personagem.fraseToken;
  sincronizarFavoritas();
}
function ligarPersonagem(){
  preencherCoresPersonagem();
  document.addEventListener('click',function(e){
    var corBtn=e.target.closest('[data-personagem-cor-campo]');
    if(corBtn){
      var parcial=Object.assign({},personagem); parcial[corBtn.dataset.personagemCorCampo]=corBtn.dataset.personagemCor;
      definirPersonagem(parcial); return;
    }
    var mover=e.target.closest('[data-favorita-mover]');
    if(mover){
      var itens=favoritasOrdenadas();
      var i=itens.findIndex(function(item){return item.dataset.skillId===mover.dataset.favoritaId;});
      var j=i+parseInt(mover.dataset.favoritaMover);
      if(i<0||j<0||j>=itens.length)return;
      var tmp=itens[i]; itens[i]=itens[j]; itens[j]=tmp;
      itens.forEach(function(item,idx){item.dataset.ordemFavorita=String(idx);});
      sincronizarFavoritas();
      if(typeof window.atualizarHabilidadesFixadas==='function')window.atualizarHabilidadesFixadas();
      if(typeof window.salvarAutomaticamente==='function')window.salvarAutomaticamente();
    }
  });
  document.addEventListener('change',function(e){
    if(e.target.id==='personagem-moldura')definirPersonagem(Object.assign({},personagem,{moldura:e.target.value}));
    if(e.target.id==='personagem-fundo')definirPersonagem(Object.assign({},personagem,{fundo:e.target.value}));
  });
  document.addEventListener('input',function(e){
    if(e.target.id==='personagem-frase-token'){
      personagem=normalizarPersonagem(Object.assign({},personagem,{fraseToken:e.target.value}));
      aplicar();
      if(typeof window.salvarAutomaticamente==='function')window.salvarAutomaticamente();
    }
    if(e.target.closest&&e.target.closest('.skill-item'))setTimeout(sincronizarFavoritas,80);
  });
  document.addEventListener('click',function(e){
    if(e.target.closest&&e.target.closest('.btn-fixar-skill'))setTimeout(sincronizarFavoritas,100);
  },true);
  sincronizarPersonagem();
}
var ajudaBotaoAtual=null;
function garantirAjuda(){
  var pop=document.getElementById('ajuda-popover');
  if(pop)return pop;
  pop=document.createElement('div');
  pop.id='ajuda-popover'; pop.className='ajuda-popover'; pop.hidden=true;
  pop.setAttribute('role','dialog'); pop.setAttribute('aria-labelledby','ajuda-popover-titulo');
  pop.innerHTML='<div class="ajuda-popover-topo"><strong id="ajuda-popover-titulo"></strong>'+
    '<button type="button" class="ajuda-popover-fechar" data-ajuda-fechar aria-label="Fechar ajuda">×</button></div>'+
    '<p id="ajuda-popover-texto"></p>';
  document.body.appendChild(pop);
  pop.querySelector('[data-ajuda-fechar]').addEventListener('click',function(){fecharAjuda(true);});
  return pop;
}
function fecharAjuda(devolverFoco){
  var pop=document.getElementById('ajuda-popover');
  if(pop)pop.hidden=true;
  if(ajudaBotaoAtual)ajudaBotaoAtual.setAttribute('aria-expanded','false');
  var btn=ajudaBotaoAtual; ajudaBotaoAtual=null;
  if(devolverFoco&&btn&&document.contains(btn))btn.focus();
}
function abrirAjuda(btn){
  var pop=garantirAjuda();
  if(ajudaBotaoAtual===btn&&!pop.hidden){fecharAjuda(true);return;}
  fecharAjuda(false);
  ajudaBotaoAtual=btn;
  btn.setAttribute('aria-expanded','true');
  pop.querySelector('#ajuda-popover-titulo').textContent=btn.dataset.ajudaTitulo||'Ajuda';
  pop.querySelector('#ajuda-popover-texto').textContent=btn.dataset.ajuda||'';
  pop.hidden=false;
  var r=btn.getBoundingClientRect(), margem=12;
  var largura=Math.min(300,window.innerWidth-margem*2);
  pop.style.width=largura+'px';
  pop.style.left=Math.max(margem,Math.min(r.left,window.innerWidth-largura-margem))+'px';
  var altura=pop.offsetHeight;
  var topo=r.bottom+8;
  if(topo+altura>window.innerHeight-margem)topo=Math.max(margem,r.top-altura-8);
  pop.style.top=topo+'px';
  pop.querySelector('[data-ajuda-fechar]').focus();
}
function ligarAjuda(){
  document.addEventListener('click',function(e){
    var btn=e.target.closest?e.target.closest('[data-ajuda]'):null;
    if(btn){e.preventDefault();abrirAjuda(btn);return;}
    var pop=document.getElementById('ajuda-popover');
    if(pop&&!pop.hidden&&!(e.target.closest&&e.target.closest('#ajuda-popover')))fecharAjuda(false);
  });
  document.addEventListener('keydown',function(e){
    var pop=document.getElementById('ajuda-popover');
    if(e.key==='Escape'&&pop&&!pop.hidden){e.stopPropagation();fecharAjuda(true);}
  },true);
  window.addEventListener('resize',function(){fecharAjuda(false);});
}
function ligarAbrir(){
  document.addEventListener('click',function(e){
    var btn=e.target.closest('[data-abrir-preferencias]');
    if(!btn)return;
    e.preventDefault();
    if(typeof window.fecharMenuFicha==='function')window.fecharMenuFicha();
    if(typeof window.fecharMenuArena==='function')window.fecharMenuArena(false);
    abrir(btn);
  });
}
window.GrimorioPreferencias={
  get:function(){return Object.assign({},preferencias);},
  definir:definir,restaurar:restaurar,abrir:abrir,fechar:fechar,
  duracaoAnimacao:duracaoAnimacao,CORES:CORES,cor:cor,
  normalizarPersonagem:normalizarPersonagem,
  personagem:function(){return Object.assign({},personagem);},
  definirPersonagem:definirPersonagem,sincronizarFavoritas:sincronizarFavoritas
};
window.abrirPreferencias=abrir;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){aplicar();ligarAbrir();ligarAjuda();ligarPersonagem();});
else{aplicar();ligarAbrir();ligarAjuda();ligarPersonagem();}
aplicar();
})();
