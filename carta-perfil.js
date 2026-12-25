/* Carta de perfil compartilhável — somente leitura.
   Recebe um perfil já filtrado: nada de anotações, inventário completo ou edição. */
(function(){
'use strict';
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function num(v){var n=Number(v);return Number.isFinite(n)?n:0;}
function fmt(v){var n=num(v);return Number.isInteger(n)?String(n):String(Math.round(n*10)/10).replace('.',',');}
function nivelHtml(p){
  if(p.nivel==null||!Number.isFinite(Number(p.nivel)))return '';
  return '<span class="carta-perfil-selo">Nv. '+Number(p.nivel).toFixed(2).replace('.',',')+'</span>';
}
/* Atributo na carta é só o valor: contador/progresso de treino (uso)
   fica na ficha e nunca aparece no card, nem vindo de perfil antigo. */
function atributosSemTreino(atributos){
  return (atributos||[]).map(function(a){
    a=a||{};
    var bruto=(a.valor&&typeof a.valor==='object')?a.valor.valor:a.valor;
    var m=String(bruto==null?'':bruto).match(/-?\d+(?:[.,]\d+)?/);
    return {nome:a.nome,valor:m?m[0]:''};
  });
}
function linhas(itens){
  if(!itens||!itens.length)return '<div class="carta-perfil-vazio">Nada registrado.</div>';
  return itens.map(function(i){return '<div class="carta-perfil-linha"><span>'+esc(i.nome)+'</span><strong>'+esc(i.valor)+'</strong></div>';}).join('');
}
function recursosHtml(recursos){
  if(!recursos||!recursos.length)return '<div class="carta-perfil-vazio">Sem recursos registrados.</div>';
  return '<div class="carta-perfil-recursos">'+recursos.map(function(r){
    var max=Math.max(0,num(r.max)), atual=num(r.atual);
    var pct=max>0?Math.max(0,Math.min(100,(atual/max)*100)):0;
    var extra=r.extra?' <small>'+esc(r.extra)+'</small>':'';
    return '<div class="carta-perfil-recurso"><span>'+esc(r.rotulo)+'</span><strong>'+fmt(atual)+' / '+fmt(max)+extra+'</strong><div class="carta-perfil-barra"><i style="width:'+pct+'%"></i></div></div>';
  }).join('')+'</div>';
}
function itensHtml(itens){
  if(!itens||!itens.length)return '<div class="carta-perfil-vazio">Nenhum equipamento equipado.</div>';
  return '<div class="carta-perfil-lista">'+itens.map(function(i){
    return '<div class="carta-perfil-item"><div class="carta-perfil-item-topo"><strong>'+esc(i.nome)+'</strong>'+(i.raridade?'<span class="carta-perfil-meta">'+esc(i.raridade)+'</span>':'')+'</div>'+(i.detalhe?'<div class="carta-perfil-meta">'+esc(i.detalhe)+'</div>':'')+'</div>';
  }).join('')+'</div>';
}
function skillsHtml(skills){
  if(!skills||!skills.length)return '<div class="carta-perfil-vazio">Nenhuma habilidade registrada.</div>';
  return '<div class="carta-perfil-lista">'+skills.map(function(s){
    var meta=[s.raridade,s.custo,s.dados?'Dados '+s.dados:''].filter(Boolean).join(' · ');
    var funcoes=(s.funcoes&&s.funcoes.length)?'<div class="carta-perfil-meta">Funções: '+esc(s.funcoes.join(', '))+'</div>':'';
    return '<div class="carta-perfil-item"><div class="carta-perfil-item-topo"><strong>'+esc(s.nome)+'</strong>'+(s.iconesHtml||'')+'</div>'+(meta?'<div class="carta-perfil-meta">'+esc(meta)+'</div>':'')+funcoes+(s.detalhe?'<div class="carta-perfil-detalhe-tecnico">'+esc(s.detalhe)+'</div>':'')+(s.descricao?'<p class="carta-perfil-descricao-habilidade">“'+esc(s.descricao)+'”</p>':'')+'</div>';
  }).join('')+'</div>';
}
function cartaHtml(p){
  p=p||{};
  var inicial=(p.nome||'?').trim().charAt(0).toUpperCase()||'?';
  var retrato=p.imagem
    ? '<img class="carta-perfil-retrato" src="'+esc(p.imagem)+'" alt="Retrato de '+esc(p.nome||'personagem')+'">'
    : '<div class="carta-perfil-retrato" aria-hidden="true">'+esc(inicial)+'</div>';
  var carga='';
  if(p.carga){
    var excedeu=num(p.carga.excesso)>0;
    carga='<div class="carta-perfil-carga'+(excedeu?' excedeu':'')+'">Carga '+fmt(p.carga.usada)+'/'+fmt(p.carga.maxima)+(excedeu?' — excedeu a carga em '+fmt(p.carga.excesso):'')+'</div>';
  }
  var pers=(p.personalizacao&&typeof p.personalizacao==='object')?p.personalizacao:{};
  var coresCarta={laranja:'#ff7a1a',azul:'#3f8cff',roxo:'#a05cff',verde:'#57c785',vermelho:'#e5483c',dourado:'#d9a441'};
  var corCarta=coresCarta[pers.cor]||'#ff7a1a';
  return '<article class="carta-perfil-card" data-moldura="'+esc(pers.moldura||'simples')+'" data-fundo="'+esc(pers.fundo||'obsidiana')+'" style="--carta-destaque:'+corCarta+'" aria-label="Carta de perfil de '+esc(p.nome||'personagem')+'">'+
    '<header class="carta-perfil-cab">'+retrato+'<div><div class="carta-perfil-kicker">Carta de perfil</div>'+
    '<h2 class="carta-perfil-nome">'+esc(p.nome||'Sem nome')+'</h2>'+
    (p.titulo?'<p class="carta-perfil-titulo">'+esc(p.titulo)+'</p>':'<p class="carta-perfil-titulo">Sem título</p>')+(pers.fraseToken?'<p class="carta-perfil-frase">“'+esc(pers.fraseToken)+'”</p>':'')+
    '<div class="carta-perfil-selos">'+nivelHtml(p)+(p.raridade?'<span class="carta-perfil-selo">'+esc(p.raridade)+'</span>':'')+'<span class="carta-perfil-selo">Somente leitura</span></div></div></header>'+
    '<div class="carta-perfil-grid">'+
      '<section class="carta-perfil-secao"><h3>Atributos</h3><div class="carta-perfil-atributos">'+linhas(atributosSemTreino(p.atributos))+'</div></section>'+
      '<section class="carta-perfil-secao"><h3>Defesas</h3>'+linhas(p.defesas)+'</section>'+
      '<section class="carta-perfil-secao larga"><h3>Recursos</h3>'+recursosHtml(p.recursos)+'</section>'+
      '<section class="carta-perfil-secao"><h3>Perícias principais</h3>'+linhas(p.pericias)+'</section>'+
      '<section class="carta-perfil-secao"><h3>Equipados</h3>'+itensHtml(p.equipados)+carga+'</section>'+
      '<section class="carta-perfil-secao larga"><h3>Habilidades</h3>'+skillsHtml(p.skills)+'</section>'+
    '</div><footer class="carta-perfil-rodape">Resumo compartilhado do personagem. Anotações e inventário completo ficam privados.</footer></article>';
}
function garantirModal(){
  var modal=document.getElementById('carta-perfil-modal');
  if(modal)return modal;
  modal=document.createElement('div');
  modal.id='carta-perfil-modal';
  modal.className='carta-perfil-backdrop';
  modal.innerHTML='<div class="carta-perfil-caixa" role="dialog" aria-modal="true" aria-labelledby="carta-perfil-modal-titulo">'+
    '<div class="carta-perfil-topo"><div><h2 id="carta-perfil-modal-titulo">Carta de perfil</h2><p id="carta-perfil-modal-sub">Somente leitura</p></div>'+
    '<div class="carta-perfil-acoes-topo"><button type="button" class="carta-perfil-baixar" data-carta-baixar hidden>Baixar imagem</button>'+
    '<button type="button" class="carta-perfil-fechar" data-carta-fechar aria-label="Fechar carta">×</button></div></div>'+
    '<div id="carta-perfil-modal-corpo"></div></div>';
  document.body.appendChild(modal);
  modal.addEventListener('click',function(e){
    if(e.target.closest('[data-carta-baixar]')){baixarDoModal(e.target.closest('[data-carta-baixar]'));return;}
    if(e.target===modal||e.target.closest('[data-carta-fechar]'))fechar();
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal.classList.contains('aberto'))fechar();});
  return modal;
}
var focoAnterior=null, perfilAtualModal=null;
function baixarDoModal(btn){
  if(!perfilAtualModal||typeof baixarImagem!=='function')return;
  var texto=btn.textContent;btn.disabled=true;btn.textContent='Gerando...';
  baixarImagem(perfilAtualModal).then(function(){btn.textContent='Baixada';})
    .catch(function(){btn.textContent='Não deu, tenta de novo';})
    .then(function(){setTimeout(function(){btn.disabled=false;btn.textContent=texto;},1800);});
}
function mostrarBotaoBaixar(mostrar){
  var modal=document.getElementById('carta-perfil-modal');
  var btn=modal&&modal.querySelector('[data-carta-baixar]');
  if(btn)btn.hidden=!mostrar;
}
function abrirHtml(html,subtitulo){
  var modal=garantirModal();
  focoAnterior=document.activeElement;
  document.getElementById('carta-perfil-modal-sub').textContent=subtitulo||'Somente leitura';
  document.getElementById('carta-perfil-modal-corpo').innerHTML=html;
  mostrarBotaoBaixar(false);
  modal.classList.add('aberto');
  modal.scrollTop=0;
  var fecharBtn=modal.querySelector('[data-carta-fechar]');
  if(fecharBtn)fecharBtn.focus();
  return modal;
}
function abrir(perfil,subtitulo){perfilAtualModal=perfil;var m=abrirHtml(cartaHtml(perfil),subtitulo);mostrarBotaoBaixar(true);return m;}
function abrirInvalida(){
  return abrirHtml('<article class="carta-perfil-card carta-invalida"><h3>Link inválido ou revogado</h3><p>Esta carta de perfil não está mais compartilhada. Peça um link novo ao jogador.</p></article>','Compartilhamento encerrado');
}
function fechar(){
  var modal=document.getElementById('carta-perfil-modal');
  if(modal)modal.classList.remove('aberto');
  if(focoAnterior&&document.contains(focoAnterior))focoAnterior.focus();
}

/* Baixar a carta como imagem PNG — desenho próprio em canvas,
   sem depender de biblioteca externa (funciona offline e no celular). */
function slugArquivo(nome){
  var s=String(nome||'personagem').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  return (s||'personagem')+'-carta-perfil.png';
}
function carregarRetrato(src){
  return new Promise(function(resolve){
    if(!src){resolve(null);return;}
    var img=new Image(), feito=false;
    var fim=function(v){if(!feito){feito=true;resolve(v);}};
    img.onload=function(){fim(img);};
    img.onerror=function(){fim(null);};
    setTimeout(function(){fim(null);},4000);
    if(!/^data:/i.test(src))img.crossOrigin='anonymous';
    img.src=src;
  });
}
function fonte(peso,tamanho){return peso+' '+tamanho+'px "Crimson Pro", Georgia, serif';}
function textoCortado(ctx,texto,max){
  texto=String(texto==null?'':texto);
  if(ctx.measureText(texto).width<=max)return texto;
  while(texto.length>1&&ctx.measureText(texto+'…').width>max)texto=texto.slice(0,-1);
  return texto+'…';
}
function quebrarLinhas(ctx,texto,max,maxLinhas){
  var palavras=String(texto||'').split(/\s+/).filter(Boolean), linhas=[], atual='';
  palavras.forEach(function(p){
    var teste=atual?atual+' '+p:p;
    if(ctx.measureText(teste).width<=max||!atual)atual=teste;
    else{linhas.push(atual);atual=p;}
  });
  if(atual)linhas.push(atual);
  if(linhas.length>maxLinhas){
    linhas=linhas.slice(0,maxLinhas);
    linhas[maxLinhas-1]=textoCortado(ctx,linhas[maxLinhas-1]+'…',max);
  }
  return linhas;
}
function retangulo(ctx,x,y,w,h,r){
  r=Math.min(r,w/2,h/2);ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
async function gerarCanvasImagem(p){
  p=p||{};
  var W=1080,PAD=56,GAP=24,COL=(W-PAD*2-GAP)/2;
  var atributos=atributosSemTreino(p.atributos),defesas=p.defesas||[],recursos=p.recursos||[],
      pericias=p.pericias||[],equipados=p.equipados||[],skills=p.skills||[];
  var altCab=248;
  var altLinha1=Math.max(58+Math.ceil(Math.max(atributos.length,1)/2)*44,58+Math.max(defesas.length,1)*44)+16;
  var altRecursos=58+Math.ceil(Math.max(recursos.length,1)/2)*92+14;
  var altLinha2=Math.max(58+Math.max(pericias.length,1)*44,
    58+Math.max(equipados.length,1)*66+(p.carga?40:0))+16;
  var medidor=document.createElement('canvas').getContext('2d');
  var linhasSkills=skills.map(function(s){
    var meta=[s.raridade,s.custo,s.dados?'Dados '+s.dados:'',
      (s.funcoes&&s.funcoes.length)?s.funcoes.join(', '):''].filter(Boolean).join(' · ');
    medidor.font=fonte(600,25);
    var detalhe=s.detalhe?quebrarLinhas(medidor,s.detalhe,W-PAD*2-80,2):[];
    medidor.font='italic '+fonte(600,25);
    var descricao=s.descricao?quebrarLinhas(medidor,'“'+s.descricao+'”',W-PAD*2-80,3):[];
    var altura=52+(meta?34:0)+detalhe.length*32+descricao.length*32;
    return {meta:meta,detalhe:detalhe,descricao:descricao,altura:Math.max(76,altura)};
  });
  var altSkills=58+(skills.length?linhasSkills.reduce(function(t,l){return t+l.altura;},0):104)+14;
  var H=PAD+altCab+GAP+altLinha1+GAP+altRecursos+GAP+altLinha2+GAP+altSkills+64+PAD;
  var canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  var ctx=canvas.getContext('2d');
  var fundo=ctx.createLinearGradient(0,0,W,H);
  fundo.addColorStop(0,'#1d150f');fundo.addColorStop(.58,'#100c09');fundo.addColorStop(1,'#171009');
  ctx.fillStyle=fundo;ctx.fillRect(0,0,W,H);
  /* brasas discretas, posição fixa pra imagem sair sempre igual */
  ctx.fillStyle='rgba(255,138,61,.5)';
  for(var i=0;i<46;i++){var bx=(i*197)%W,by=(i*311)%H;ctx.beginPath();ctx.arc(bx,by,(i%3)+1,0,7);ctx.fill();}
  ctx.strokeStyle='#8a5a2b';ctx.lineWidth=3;ctx.strokeRect(14,14,W-28,H-28);
  ctx.strokeStyle='rgba(255,179,71,.35)';ctx.lineWidth=1;ctx.strokeRect(24,24,W-48,H-48);
  ctx.textBaseline='alphabetic';

  function secao(x,y,w,h,titulo){
    ctx.fillStyle='rgba(255,255,255,.03)';retangulo(ctx,x,y,w,h,4);ctx.fill();
    ctx.strokeStyle='rgba(217,164,65,.35)';ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle='#ffb347';ctx.font=fonte(800,31);ctx.textAlign='left';
    ctx.fillText(titulo,x+22,y+42);
    ctx.strokeStyle='rgba(255,179,71,.25)';ctx.beginPath();ctx.moveTo(x+22,y+56);ctx.lineTo(x+w-22,y+56);ctx.stroke();
  }
  function linha(x,y,w,nome,valor){
    ctx.font=fonte(800,26);
    var valorTexto=textoCortado(ctx,valor,w*.42), valorLargura=ctx.measureText(valorTexto).width;
    ctx.font=fonte(600,26);ctx.fillStyle='#f3e9dc';ctx.textAlign='left';
    ctx.fillText(textoCortado(ctx,nome,Math.max(40,w-valorLargura-18)),x,y);
    ctx.font=fonte(800,26);ctx.fillStyle='#fff3df';ctx.textAlign='right';
    ctx.fillText(valorTexto,x+w,y);
    ctx.strokeStyle='rgba(243,233,220,.14)';ctx.setLineDash([2,5]);
    ctx.beginPath();ctx.moveTo(x,y+10);ctx.lineTo(x+w,y+10);ctx.stroke();ctx.setLineDash([]);
  }
  function vazio(x,y,texto){ctx.font='italic '+fonte(600,26);ctx.fillStyle='#cbb99f';ctx.textAlign='left';ctx.fillText(texto,x,y);}

  /* Cabeçalho */
  var retrato=await carregarRetrato(p.imagem);
  var cx=PAD+104,cy=PAD+112,raio=100;
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,raio,0,7);ctx.clip();
  ctx.fillStyle='#26221d';ctx.fillRect(cx-raio,cy-raio,raio*2,raio*2);
  if(retrato){
    var escala=Math.max((raio*2)/retrato.width,(raio*2)/retrato.height);
    var iw=retrato.width*escala,ih=retrato.height*escala;
    try{ctx.drawImage(retrato,cx-iw/2,cy-ih/2,iw,ih);}catch(e){retrato=null;}
  }
  if(!retrato){
    ctx.fillStyle='#ffb347';ctx.font=fonte(800,104);ctx.textAlign='center';
    ctx.fillText((p.nome||'?').trim().charAt(0).toUpperCase()||'?',cx,cy+38);
  }
  ctx.restore();
  ctx.strokeStyle='#d9a441';ctx.lineWidth=5;ctx.beginPath();ctx.arc(cx,cy,raio,0,7);ctx.stroke();

  var tx=PAD+244,tw=W-PAD-tx;
  ctx.textAlign='left';ctx.fillStyle='#ff8a3d';ctx.font=fonte(800,25);
  ctx.fillText('C A R T A   D E   P E R F I L',tx,PAD+44);
  ctx.fillStyle='#fff3df';
  var nomeCarta=p.nome||'Sem nome', tamanhoNome=72;
  ctx.font=fonte(800,tamanhoNome);
  while(tamanhoNome>40&&ctx.measureText(nomeCarta).width>tw){tamanhoNome-=4;ctx.font=fonte(800,tamanhoNome);}
  ctx.fillText(textoCortado(ctx,nomeCarta,tw),tx,PAD+118);
  ctx.fillStyle='#d8c3a5';ctx.font='italic '+fonte(600,36);
  ctx.fillText(textoCortado(ctx,p.titulo||'Sem título',tw),tx,PAD+168);
  var selos=[];
  if(p.nivel!=null&&Number.isFinite(Number(p.nivel)))selos.push('Nv. '+Number(p.nivel).toFixed(2).replace('.',','));
  if(p.raridade)selos.push(p.raridade);
  selos.push('Somente leitura');
  var sx=tx;ctx.font=fonte(800,27);
  selos.forEach(function(s){
    var w=ctx.measureText(s).width+34;
    if(sx+w>W-PAD)return;
    ctx.fillStyle='rgba(255,122,26,.14)';retangulo(ctx,sx,PAD+190,w,42,21);ctx.fill();
    ctx.strokeStyle='#8a5a2b';ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle='#ffb347';ctx.textAlign='center';ctx.fillText(s,sx+w/2,PAD+219);
    sx+=w+12;
  });
  ctx.strokeStyle='rgba(255,179,71,.3)';ctx.beginPath();
  ctx.moveTo(PAD,PAD+altCab);ctx.lineTo(W-PAD,PAD+altCab);ctx.stroke();

  var y=PAD+altCab+GAP;
  /* Atributos + Defesas */
  secao(PAD,y,COL,altLinha1,'Atributos');
  if(!atributos.length)vazio(PAD+22,y+104,'Nada registrado.');
  atributos.forEach(function(a,idx){
    var col=idx%2,row=Math.floor(idx/2),lw=(COL-58)/2;
    linha(PAD+22+col*(lw+14),y+104+row*44,lw,a.nome,a.valor);
  });
  secao(PAD+COL+GAP,y,COL,altLinha1,'Defesas');
  if(!defesas.length)vazio(PAD+COL+GAP+22,y+104,'Nada registrado.');
  defesas.forEach(function(d,idx){linha(PAD+COL+GAP+22,y+104+idx*44,COL-44,d.nome,d.valor);});
  y+=altLinha1+GAP;

  /* Recursos */
  secao(PAD,y,W-PAD*2,altRecursos,'Recursos');
  if(!recursos.length)vazio(PAD+22,y+104,'Sem recursos registrados.');
  recursos.forEach(function(r,idx){
    var col=idx%2,row=Math.floor(idx/2),rw=(W-PAD*2-58)/2,rx=PAD+22+col*(rw+14),ry=y+74+row*92;
    ctx.fillStyle='#0d0a08';retangulo(ctx,rx,ry,rw,80,4);ctx.fill();
    ctx.strokeStyle='rgba(255,179,71,.22)';ctx.stroke();
    ctx.textAlign='left';ctx.fillStyle='#cbb99f';ctx.font=fonte(700,25);
    ctx.fillText(textoCortado(ctx,r.rotulo,rw-24),rx+14,ry+32);
    ctx.fillStyle='#fff3df';ctx.font=fonte(800,32);
    ctx.fillText(fmt(r.atual)+' / '+fmt(r.max)+(r.extra||''),rx+14,ry+66);
    var pct=num(r.max)>0?Math.max(0,Math.min(100,num(r.atual)/num(r.max)*100)):0;
    ctx.fillStyle='#2b2119';retangulo(ctx,rx+14,ry+70,rw-28,7,4);ctx.fill();
    if(pct>0){var grad=ctx.createLinearGradient(rx,0,rx+rw,0);
      grad.addColorStop(0,'#ff7a1a');grad.addColorStop(1,'#ffb347');
      ctx.fillStyle=grad;retangulo(ctx,rx+14,ry+70,(rw-28)*pct/100,7,4);ctx.fill();}
  });
  y+=altRecursos+GAP;

  /* Perícias + Equipados */
  secao(PAD,y,COL,altLinha2,'Perícias principais');
  if(!pericias.length)vazio(PAD+22,y+104,'Nada registrado.');
  pericias.forEach(function(per,idx){linha(PAD+22,y+104+idx*44,COL-44,per.nome,per.valor);});
  secao(PAD+COL+GAP,y,COL,altLinha2,'Equipados');
  var ex=PAD+COL+GAP+22;
  if(!equipados.length)vazio(ex,y+104,'Nenhum equipamento equipado.');
  equipados.forEach(function(item,idx){
    var iy=y+82+idx*66;
    ctx.fillStyle='#d9a441';ctx.fillRect(ex,iy-26,5,52);
    ctx.textAlign='left';ctx.fillStyle='#fff3df';ctx.font=fonte(800,28);
    ctx.fillText(textoCortado(ctx,item.nome,COL-70),ex+16,iy);
    var meta=[item.raridade,item.detalhe].filter(Boolean).join(' · ');
    if(meta){ctx.fillStyle='#cbb99f';ctx.font=fonte(600,24);
      ctx.fillText(textoCortado(ctx,meta,COL-70),ex+16,iy+32);}
  });
  if(p.carga){
    var excedeu=num(p.carga.excesso)>0;
    ctx.fillStyle=excedeu?'#ff6b5e':'#ffb347';ctx.font=fonte(800,28);ctx.textAlign='left';
    ctx.fillText('Carga '+fmt(p.carga.usada)+'/'+fmt(p.carga.maxima)+
      (excedeu?' — excedeu a carga em '+fmt(p.carga.excesso):''),
      ex,y+82+Math.max(equipados.length,1)*66+8);
  }
  y+=altLinha2+GAP;

  /* Habilidades resumidas */
  secao(PAD,y,W-PAD*2,altSkills,'Habilidades');
  if(!skills.length)vazio(PAD+22,y+104,'Nenhuma habilidade registrada.');
  var cursorSkills=y+82;
  skills.forEach(function(s,idx){
    var linhas=linhasSkills[idx], sy=cursorSkills;
    ctx.fillStyle='#d9a441';ctx.fillRect(PAD+22,sy-28,5,linhas.altura-18);
    ctx.textAlign='left';ctx.fillStyle='#fff3df';ctx.font=fonte(800,30);
    ctx.fillText(textoCortado(ctx,s.nome,W-PAD*2-80),PAD+42,sy);
    var ly=sy;
    if(linhas.meta){ly+=34;ctx.fillStyle='#cbb99f';ctx.font=fonte(600,25);
      ctx.fillText(textoCortado(ctx,linhas.meta,W-PAD*2-80),PAD+42,ly);}
    if(linhas.detalhe.length){ctx.fillStyle='#e8dcc8';ctx.font=fonte(600,25);
      linhas.detalhe.forEach(function(l){ly+=32;ctx.fillText(l,PAD+42,ly);});}
    if(linhas.descricao.length){ctx.fillStyle='#ffd9a0';ctx.font='italic '+fonte(600,25);
      linhas.descricao.forEach(function(l){ly+=32;ctx.fillText(l,PAD+42,ly);});}
    cursorSkills+=linhas.altura;
  });
  y+=altSkills+40;
  ctx.fillStyle='#a9957c';ctx.font=fonte(600,25);ctx.textAlign='center';
  ctx.fillText('Resumo compartilhado do personagem · Grimório RPG',W/2,y);
  return canvas;
}
function baixarImagem(p){
  return gerarCanvasImagem(p).then(function(canvas){
    return new Promise(function(resolve,reject){
      canvas.toBlob(function(blob){
        if(!blob){reject(new Error('Não deu para gerar a imagem.'));return;}
        var nome=slugArquivo(p&&p.nome);
        var url=URL.createObjectURL(blob);
        var a=document.createElement('a');
        a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();
        setTimeout(function(){URL.revokeObjectURL(url);},4000);
        resolve({nome:nome,largura:canvas.width,altura:canvas.height,bytes:blob.size});
      },'image/png');
    });
  });
}

window.CartaPerfil={html:cartaHtml,abrir:abrir,abrirHtml:abrirHtml,abrirInvalida:abrirInvalida,fechar:fechar,escapar:esc,baixarImagem:baixarImagem,gerarCanvasImagem:gerarCanvasImagem,nomeArquivoImagem:slugArquivo};
})();
