/* ================================================================================
   SCRIPT.JS - VERSÃO CORRIGIDA (CÁLCULO DE STATUS BLINDADO)
   ================================================================================ */

// Tooltips opcionais — sem CDN, vira no-op (não quebra a ficha)
if (typeof tippy === 'undefined') { window.tippy = function(){ return [{destroy:function(){}}]; }; }
// --- VARIÁVEIS GLOBAIS ---
window.recursosAtuais = null; 
window.regra = {};             
let docIdAtual = null;
let uidDonoDocAtual = null; // dono do docIdAtual: nunca salvar ficha de outra conta
let uidAutosaveAtual = null; // uid dono do autosave exibido (null = offline/sem conta)
let autosaveInicialCarregado = false;
let assinaturaUltimaSalvaNuvem = null; // assinatura da ficha como está salva na nuvem
const ASSINATURA_NUVEM_KEY = 'grimorio_assinatura_nuvem';
let carregandoFicha = false; // trava o autosave enquanto uma ficha esta sendo aplicada na tela
function escaparHtml(texto) { return String(texto ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

const PONTOS_POR_NIVEL_FLOAT = 70; 
let currentSkillTab = 'ST'; 
let currentSkillType = 'A'; 
const STORAGE_KEY = 'ficha_rpg_medieval_auto_save'; // legado global (migrado p/ chave por uid)
const STORAGE_KEY_PREFIX = STORAGE_KEY + ':';
function chaveAutosave(uid){ return STORAGE_KEY_PREFIX + (uid || 'offline'); }
function chaveAssinatura(uid){ return ASSINATURA_NUVEM_KEY + ':' + (uid || 'offline'); }
let graficoInstance = null;

// Slots (Inicial)
let slotAssignments = {
    'slot-arma1': '', 'slot-arma2': '', 'slot-armadura': '', 'slot-acessorio': '',
    'slot-magico1': '', 'slot-magico2': '', 'slot-magico3': '', 'slot-magico4': '', 'slot-magico5': '',
    'slot-cons1': '', 'slot-cons2': '', 'slot-cons3': ''
};
let itemParaUploadImagem = null; 
let slotAtualParaSelecao = null;
let tempItemImage = null; 

// --- MAPA DE STATUS AUTOMÁTICOS (Status -> Atributo Base) ---
const MAPA_STATUS_ATRIBUTO = {
    // FÍSICO
    'precisão': 'Destreza', 'precisao': 'Destreza',
    'dano físico': 'Forca', 'dano fisico': 'Forca',
    'defesa física': 'Resistencia', 'defesa fisica': 'Resistencia',
    'aparo': 'Destreza',
    'iniciativa': 'Agilidade',
    'esquiva': 'Agilidade',

    // MÁGICO
    'acerto mágico': 'Espírito', 'acerto magico': 'Espírito',
    'dano mágico': 'Espírito', 'dano magico': 'Espírito',
    'defesa mágica': 'Espírito', 'defesa magica': 'Espírito',

    // PSÍQUICO
    'acerto psíquico': 'Inteligencia', 'acerto psiquico': 'Inteligencia',
    'dano psíquico': 'Inteligencia', 'dano psiquico': 'Inteligencia',
    'defesa psíquica': 'Inteligencia', 'defesa psiquica': 'Inteligencia',
    'percepção': 'Inteligencia', 'percepcao': 'Inteligencia',
    'vontade': 'Espírito',
    'influência': 'Carisma', 'influencia': 'Carisma',

    // ESPECIAIS (Sem atributo base, apenas mods)
    'deslocamento': null,
    'área crítica': null, 'area critica': null, 'critico aprimorado': null,
    'resistir magia': null,
    'defesa real': null
};


// --- Buffs de item equipado (acessório mágico; legado preservado) ---
const TIPOS_BUFF_ITEM = [
  ['forca','Força'],['destreza','Destreza'],['agilidade','Agilidade'],['resistencia','Resistência'],
  ['espirito','Espírito'],['carisma','Carisma'],['inteligencia','Inteligência'],
  ['precisao','Precisão'],['acertoMagico','Acerto Mágico'],['acertoPsiquico','Acerto Psíquico'],
  ['dano','Dano (geral)'],['danoFisico','Dano Físico'],['danoMagico','Dano Mágico'],['danoPsiquico','Dano Psíquico'],
  ['defesaFisica','Defesa Física'],['defesaMagica','Defesa Mágica'],['defesaPsiquica','Defesa Psíquica'],['defesaReal','Defesa Real'],
  ['hpMax','HP máximo'],['stMax','ST máximo'],['mpMax','MP máximo (Mana)'],['psiMax','PSI máximo'],
  ['iniciativa','Iniciativa'],['esquiva','Esquiva'],['aparo','Aparo'],['areaCritica','Área Crítica'],
  ['deslocamento','Deslocamento'],['percepcao','Percepção'],['vontade','Vontade'],['influencia','Influência'],['resistirMagia','Resistir Magia']
];
const ROTULO_BUFF_ITEM = Object.fromEntries(TIPOS_BUFF_ITEM);
function normalizarBuffsItem(buffs){
  if (!Array.isArray(buffs)) return [];
  const soma={};
  buffs.forEach(b=>{ if(b && ROTULO_BUFF_ITEM[b.tipo]){ const v=parseInt(b.valor)||0; if(v) soma[b.tipo]=(soma[b.tipo]||0)+v; } });
  return Object.entries(soma).filter(([,v])=>v!==0).map(([tipo,valor])=>({tipo,valor}));
}
function buffsLegadosItem(dados){
  const buffs=[]; const bonus=parseInt(dados&&dados.bonusDano)||0;
  if(bonus) buffs.push({tipo:'dano',valor:bonus});
  const desc=removerAcentos((dados&&dados.desc)||'');
  [['defesaFisica','defesa fisica'],['defesaMagica','defesa magica'],['defesaPsiquica','defesa psiquica']].forEach(([tipo,nome])=>{
    const m=desc.match(new RegExp(nome+'\\s*\\+\\s*(\\d+)')) || desc.match(new RegExp('\\+\\s*(\\d+)\\s*'+nome));
    if(m) buffs.push({tipo,valor:parseInt(m[1])});
  });
  return normalizarBuffsItem(buffs);
}
function buffsExibicaoItem(dados){
  const explicitos=normalizarBuffsItem(dados&&dados.buffs);
  return explicitos.length ? explicitos : buffsLegadosItem(dados);
}
function textoBuffsItem(dados){
  return buffsExibicaoItem(dados).map(b=>(ROTULO_BUFF_ITEM[b.tipo]||b.tipo)+' '+(b.valor>0?'+':'')+b.valor).join(' · ');
}

const TIPOS_EFEITO_CONSUMIVEL=[['','Sem efeito automático'],['hp','Curar HP'],['st','Recuperar ST'],['mp','Recuperar Mana (MP)'],['psi','Recuperar PSI'],['sobrevida','Ganhar Sobrevida'],['buff','Buff temporário'],['remover-status','Remover status negativo']];
function normalizarEfeitoConsumivel(efeito, item){
  let e=(efeito&&typeof efeito==='object')?efeito:null;
  if(!e && item){
    const texto=removerAcentos([item.nome,item.desc,item.extra].filter(Boolean).join(' '));
    const m=texto.match(/(?:recupera|restaura|cura|ganha|devolve)\s*\+?\s*(\d+d\d+(?:[+-]\d+)?|\d+)\s*(?:de\s*)?(hp|vida|st|stamina|mp|mana|psi|sobrevida)\b/);
    if(m){ const mapa={hp:'hp',vida:'hp',st:'st',stamina:'st',mp:'mp',mana:'mp',psi:'psi',sobrevida:'sobrevida'};
      e={tipo:mapa[m[2]],valor:m[1]}; }
  }
  if(!e || !TIPOS_EFEITO_CONSUMIVEL.some(([v])=>v===e.tipo) || !e.tipo) return null;
  return { tipo:e.tipo, valor:String(e.valor==null?'':e.valor).trim().slice(0,20),
    buffTipo:ROTULO_BUFF_ITEM[e.buffTipo]?e.buffTipo:'precisao',
    duracao:Math.max(1,Math.min(99,parseInt(e.duracao)||3)) };
}
function textoEfeitoConsumivel(item){
  const e=normalizarEfeitoConsumivel(item&&item.efeitoConsumivel,item); if(!e) return '';
  const rotulo=(TIPOS_EFEITO_CONSUMIVEL.find(([v])=>v===e.tipo)||[])[1]||e.tipo;
  if(e.tipo==='buff') return rotulo+': '+(ROTULO_BUFF_ITEM[e.buffTipo]||e.buffTipo)+' +'+(e.valor||'?')+' por '+e.duracao+' turno(s)';
  if(e.tipo==='remover-status') return rotulo;
  return rotulo+' '+(e.valor||'?');
}
function efeitoDatasetItem(item){
  try{ return normalizarEfeitoConsumivel(JSON.parse(item.dataset.efeitoConsumivel||'null'),
    {nome:item.dataset.nome,desc:item.dataset.desc,extra:item.dataset.extra}); }catch(e){ return null; }
}
function buffsDatasetItem(item){
  try{ return normalizarBuffsItem(JSON.parse(item.dataset.buffs||'[]')); }catch(e){ return []; }
}
function itensEquipadosInventario(){
  const nomes=Object.entries(slotAssignments).filter(([slot,nome])=>nome && !String(nome).includes('BLOQUEADO') && !slot.startsWith('slot-cons')).map(([,nome])=>nome);
  return Array.from(document.querySelectorAll('.inv-item')).filter(item=>nomes.includes(item.dataset.nome));
}
function somaBuffEquipado(tipo){
  let total=0;
  itensEquipadosInventario().forEach(item=>{
    const explicitos=buffsDatasetItem(item);
    const somaExplicita=explicitos.filter(b=>b.tipo===tipo).reduce((t,b)=>t+b.valor,0);
    total+=somaExplicita;
    // Legado: bônus de dano antigo continua valendo se não virou buff explícito.
    if(tipo==='dano' && !somaExplicita) total+=parseInt(item.dataset.bonusdano)||0;
  });
  return total;
}
const BUFF_POR_ATRIBUTO={Forca:'forca',Destreza:'destreza',Agilidade:'agilidade',Resistencia:'resistencia','Espírito':'espirito',Carisma:'carisma',Inteligencia:'inteligencia'};
function getAttrEfetivo(name){ return getAttrValue(name)+somaBuffEquipado(BUFF_POR_ATRIBUTO[name]||''); }
const ATRIBUTOS_DOMINANTE_ARMA=[['','Automático (maior Força/Destreza)'],['Forca','Força'],['Destreza','Destreza'],['Agilidade','Agilidade'],['Resistencia','Resistência'],['Espírito','Espírito'],['Carisma','Carisma'],['Inteligencia','Inteligência']];
function atributoDominanteItem(dados){ const v=String((dados&&(dados.atributoDominante||dados.atributoAcerto))||''); return ATRIBUTOS_DOMINANTE_ARMA.some(([k])=>k===v)?v:''; }
function rotuloDominanteItem(dados){ const v=atributoDominanteItem(dados); return v?((ATRIBUTOS_DOMINANTE_ARMA.find(([k])=>k===v)||[])[1]||v):'Automático'; }
function alcanceItem(dados){
  const n=parseInt(dados&&dados.alcance);
  if(Number.isFinite(n)&&n>=1) return Math.min(99,n);
  const m=removerAcentos(((dados&&dados.desc)||'')).match(/alcance\s*(?:de\s*)?(\d+)/);
  return m?Math.max(1,parseInt(m[1])):1;
}

// --- CORES & LISTAS ---
const CORES_TEXTO_RARIDADE = { 
    'Comum': '#c9b896', 'Incomum': '#5fce8f', 'Raro': '#6ea8ff', 
    'Raríssima': '#d38bff', 'Rarissima': '#d38bff', 'Rarissimo': '#d38bff',
    'Épico': '#ffb347', 'Epico': '#b8860b', 
    'Lendário': '#ff7a5c', 'Lendario': '#8b0000', 
    'Mítico': '#4fd8c8', 'Mitico': '#008080' 
};

const CUSTO_RARIDADE = { 
    'Comum': 1, 'Incomum': 3, 'Raro': 6, 'Rarissimo': 10, 'Epico': 14, 'Lendario': 18, 'Mitico': 22 
};
const CUSTO_BASE_SKILL_ATIVA = { 'Comum': 10, 'Incomum': 15, 'Raro': 20, 'Rarissima': 25, 'Epico': 30, 'Lendario': 35, 'Mitico': 40 };

function fmtCustoMod(c){ return String(c).replace('.',','); }
// Catálogo de modificadores — lista de regras do Dudu (2026-12-20), fonte de verdade.
const MOD_CATALOGO = [
 {
  "categoria": "Alcances Básicos",
  "ajuda": "Toda habilidade tem alcance base de 1 espaço; os bônus somam sobre ele. Sem alcance = Toque.",
  "itens": [
   {
    "nome": "Toque",
    "custo": 0,
    "unidade": "adjacente",
    "ajuda": "Tocar alvo adjacente para aplicar os efeitos. Sem alcance é Toque. Acerto com Destreza.",
    "fixo": true
   },
   {
    "nome": "Projétil",
    "custo": 1,
    "unidade": "UP = +2 espaços",
    "ajuda": "Linha de tiro desobstruída, considera cobertura. Acerto com Destreza. Repetições = UPs: 1 UP = alcance 3 (base 1 + 2), 2 UPs = 5."
   },
   {
    "nome": "Feitiço",
    "custo": 1,
    "unidade": "espaço de alcance",
    "ajuda": "Basta confirmar o espaço do alvo: sem linha de tiro, ignora cobertura. Acerto com Espírito. Base 1 + repetições."
   },
   {
    "nome": "Raio",
    "custo": 1,
    "unidade": "UP de área",
    "ajuda": "Área ao redor de um alvo específico (centro). 3 UPs = raio 1, 7 = raio 2, 12 = raio 3. Usuário escolhe se entra; quem esquiva recebe metade do dano. Acerto pelo recurso (ST Destreza, MP Espírito, PSI Inteligência). Repetições = UPs totais.",
    "especial": true
   },
   {
    "nome": "Cone",
    "custo": 2,
    "unidade": "espaço extra",
    "ajuda": "Área de 120° do próprio alcance (um terço do Raio). Primeiro espaço grátis; repetições = espaços extras. Considera cobertura; quem esquiva recebe metade do dano. Acerto pelo recurso.",
    "especial": true
   },
   {
    "nome": "Canal Mental",
    "custo": null,
    "unidade": "Leia",
    "ajuda": "Ação secundária: teste de Inteligência contra alvo visível abre canal mental enquanto houver contato visual. Necessário para telepatia e efeitos psíquicos.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Alcances Avançados",
  "ajuda": "Alcances que complicam a habilidade ou modificam os alcances básicos.",
  "itens": [
   {
    "nome": "Composto",
    "custo": null,
    "unidade": "Leia",
    "ajuda": "Mais de um tipo de alcance na mesma habilidade, definindo ordem e condições. Ex.: projétil que provoca efeito em Raio ao colidir.",
    "especial": true
   },
   {
    "nome": "Proj. Guiado",
    "custo": 1,
    "unidade": "espaço de deslocamento",
    "ajuda": "O projétil se desloca como combatente nos turnos do usuário; não ataca o mesmo alvo mais de uma vez.",
    "especial": true
   },
   {
    "nome": "Zona",
    "custo": null,
    "unidade": "1/espaço + 1/duração",
    "ajuda": "Só em espaços desocupados, adjacentes ao nexus; marcados pela duração, afetam quem ocupar, sem testes. Conta de dois fatores.",
    "especial": true
   },
   {
    "nome": "Rastro",
    "custo": 2,
    "unidade": "duração",
    "ajuda": "Pela duração, espaços que o alvo deixar viram zona com os efeitos da habilidade. Objetos criados também podem deixar rastro.",
    "especial": true
   },
   {
    "nome": "Atravessar",
    "custo": 3,
    "unidade": "alvo atravessado",
    "ajuda": "Projéteis e ataques físicos seguem após colidir com alvo ou cobertura. Corpo-a-corpo ou projétil."
   },
   {
    "nome": "Atropelar",
    "custo": 2,
    "unidade": "atropelamento",
    "ajuda": "Nos deslocamentos da habilidade, ignora obstrução de combatentes, incluindo-os na área de efeito."
   },
   {
    "nome": "Ricochete",
    "custo": 2,
    "unidade": "ricochete",
    "ajuda": "Só projétil: ricocheteia em alvos/obstáculos pelo ângulo de colisão, acertando vários alvos."
   },
   {
    "nome": "Curva",
    "custo": 3,
    "unidade": "curva",
    "ajuda": "Só projétil: em qualquer ponto da trajetória, vira 60° numa direção escolhida no início do ataque."
   },
   {
    "nome": "Contágio",
    "custo": 2,
    "unidade": "turno de propagação",
    "ajuda": "Efeitos se espalham para adjacentes entre turnos, com marcador; ciclo até acabar a propagação. Outros efeitos persistem.",
    "especial": true
   },
   {
    "nome": "Salto",
    "custo": 2,
    "unidade": "espaço de distância de salto",
    "ajuda": "Efeitos saltam de alvo em alvo dentro da distância; cada alvo testa defesa; para no primeiro que se defender."
   }
  ]
 },
 {
  "categoria": "Modificadores",
  "ajuda": "Efeitos particulares, que exigem atenção especial.",
  "itens": [
   {
    "nome": "Ataques Extras",
    "custo": 12,
    "unidade": "por ataque extra (máx. 2)",
    "ajuda": "Ataques separados: repetições = ataques extras (máximo de 2), total de 1 + extras; recurso da skill paga uma vez e cada ataque tem duelo, defesa e dano próprios.",
    "maxRep": 2
   },
   {
    "nome": "Efeito Sustentado",
    "custo": null,
    "unidade": "Leia — custo final ÷ 3/turno",
    "ajuda": "Prolonga efeitos duradouros: paga custo final ÷ 3 por turno sacrificando uma reação. Ignora efeitos imediatos; dano concentrado ou outro feitiço interrompe.",
    "especial": true
   },
   {
    "nome": "Redução de custo",
    "custo": 2,
    "unidade": "ponto de recurso",
    "ajuda": "Reduz o custo de recurso final por uso. Ocupa 2 UPs no limite e subtrai 1 do custo final por repetição."
   }
  ]
 },
 {
  "categoria": "Efeitos Imediatos",
  "ajuda": "Acontece na hora de usar a skill. Ex.: Dano do golpe causa dano naquele uso; não fica ligado depois.",
  "itens": [
   {
    "nome": "Dano",
    "custo": 1,
    "unidade": "dano",
    "ajuda": "Causa dano ao alvo. 1 UP = 1 ponto de dano; na caixinha do efeito você escolhe receber fixo ou em dados (2=d4, 3=d6, 4=d8, 5=d10, 6=d12, acima de 6 começa outro dado com o resto). Escolher Dano Real ou Resistido. É o dano do golpe, na hora de usar — Dano em Buff/Debuff é bônus temporário e Dano em Habilidades Passivas vale de forma contínua."
   },
   {
    "nome": "Cura",
    "custo": 1,
    "unidade": "cura",
    "ajuda": "Cura o alvo na hora. 1 UP = 1 ponto de cura; na caixinha do efeito você escolhe receber fixo ou em dados (2=d4, 3=d6, 4=d8, 5=d10, 6=d12, acima de 6 começa outro dado com o resto). Diferente de Regeneração, que cura por turno."
   },
   {
    "nome": "Dano Real",
    "custo": null,
    "unidade": "tipo do Dano",
    "ajuda": "Ignora defesas e armadura; consome a Sobrevida primeiro e depois o HP.",
    "especial": true
   },
   {
    "nome": "Dano Resistido",
    "custo": null,
    "unidade": "tipo do Dano",
    "ajuda": "Considera atributos, bônus e equipamentos do usuário e do alvo.",
    "especial": true
   },
   {
    "nome": "Crítico Aprimorado",
    "custo": 10,
    "unidade": "fixo, não cumulativo",
    "ajuda": "Resultados naturais 19 também são críticos. Não cumulativo.",
    "fixo": true
   },
   {
    "nome": "Brutalidade",
    "custo": 10,
    "unidade": "fixo",
    "ajuda": "Todos os dados rolados pela skill têm resultado máximo. Não afeta arma nem efeitos externos.",
    "fixo": true
   },
   {
    "nome": "Deslocamento",
    "custo": 3,
    "unidade": "espaço",
    "ajuda": "Deslocar-se como parte de um ataque. Diferente do Deslocamento de Buff/Debuff, que altera temporariamente o deslocamento do alvo."
   },
   {
    "nome": "Avançar",
    "custo": 2,
    "unidade": "espaço",
    "ajuda": "Mover-se em linha reta como parte de um ataque."
   },
   {
    "nome": "Investida",
    "custo": 1,
    "unidade": "espaço",
    "ajuda": "Deslocamento forçado numa direção ao usar; colidir com parede causa 1d6 de dano real por espaço não percorrido."
   },
   {
    "nome": "Teleporte",
    "custo": 3,
    "unidade": "pessoa",
    "ajuda": "Teleporta a si ou alvos no alcance 1 para espaço vazio no alcance 2."
   },
   {
    "nome": "Trocar de Lugar",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Teleportar para espaço preenchido, trocando de lugar com o ocupante.",
    "fixo": true
   },
   {
    "nome": "Empurrar",
    "custo": 2,
    "unidade": "espaço",
    "ajuda": "Afasta o alvo em linha reta."
   },
   {
    "nome": "Puxar",
    "custo": 2,
    "unidade": "espaço",
    "ajuda": "Aproxima o alvo em linha reta."
   },
   {
    "nome": "Manobrar",
    "custo": 3,
    "unidade": "espaço",
    "ajuda": "Desloca o alvo como quiser pelo campo."
   },
   {
    "nome": "Nexus",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Ponto inicial de conjuração num espaço do alcance; pode ser atrelado a objetos que se movem como combatentes."
   },
   {
    "nome": "Panaceia",
    "custo": 3,
    "unidade": "status",
    "ajuda": "Cura status negativos do alvo, à escolha do usuário."
   },
   {
    "nome": "Desarmar",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Alvo larga o item/equipamento de uma das mãos, escolhido pelo usuário.",
    "fixo": true
   },
   {
    "nome": "Derrubar",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Alvo caído: gasta ação de movimento para levantar; caído tem −5 em testes de d20.",
    "fixo": true
   },
   {
    "nome": "Grapple",
    "custo": 5,
    "unidade": "fixo",
    "ajuda": "O acerto inclui início de grapple bem-sucedido, sem ação de grapple imediata.",
    "fixo": true
   },
   {
    "nome": "Absorver Marcas",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Absorve todas as marcas na área de efeito, passando-as ao usuário.",
    "fixo": true
   },
   {
    "nome": "Saque Rápido",
    "custo": 2,
    "unidade": "fixo",
    "ajuda": "Sacar ou trocar de equipamento como parte do ataque.",
    "fixo": true
   },
   {
    "nome": "Quebra Estância",
    "custo": 5,
    "unidade": "fixo",
    "ajuda": "Desativa buffs de Stamina do alvo.",
    "fixo": true
   },
   {
    "nome": "Dispel",
    "custo": 5,
    "unidade": "fixo",
    "ajuda": "Desativa buffs de Mana do alvo.",
    "fixo": true
   },
   {
    "nome": "Quebra Influência",
    "custo": 5,
    "unidade": "fixo",
    "ajuda": "Desativa buffs de Psy do alvo.",
    "fixo": true
   },
   {
    "nome": "Ilusão Visual",
    "custo": 1,
    "unidade": "espaço ocupado",
    "ajuda": "Imagem indistinguível da realidade, sem interagir com ela. Abrange Obstruir Visão. Ilusões também subtraem informação."
   },
   {
    "nome": "Ilusão Auditiva",
    "custo": 1,
    "unidade": "5m de raio do som",
    "ajuda": "Som ilusório indistinguível; volume decai até inaudível no fim do alcance."
   },
   {
    "nome": "Ilusão Olfativa",
    "custo": 1,
    "unidade": "espaço de raio do cheiro",
    "ajuda": "Cheiro ilusório indistinguível; intensidade decai até nula no fim do alcance."
   },
   {
    "nome": "Ilusão Tátil",
    "custo": 1,
    "unidade": "espaço afetado",
    "ajuda": "Impressão de textura/pressão que detém quem acreditar, sem interagir com a realidade."
   },
   {
    "nome": "Omni-Ataque",
    "custo": 2,
    "unidade": "alvo",
    "ajuda": "Ataque normal contra cada alvo marcado no alcance; ao final remove todas as marcas dos afetados.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Buff/Debuff — Aprimoramento",
  "ajuda": "Fica valendo pela duração do buff/debuff. Ex.: Dano do buff aumenta ou reduz o dano enquanto estiver ativo; não é o dano do golpe.",
  "itens": [
   {
    "nome": "Duração de Aprimoramento",
    "custo": null,
    "unidade": "turnos de duração",
    "ajuda": "Determina a duração de todos os aprimoramentos desta divisão. Custo progressivo: os 3 primeiros turnos custam 1 UP cada (1 turno = 1 UP, 2 = 2, 3 = 3); do 4º em diante cada turno extra custa o número dele (4 turnos = 7 UPs, 5 = 12, 6 = 18). Escolha os turnos e veja a escala abaixo.",
    "duracaoBuff": true
   },
   {
    "nome": "Precisão",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para acertar a habilidade. Duração mínima de 1 turno. Também existe em Habilidades Passivas."
   },
   {
    "nome": "Influência",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para acertar feitiços. Duração mínima de 1 turno. Também existe em Habilidades Passivas."
   },
   {
    "nome": "Esquiva",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para esquivar de ataques. Duração mínima de 1 turno. Também existe em Habilidades Passivas."
   },
   {
    "nome": "Aparo",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para aparar ataques. Duração mínima de 1 turno. Aparo Desarmado/Aprimorado/Místico são status nomeados."
   },
   {
    "nome": "Proteção",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para resistir aos efeitos de feitiços. Duração mínima de 1 turno. Não é escudo nem Sobrevida."
   },
   {
    "nome": "Defesa",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Aumenta/diminui temporariamente as defesas; tipo física, mágica ou psíquica escolhido na criação. Também existe em Habilidades Passivas."
   },
   {
    "nome": "Dano",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Aumenta/diminui temporariamente o dano causado; tipo físico, mágico ou psíquico escolhido na criação. Não é o dano do golpe (Efeitos Imediatos) nem o bônus contínuo de uma passiva. Pode ser fixo ou em dados (Fixo/Dados): na arena vale o conjunto mais forte entre o buff ativo e a skill usada, sem somar os dois."
   },
   {
    "nome": "Deslocamento",
    "custo": 3,
    "unidade": "espaço",
    "ajuda": "Aumenta/diminui temporariamente o deslocamento do alvo. Diferente do Deslocamento imediato, que move como parte do ataque."
   },
   {
    "nome": "Aumentar/Reduzir Classe de Tamanho",
    "custo": 2,
    "unidade": "tamanho",
    "ajuda": "Muda o tamanho do alvo; aumentar ou diminuir é decidido na criação."
   },
   {
    "nome": "Cópias Ilusórias",
    "custo": 3,
    "unidade": "cópia",
    "ajuda": "Cópias indistinguíveis em espaços desocupados, agem junto do usuário, somem ao serem atacadas ou no fim da duração. Numeradas; ficha do verdadeiro revelada ao mestre no fim.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Buff/Debuff — Arma Mágica",
  "ajuda": "Constructo em forma de arma; outros efeitos do buff vêm da arma e afetam quem a empunhar.",
  "itens": [
   {
    "nome": "Arma Mágica",
    "custo": 3,
    "unidade": "arma",
    "ajuda": "Arma corpo-a-corpo Comum (d6), alcance 1, Força no dano, Destreza no acerto, tipo físico escolhido na criação. Múltiplas armas pagam tudo por arma; reusar desmaterializa e rematerializa.",
    "especial": true
   },
   {
    "nome": "Arma Mágica: Alcance",
    "custo": 2,
    "unidade": "espaço (máx. 3)",
    "ajuda": "Aumenta o alcance da arma criada, até 3."
   },
   {
    "nome": "Arma Mágica: Raridade",
    "custo": 3,
    "unidade": "raridade",
    "ajuda": "Dano base pela tabela de ataque desarmado de cada raridade."
   },
   {
    "nome": "Arma Mágica: dano com destreza",
    "custo": 2,
    "unidade": "fixo",
    "ajuda": "A arma passa a causar dano com Destreza.",
    "fixo": true
   },
   {
    "nome": "Arma Mágica: acertar com espírito/inteligência",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Acerto da arma com Espírito ou Inteligência.",
    "fixo": true
   },
   {
    "nome": "Arma Mágica: aparo de projéteis",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Permite aparar projéteis com a arma.",
    "fixo": true
   },
   {
    "nome": "Arma Mágica: uso com combate desarmado",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Uso compatível com combate desarmado.",
    "fixo": true
   },
   {
    "nome": "Arma Mágica: dano com espírito/inteligência",
    "custo": 5,
    "unidade": "fixo",
    "ajuda": "Dano da arma com Espírito ou Inteligência.",
    "fixo": true
   },
   {
    "nome": "Arma Mágica: exigir duas mãos (nerf)",
    "custo": null,
    "unidade": "+3 UPs, piso 5",
    "ajuda": "Nerf específico: devolve 3 UPs, sem reduzir o efeito Arma Mágica abaixo de 5 UPs. Conta especial.",
    "especial": true
   },
   {
    "nome": "Arma Mágica: limite de usos (nerf)",
    "custo": null,
    "unidade": "+5 UPs, piso 5",
    "ajuda": "Nerf específico: arma golpeia/apara no máximo a duração do buff; devolve 5 UPs, piso de 5 no efeito. Conta especial.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Buff/Debuff — Proteção e Barreiras",
  "ajuda": "Proteger alvos, Sobrevida e barreiras em campo.",
  "itens": [
   {
    "nome": "Interceptar",
    "custo": 2,
    "unidade": "espaço entre usuário e alvo",
    "ajuda": "Marca alvos no alcance como protegidos; ao serem engajados, usuário se move para adjacente e intercepta, havendo caminho.",
    "especial": true
   },
   {
    "nome": "Sobrevida",
    "custo": 2,
    "unidade": "1 PV",
    "ajuda": "Vida temporária: dano consome a Sobrevida antes do HP. Dura enquanto houver Sobrevida. Repetições = PVs concedidos."
   },
   {
    "nome": "Barreira de Teste",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Ataques contra o alvo testam contra o atributo de conjuração do usuário; se falhar, o alvo sofre o ataque.",
    "especial": true
   },
   {
    "nome": "Barreira Cinética",
    "custo": null,
    "unidade": "componentes",
    "ajuda": "Obstáculo sólido: impede movimentação, linha de tiro e ataque. Montar pelos componentes abaixo. Dano acima do HP da barreira passa como dano real.",
    "especial": true
   },
   {
    "nome": "Barreira Cinética: Espaços Ocupados",
    "custo": 1,
    "unidade": "espaço ocupado",
    "ajuda": "Espaços que a barreira ocupa em campo."
   },
   {
    "nome": "Barreira Cinética: Altura da Barreira",
    "custo": 2,
    "unidade": "espaço adicional",
    "ajuda": "Altura extra; a barreira já tem 2 espaços de altura sem custo."
   },
   {
    "nome": "Barreira Cinética: Vida da Barreira",
    "custo": 0.5,
    "unidade": "PV (1 UP/2 PV)",
    "ajuda": "Vida do obstáculo; dura até ser destruído. Repetições = PVs."
   }
  ]
 },
 {
  "categoria": "Status Especiais",
  "ajuda": "Marcas e provocação.",
  "itens": [
   {
    "nome": "Marca",
    "custo": 1,
    "unidade": "marca",
    "ajuda": "Marcas não fazem nada sozinhas: ficam até o fim da duração ou serem exploradas. Em inimigos, aliados, usuário, equipamentos ou espaços; aplicar custa UPs iguais à duração de cada marca.",
    "especial": true
   },
   {
    "nome": "Duração da Marca",
    "custo": null,
    "unidade": "1/turno até o 3º, depois 3/turno",
    "ajuda": "Duração do conjunto de marcas; qualquer adição reseta. Conta por fórmula.",
    "especial": true
   },
   {
    "nome": "Provocar",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Inimigos que possam atacar o alvo são forçados a fazê-lo; testado no início do turno de cada um. Pode ir em objetos/projéteis combatentes."
   }
  ]
 },
 {
  "categoria": "Status Positivos",
  "ajuda": "Condições boas nomeadas. Custo por turno: repetições = turnos de duração.",
  "itens": [
   {
    "nome": "Regeneração I",
    "custo": 1,
    "unidade": "turno",
    "ajuda": "Recupera 6 HP por turno."
   },
   {
    "nome": "Manto de Mana",
    "custo": 1,
    "unidade": "turno",
    "ajuda": "Recebe dano pós-defesa no Mana em vez do HP."
   },
   {
    "nome": "Canalizado",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Aumenta regeneração de recurso em 25% (não HP)."
   },
   {
    "nome": "Regeneração II",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Recupera 8 HP por turno."
   },
   {
    "nome": "Aparo Desarmado",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Aparar armados sem arma ou desarmados com arma."
   },
   {
    "nome": "Aparo Aprimorado",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Aparar armas físicas, projéteis e desarmados, armado ou não."
   },
   {
    "nome": "Desengajar",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Ignora áreas de engajamento no mesmo deslocamento."
   },
   {
    "nome": "Esmaecer",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Inimigos não atacam o alvo se houver outro disponível; testado no início do turno."
   },
   {
    "nome": "Liberdade",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Protege de status que anulam as ações do alvo."
   },
   {
    "nome": "Triagem",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Cura extra igual à porcentagem de vida perdida."
   },
   {
    "nome": "Força do Gigante",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% da Força em testes de Perícia do atributo."
   },
   {
    "nome": "Reflexo Felino",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% da Agilidade em testes de Perícia do atributo."
   },
   {
    "nome": "Olho de Águia",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% da Destreza em testes de Perícia do atributo."
   },
   {
    "nome": "Couro de Elefante",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% da Resistência em testes de Perícia do atributo."
   },
   {
    "nome": "Aura do Unicórnio",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% do Espírito em testes de Perícia do atributo."
   },
   {
    "nome": "Astúcia da Raposa",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% da Inteligência em testes de Perícia do atributo."
   },
   {
    "nome": "Persuasão Feérica",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Usa 20% do Carisma em testes de Perícia do atributo."
   },
   {
    "nome": "Refletir Dano I",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Devolve 50% do dano causado, pós-defesa, como dano real."
   },
   {
    "nome": "Âncora",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Impede o alvo de ser movido contra a própria vontade."
   },
   {
    "nome": "Aparo Místico",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Aparar projéteis de natureza mágica."
   },
   {
    "nome": "Defletir",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Rebater projéteis aparados para alvo à escolha."
   },
   {
    "nome": "Contra-ataque",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Ao esquivar/aparar, ataque de oportunidade em atacante no alcance da arma."
   },
   {
    "nome": "Adrenalina",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "+1d10 em precisão e esquiva; o d10 não gera crítico."
   },
   {
    "nome": "Erudição",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "+1d10 para conjurar e resistir magia; sem crítico pelo d10."
   },
   {
    "nome": "Foco",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "+1d10 para controlar e resistir controle psíquico; sem crítico pelo d10."
   },
   {
    "nome": "Vantagem",
    "custo": 5,
    "unidade": "fixo",
    "ajuda": "Testes de d20 rolados duas vezes, usa o maior.",
    "fixo": true
   },
   {
    "nome": "Assepsia",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "+50% de cura ao ser alvo de cura."
   },
   {
    "nome": "Autonomia",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Protege contra efeitos que controlam as ações."
   },
   {
    "nome": "Solidez",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Cortante, perfurante e contusão contam como dano genérico."
   },
   {
    "nome": "Refletir Dano II",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Devolve 100% do dano causado, pós-defesa, como dano real."
   },
   {
    "nome": "Regeneração III",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Recupera 10 HP por turno."
   },
   {
    "nome": "Prevenção",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Imune a qualquer tipo de status."
   },
   {
    "nome": "Refletir Dano III",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Devolve 100% do dano que seria causado como dano real; usuário ainda recebe metade."
   },
   {
    "nome": "Invisibilidade",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Não pode ser atacado exceto em área; furtivo enquanto não atacar."
   }
  ]
 },
 {
  "categoria": "Status Negativos",
  "ajuda": "Condições ruins aplicadas no alvo. Custo por turno: repetições = turnos, salvo stacks.",
  "itens": [
   {
    "nome": "Sufocamento",
    "custo": 2,
    "unidade": "turno",
    "ajuda": "Stamina máxima −20% temporariamente; restaura no fim."
   },
   {
    "nome": "Queimadura",
    "custo": 2,
    "unidade": "turno",
    "ajuda": "Xd6 de dano real no fim do turno, X = stacks acumulados. Remove com ação inteira, ajuda adjacente ou narrativamente.",
    "especial": true
   },
   {
    "nome": "Dano Contínuo I",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "7 de dano real por turno."
   },
   {
    "nome": "Dano Contínuo II",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "10 de dano real por turno."
   },
   {
    "nome": "Dano Contínuo III",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "15 de dano real por turno."
   },
   {
    "nome": "Derreter",
    "custo": 3,
    "unidade": "stack",
    "ajuda": "Xd6 de dano real no fim do turno, X = stacks acumulados.",
    "especial": true
   },
   {
    "nome": "Peso",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Custos de Stamina dobrados."
   },
   {
    "nome": "Mana Burn",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Gasto de Mana causa dano igual a 50% do valor gasto."
   },
   {
    "nome": "Congelado",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não usa consumíveis nem acessa o inventário."
   },
   {
    "nome": "Exaustão",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não recupera Stamina."
   },
   {
    "nome": "Desconexão",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não recupera Mana."
   },
   {
    "nome": "Pasmar",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não drena Psy por canais mentais."
   },
   {
    "nome": "Bloqueio Psíquico",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não afeta alvos em corrente por canais mentais."
   },
   {
    "nome": "Dissociação",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não reconhece aliados: resiste a suporte e não ordena minions/invocações."
   },
   {
    "nome": "Selo Físico",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Não usa habilidades de Stamina."
   },
   {
    "nome": "Selo Mágico",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Não usa habilidades de Mana."
   },
   {
    "nome": "Selo Psíquico",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Não usa habilidades de Psy."
   },
   {
    "nome": "Atraso",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Turno do alvo adiado para o fim da iniciativa. Diferente do Atraso nerf, que atrasa o efeito da própria skill."
   },
   {
    "nome": "Distração",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Sem reações além das básicas."
   },
   {
    "nome": "Imobilização",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Sem ação de movimento."
   },
   {
    "nome": "Atordoamento",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Sem ação principal."
   },
   {
    "nome": "Inflamação",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Cura recebida reduzida em 50%."
   },
   {
    "nome": "Infecção",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Não recebe cura de nenhuma fonte."
   },
   {
    "nome": "Decadência",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Cura e regeneração ferem em vez de curar."
   },
   {
    "nome": "Lentidão",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Precisão e esquiva com d10 em vez de d20; sem crítico nem falha crítica."
   },
   {
    "nome": "Estupidez",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Conjurar e resistir magia com d10; sem crítico nem falha crítica."
   },
   {
    "nome": "Ruído",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Controlar e resistir controle psíquico com d10; sem crítico nem falha crítica."
   },
   {
    "nome": "Expurgo",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Perde buffs e bônus passivos."
   },
   {
    "nome": "Cegueira",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Sem linha de visão; rolamentos de Destreza com metade do atributo."
   },
   {
    "nome": "Quebra de Armadura",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Defesa bônus ignorada; não afeta a Resistência."
   },
   {
    "nome": "Quebra Arcana",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Defesa mágica total reduzida pela metade."
   },
   {
    "nome": "Quebra Psíquica",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Defesa psíquica total reduzida pela metade."
   },
   {
    "nome": "Confusão",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "d4 define a ação principal: mover, ataque básico, skill ou item; detalhes à escolha do alvo."
   },
   {
    "nome": "Vertigem",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Ao se mover, direção aleatória a cada passo."
   },
   {
    "nome": "Controle I",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Usuário gasta ação principal para forçar uma ordem; alvo age normal no próprio turno."
   },
   {
    "nome": "Controle II",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Usuário executa um turno completo do alvo sem gastar ação; alvo age normal no próprio turno."
   },
   {
    "nome": "Controle III",
    "custo": 10,
    "unidade": "turno",
    "ajuda": "Usuário executa o turno completo do alvo, que não age no próprio, só tenta se libertar."
   },
   {
    "nome": "Charm",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Alvo considera o usuário aliado e dá suporte/defesa/auxílio."
   },
   {
    "nome": "Medo I",
    "custo": 3,
    "unidade": "turno",
    "ajuda": "Não pode reduzir a distância da fonte do medo."
   },
   {
    "nome": "Medo II",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Obrigado a gastar o deslocamento inteiro se afastando da fonte, sem se expor a risco."
   },
   {
    "nome": "Medo III",
    "custo": 7,
    "unidade": "turno",
    "ajuda": "Obrigado a disparar com o deslocamento inteiro para longe da fonte."
   },
   {
    "nome": "Berserk",
    "custo": 5,
    "unidade": "turno",
    "ajuda": "Gasta o turno para se deslocar e atacar o combatente mais próximo com ataque normal."
   }
  ]
 },
 {
  "categoria": "Invocações",
  "ajuda": "Criam combatentes extras; ficha da invocação preparada antes da sessão.",
  "itens": [
   {
    "nome": "Criatura Ilusória",
    "custo": 1,
    "unidade": "raridade, por ilusão",
    "ajuda": "Criaturas ilusórias convincentes com ficha, sem efeito prático; perdem credibilidade ao quebrar regras/ambiente. Repetições = raridade × ilusões.",
    "especial": true
   },
   {
    "nome": "Invocar Simulacros",
    "custo": null,
    "unidade": "10 + 5/raridade acima de Comum",
    "ajuda": "Até 3 criaturas com ficha, agem após o usuário, somem com qualquer dano, cada uma conta 1/3 de invocação. Reusar repõe as destruídas.",
    "especial": true
   },
   {
    "nome": "Invocar Criatura",
    "custo": null,
    "unidade": "10 + 5/raridade acima de Comum",
    "ajuda": "Criatura com ficha, atordoada 1 rodada ao invocar; some com recurso a 0 e bloqueia a skill por 24h. Reusar com ela em campo só realoca.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Transformações",
  "ajuda": "Mudam as características do usuário; ficha preparada antes da sessão.",
  "itens": [
   {
    "nome": "Duração de Transformação",
    "custo": null,
    "unidade": "1/turno até 5, depois 3/turno",
    "ajuda": "Duração da transformação, por fórmula.",
    "especial": true
   },
   {
    "nome": "Transformação",
    "custo": 1,
    "unidade": "nível",
    "ajuda": "Transforma-se em criatura com ficha completa, sem ascensão; some com recurso a 0 e bloqueia a skill por 24h.",
    "especial": true
   },
   {
    "nome": "Ascensões",
    "custo": 5,
    "unidade": "ascensão",
    "ajuda": "Adiciona ascensões à transformação; limite 1 no nível 1.5 e 2 no nível 2.5.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Habilidades Passivas",
  "ajuda": "Vale de forma contínua enquanto a passiva estiver ativa, com metade dos UPs normais da raridade. Ex.: Dano passivo altera o dano sempre que a passiva vale.",
  "itens": [
   {
    "nome": "Precisão",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para acertar, em base passiva. Também existe em Buff/Debuff — Aprimoramento."
   },
   {
    "nome": "Influência",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para acertar feitiços, em base passiva. Também existe em Aprimoramento."
   },
   {
    "nome": "Esquiva",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para esquivar, em base passiva. Também existe em Aprimoramento."
   },
   {
    "nome": "Aparo",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para aparar, em base passiva. Também existe em Aprimoramento."
   },
   {
    "nome": "Proteção",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Bônus/penalidade em d20 para resistir a feitiços, em base passiva. Não é escudo."
   },
   {
    "nome": "Defesa",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Defesas temporárias/permanentes da passiva; tipo escolhido na criação."
   },
   {
    "nome": "Dano",
    "custo": 1,
    "unidade": "ponto",
    "ajuda": "Altera o dano de forma contínua enquanto a passiva estiver ativa; tipo físico, mágico ou psíquico escolhido na criação. Não causa um golpe sozinho: Dano do golpe fica em Efeitos Imediatos e Dano temporário fica em Buff/Debuff."
   },
   {
    "nome": "Recuperação de Stamina",
    "custo": 2,
    "unidade": "ponto",
    "ajuda": "Mais Stamina ao gastar um turno Descansando em batalha."
   },
   {
    "nome": "Recuperação de Mana",
    "custo": 2,
    "unidade": "ponto",
    "ajuda": "Mais Mana recuperada por turno."
   },
   {
    "nome": "Recuperação de Psy",
    "custo": 2,
    "unidade": "ponto",
    "ajuda": "Recuperação de Psy por turno (a lista diz Mana; conferir com o mestre)."
   },
   {
    "nome": "Passiva Reativa",
    "custo": 3,
    "unidade": "fixo",
    "ajuda": "Gatilho de ação/reação/interação executa os outros efeitos; um gatilho por passiva. Pode ter efeitos de ativa.",
    "fixo": true
   }
  ]
 },
 {
  "categoria": "Mecânicas Complexas",
  "ajuda": "Exigem compreensão detalhada; não recomendadas para iniciantes.",
  "itens": [
   {
    "nome": "Ativação de Marcas",
    "custo": null,
    "unidade": "fórmula",
    "ajuda": "Consome marcas: efeito de custo X não custa UPs; paga-se o máximo de repetições; marcas ÷ X = repetições do efeito. Cada marca vale 1 UP.",
    "especial": true
   },
   {
    "nome": "Efeitos Adversos (regra dos Nerfs)",
    "custo": null,
    "unidade": "teto 50%",
    "ajuda": "Nerf devolve UPs iguais ao custo, no máximo 50% dos UPs normais da skill; precisa ser relevante, a critério do mestre. Dá para pagar o nerf ao evoluir.",
    "especial": true
   },
   {
    "nome": "Posturas",
    "custo": null,
    "unidade": "mecânica",
    "ajuda": "Sem custo de conjuração/duração/ação; entra/sai como ação livre, paga nível por turno ativo, só Stamina, nerfada em 100% dos UPs positivos.",
    "especial": true
   },
   {
    "nome": "Blocos Condicionais",
    "custo": 2,
    "unidade": "bloco",
    "ajuda": "Caminhos condicionais com UPs iguais entre si, no máximo 50% da skill; tantos blocos quanto o mestre permitir.",
    "especial": true
   }
  ]
 },
 {
  "categoria": "Efeitos Adversos (Nerfs)",
  "ajuda": "Limitações que devolvem UPs: aumentam o limite sem somar no custo final. Teto de 50% dos UPs normais da raridade.",
  "itens": [
   {
    "nome": "Custo de Hp",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "por ponto de Hp gasto; não é dano. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alcance de Arma",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "arma corpo-a-corpo ou distância, na criação. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Tipo de Arma",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "tipo específico, na criação. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Material de Arma",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "material incomum específico. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Condição da Arma",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "condição incomum específica. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Peso de Armadura",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "nenhuma, leve ou pesada. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Tipo de Armadura",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "tipo específico de armadura. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Material da Armadura",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "material incomum específico. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Acima de 50% Hp do alvo",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "só contra alvo acima de 50% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abaixo de 50% Hp do alvo",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "só contra alvo abaixo de 50% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Acima de 25% do Recurso",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "só com mais de 25% do recurso. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Status Negativo)",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "só afeta quem tem status negativo. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Status Positivo)",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "só afeta quem tem status positivo. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Déficit de Marcas",
    "custo": 1,
    "unidade": "nerf",
    "ajuda": "efeitos de Marcas reduzidos em 1. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Aumento de Custo",
    "custo": 2,
    "unidade": "nerf",
    "ajuda": "por ponto de recurso a mais. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Tempo de Resfriamento",
    "custo": 2,
    "unidade": "nerf",
    "ajuda": "por turno sem poder reusar. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Espécie)",
    "custo": 2,
    "unidade": "nerf",
    "ajuda": "não afeta uma espécie; pode repetir para outras. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Acima de 50% Hp do usuário",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só com mais de 50% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abaixo de 50% Hp do usuário",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só com menos de 50% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "100% Hp do alvo",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só contra alvo com Hp cheio. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abaixo de 25% Hp do alvo",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só contra alvo abaixo de 25% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Egoísmo",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só centrada em si mesmo. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abdicação",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só em outros; usuário não recebe os positivos. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Acima de 50% do Recurso",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só com mais de 50% do recurso. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Múltiplos Status Negativos)",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só quem tem 2+ status negativos. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Múltiplos Status Positivos)",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só quem tem 2+ status positivos. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Tipo de Status)",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só quem tem um tipo específico de status. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Sequência)",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "alvo atingido por skill específica no turno anterior. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição de Alvo (Tamanho)",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "por categoria de tamanho acima/abaixo de 0. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Efeito Quebradiço",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "efeitos duradouros interrompidos ao receber dano. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição a sem Arma",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "só sem arma equipada. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Destrói Equipamento",
    "custo": 3,
    "unidade": "nerf",
    "ajuda": "por raridade do equipamento destruído ao usar. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Espelhar Dano",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "dano ao alvo também é dano real no usuário. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Espelhar Status",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "status negativos do alvo também no usuário. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Espelhar Debuff",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "debuffs do alvo também no usuário. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Tempo de Carregamento",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "por turno carregando antes de executar. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Atraso",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "por turno de atraso do efeito; área telegrafada. Diferente do Atraso status, que adia o turno do alvo. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Corrente Mental",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "por canal mental após o primeiro. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Quebra-Canal",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "quebra os canais até o alvo afetado. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição a Arma Única",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "uma arma específica e só ela. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição a Armadura Única",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "uma armadura específica e só ela. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição a sem Armadura",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "só sem armadura equipada. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "100% Hp do Usuário",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "só com Hp cheio. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abaixo de 25% Hp do usuário",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "só com menos de 25% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Seletividade Mental",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "um único alvo, quantos canais houver. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abaixo de 10% Hp do alvo",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "só contra alvo abaixo de 10% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "100% do Recurso",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "só com recurso cheio. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Ao Executar um Alvo",
    "custo": 5,
    "unidade": "nerf",
    "ajuda": "só imediatamente ao executar um alvo. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Eixo Mental",
    "custo": 7,
    "unidade": "nerf",
    "ajuda": "por canal mental após o primeiro ligado ao alvo. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Abaixo de 10% Hp do usuário",
    "custo": 7,
    "unidade": "nerf",
    "ajuda": "só com menos de 10% do Hp. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Após executar um alvo",
    "custo": 7,
    "unidade": "nerf",
    "ajuda": "só no turno da execução ou no seguinte. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Restrição a Sem Equipamento",
    "custo": 7,
    "unidade": "nerf",
    "ajuda": "só sem nenhum equipamento. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Ao Morrer",
    "custo": 10,
    "unidade": "nerf",
    "ajuda": "executa ao ser declarado morto. Nerf: aumenta o limite, não soma no custo final."
   },
   {
    "nome": "Custo de Essência",
    "custo": 10,
    "unidade": "nerf",
    "ajuda": "consome uma essência mágica ao conjurar. Nerf: aumenta o limite, não soma no custo final."
   }
  ]
 }
];

// Sinônimos antigos -> nome da lista (skills salvas continuam abrindo)
const MOD_SINONIMOS_LEGADO = {
  'Bônus de Status (Stats)|Precisão':['Buff/Debuff — Aprimoramento','Precisão'],
  'Bônus de Status (Stats)|Esquiva':['Buff/Debuff — Aprimoramento','Esquiva'],
  'Bônus de Status (Stats)|Aparo':['Buff/Debuff — Aprimoramento','Aparo'],
  'Bônus de Status (Stats)|Deslocamento':['Buff/Debuff — Aprimoramento','Deslocamento'],
  'Bônus de Status (Stats)|Acerto Mágico':['Buff/Debuff — Aprimoramento','Influência'],
  'Bônus de Status (Stats)|Área Crítica (Crítico Aprimorado)':['Efeitos Imediatos','Crítico Aprimorado'],
  'Bônus de Status (Stats)|Dano Físico':['Buff/Debuff — Aprimoramento','Dano'],
  'Bônus de Status (Stats)|Dano Mágico':['Buff/Debuff — Aprimoramento','Dano'],
  'Bônus de Status (Stats)|Dano Psíquico':['Buff/Debuff — Aprimoramento','Dano'],
  'Bônus de Status (Stats)|Defesa Física':['Buff/Debuff — Aprimoramento','Defesa'],
  'Bônus de Status (Stats)|Defesa Mágica':['Buff/Debuff — Aprimoramento','Defesa'],
  'Bônus de Status (Stats)|Defesa Psíquica':['Buff/Debuff — Aprimoramento','Defesa'],
  'Modificadores Gerais|Ataques Extras':['Modificadores','Ataques Extras'],
  'Modificadores Gerais|Efeito Sustentado':['Modificadores','Efeito Sustentado'],
  'Modificadores Gerais|Redução de custo':['Modificadores','Redução de custo'],
  'Efeitos Imediatos|Dano (Genérico)':['Efeitos Imediatos','Dano'],
  'Buff/Debuff|Proteção':['Buff/Debuff — Aprimoramento','Proteção'],
  'Buff/Debuff|Dano (Buff)':['Buff/Debuff — Aprimoramento','Dano'],
  'Buff/Debuff|Sobrevida':['Buff/Debuff — Proteção e Barreiras','Sobrevida'],
  'Buff/Debuff|Raridade de Arma':['Buff/Debuff — Arma Mágica','Arma Mágica: Raridade'],
  'Barreiras|Barreira Cinética: Espaços Ocupados':['Buff/Debuff — Proteção e Barreiras','Barreira Cinética: Espaços Ocupados'],
  'Barreiras|Barreira Cinética: Altura da Barreira':['Buff/Debuff — Proteção e Barreiras','Barreira Cinética: Altura da Barreira'],
  'Barreiras|Barreira Cinética: Resistência da Barreira':['Buff/Debuff — Proteção e Barreiras','Barreira Cinética: Vida da Barreira'],
  'Status Negativos|Quebra Encanto':['Efeitos Imediatos','Dispel'],
  'Status Negativos|Quebra Estância':['Efeitos Imediatos','Quebra Estância'],
  'Status Negativos|Quebra Influência':['Efeitos Imediatos','Quebra Influência'],
  'Status Negativos|Afugentado':['Status Negativos','Medo I'],
  'Status Negativos|Medo':['Status Negativos','Medo II'],
  'Status Negativos|Terror':['Status Negativos','Medo III'],
  'Status Negativos|Comando':['Status Negativos','Controle II'],
  'Status Negativos|Controle':['Status Negativos','Controle III'],
  'Invocações|Invocar ilusões':['Invocações','Criatura Ilusória'],
  'Habilidades Passivas (Base)|Recuperação de Stamina':['Habilidades Passivas','Recuperação de Stamina'],
  'Habilidades Passivas (Base)|Recuperação de Mana':['Habilidades Passivas','Recuperação de Mana'],
  'Habilidades Passivas (Base)|Recuperação de Psy':['Habilidades Passivas','Recuperação de Psy'],
  'Habilidades Passivas (Base)|Passiva Reativa':['Habilidades Passivas','Passiva Reativa'],
  'Habilidades Passivas (Base)|Defesa Mágica':['Habilidades Passivas','Defesa'],
  'Efeitos Adversos (Nerfs)|Deficit de Marcas':['Efeitos Adversos (Nerfs)','Déficit de Marcas'],
};
function modAcharItem(categoria, nome){
  const sec = MOD_CATALOGO.find(c => c.categoria === categoria);
  return sec ? (sec.itens.find(i => i.nome === nome) || null) : null;
}
function resolverModificador(categoria, nome, baseCostSalvo){
  // Nome/categoria salvos são a identidade do efeito: nunca renomear nem
  // colapsar tipo (Defesa Física continua Defesa Física). O item da lista
  // atual entra só como equivalente p/ custo/ajuda, em campos separados.
  let item = modAcharItem(categoria, nome);
  if (item) return { categoria, nome, categoriaResolvida:categoria, nomeResolvido:nome, item, legado:false, sinonimo:false };
  const sin = MOD_SINONIMOS_LEGADO[categoria + '|' + nome];
  if (sin) { item = modAcharItem(sin[0], sin[1]); if (item) return { categoria, nome, categoriaResolvida:sin[0], nomeResolvido:sin[1], item, legado:false, sinonimo:true }; }
  for (const sec of MOD_CATALOGO) { const achado = sec.itens.find(i => i.nome === nome); if (achado) return { categoria, nome, categoriaResolvida:sec.categoria, nomeResolvido:nome, item:achado, legado:false, sinonimo:true }; }
  return { categoria, nome, categoriaResolvida:categoria, nomeResolvido:nome, item:null, legado:true, sinonimo:false,
           custoSalvo: (baseCostSalvo === null || baseCostSalvo === undefined || isNaN(parseFloat(baseCostSalvo))) ? 0 : parseFloat(baseCostSalvo) };
}
function descricaoHabilidadeSalva(dados){
  const atual = dados.descricao || '', poetica = dados.descricaoPoetica || '';
  if (atual && poetica && atual !== poetica) return atual + '\n' + poetica;
  return atual || poetica || '';
}
let sequenciaIdSkill = 0;
function novoIdSkill(){
  sequenciaIdSkill++;
  return 'skill-' + Date.now().toString(36) + '-' + sequenciaIdSkill.toString(36) + '-' + Math.random().toString(36).slice(2,8);
}
function ordemSkill(item){ const n = parseFloat(item && item.dataset && item.dataset.ordem); return Number.isFinite(n) ? n : 0; }
function skillsOrdenadas(itens){
  return Array.from(itens || document.querySelectorAll('.skill-item'))
    .map((item,i)=>({item,i})).sort((a,b)=>ordemSkill(a.item)-ordemSkill(b.item) || a.i-b.i).map(x=>x.item);
}
function getAllModifierCategories() { return MOD_CATALOGO.map(c => c.categoria); }
function getEffectsForCategory(categoryName) { const sec = MOD_CATALOGO.find(c => c.categoria === categoryName); return sec ? sec.itens : []; }

// --- Funções da habilidade (ícones, múltiplas por skill) ---
const FUNCOES_SKILL = [
  { id:'dano', rotulo:'Dano', svg:'<path d="M4 20 L15.5 8.5 M13 4 l7 7 -4.5 1.5 L14 8 z M4 20 l-1 1 M6.5 14.5 l3 3"/>' },
  { id:'cura', rotulo:'Cura', svg:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5 v9 M7.5 12 h9"/>' },
  { id:'suporte', rotulo:'Suporte', svg:'<path d="M12 20 v-9 M6.5 13.5 L12 8 l5.5 5.5 M5 4.5 h14"/>' },
  { id:'buff', rotulo:'Buff', svg:'<path d="M12 20 v-8 M6.5 12.5 L12 7 l5.5 5.5 M12 3.5 v.1 M5 20.5 h14"/>' },
  { id:'debuff', rotulo:'Debuff', svg:'<path d="M12 4 v9 M6.5 10.5 L12 16 l5.5-5.5 M5 20.5 h14"/>' },
  { id:'defesa', rotulo:'Defesa', svg:'<path d="M12 3.5 L19 6 v6 c0 4.5-3 7.5-7 9 c-4-1.5-7-4.5-7-9 V6 z"/>' },
  { id:'controle', rotulo:'Controle', svg:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>' },
  { id:'movimento', rotulo:'Movimento', svg:'<path d="M3 12 h13 M11 5.5 L17.5 12 L11 18.5 M20.5 5 v14"/>' },
  { id:'preparacao', rotulo:'Preparação', svg:'<path d="M7 3.5h10M7 20.5h10M8.5 3.5c0 5 7 5 7 8.5s-7 3.5-7 8.5M15.5 3.5c0 5-7 5-7 8.5s7 3.5 7 8.5"/>' },
  { id:'utilidade', rotulo:'Utilidade', svg:'<circle cx="8" cy="15.5" r="4.5"/><path d="M11.5 12 L20 3.5 M16.5 7 l3 3 M13.5 10 l2.5 2.5"/>' }
];
function funcoesSkillValidas(funcoes){
  const ids = FUNCOES_SKILL.map(f=>f.id);
  return (Array.isArray(funcoes)?funcoes:[]).filter((f,i,a)=>ids.includes(f) && a.indexOf(f)===i);
}
function iconeFuncaoSkillHtml(funcoes){
  const validas = funcoesSkillValidas(funcoes);
  if (!validas.length) return '';
  return '<span class="skill-funcoes">' + validas.map(id=>{
    const f = FUNCOES_SKILL.find(x=>x.id===id);
    return '<span class="skill-funcao-icone" title="'+f.rotulo+'" aria-label="Função: '+f.rotulo+'">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+f.svg+'</svg></span>';
  }).join('') + '</span>';
}
window.FUNCOES_SKILL = FUNCOES_SKILL;
window.iconeFuncaoSkillHtml = iconeFuncaoSkillHtml;
function alternarFuncaoSkill(btn){
  const item = btn.closest('.skill-item');
  let funcoes = [];
  try { funcoes = JSON.parse(item.dataset.funcoes || '[]'); } catch(e) {}
  const id = btn.dataset.funcao;
  funcoes = funcoes.includes(id) ? funcoes.filter(f=>f!==id) : funcoes.concat(id);
  item.dataset.funcoes = JSON.stringify(funcoesSkillValidas(funcoes));
  btn.setAttribute('aria-pressed', funcoes.includes(id) ? 'true' : 'false');
  btn.classList.toggle('ativa', funcoes.includes(id));
  const alvo = item.querySelector('.skill-funcoes-alvo');
  if (alvo) alvo.innerHTML = iconeFuncaoSkillHtml(funcoes);
  atualizarResumoSkill(item); salvarAutomaticamente();
  if (window.atualizarHabilidadesFixadas) atualizarHabilidadesFixadas();
}
// Duração de buff (regra do Dudu): primeiros 3 turnos = 1 UP cada
// (1=1, 2=2, 3=3); do 4 em diante cada turno extra custa o número
// dele sobre o total anterior (4=3+4=7, 5=12, 6=18...).
function custoDuracaoBuff(turnos){
  const n = Math.max(1, parseInt(turnos) || 1);
  if (n <= 3) return n;
  let total = 3; for (let i=4;i<=n;i++) total += i;
  return total;
}
window.custoDuracaoBuff = custoDuracaoBuff;
function escalaDuracaoBuffHtml(turnos){
  const atual = Math.max(1, parseInt(turnos) || 1);
  const ate = Math.max(8, atual);
  const chips = [];
  for (let t=1;t<=ate;t++){
    const ups = custoDuracaoBuff(t);
    chips.push('<span class="duracao-escala-item'+(t===atual?' atual':'')+'"'+(t===atual?' aria-current="true"':'')+' title="'+t+' '+(t===1?'turno':'turnos')+' = '+ups+' '+(ups===1?'UP':'UPs')+'" aria-label="'+t+' '+(t===1?'turno':'turnos')+' = '+ups+' '+(ups===1?'UP':'UPs')+'"><strong>'+t+'</strong> = <strong>'+ups+'</strong></span>');
  }
  return '<span class="duracao-escala-titulo">Turnos = UPs</span>' +
    '<span class="duracao-escala-itens">' + chips.join('') + '</span>';
}
window.escalaDuracaoBuffHtml = escalaDuracaoBuffHtml;
// --- Dados de dano/cura: notação 2d6, 1d8+3, d6, 2d6-1 (vazio = sem dados) ---
function parseDadosDano(texto){
  const t = String(texto||'').trim().toLowerCase().replace(/\s+/g,'');
  if (!t) return null;
  const partes = t.match(/[+-]?[^+-]+/g) || [];
  if (partes.join('') !== t) return { invalido:true, texto:t };
  const dados = []; let bonus = 0;
  for (const parte of partes){
    const sinal = parte.startsWith('-') ? -1 : 1;
    const corpo = parte.replace(/^[+-]/,'');
    const m = /^(\d*)d(\d+)$/.exec(corpo);
    if (m){
      if (sinal < 0) return { invalido:true, texto:t };
      const qtd = m[1]==='' ? 1 : parseInt(m[1],10);
      const lados = parseInt(m[2],10);
      if (!(qtd>=1 && qtd<=20 && lados>=2 && lados<=1000)) return { invalido:true, texto:t };
      dados.push({ qtd, lados });
    } else if (/^\d+$/.test(corpo)){
      bonus += sinal * parseInt(corpo,10);
    } else return { invalido:true, texto:t };
  }
  if (!dados.length || Math.abs(bonus)>99) return { invalido:true, texto:t };
  const textoNorm = dados.map(d=>d.qtd+'d'+d.lados).join('+') + (bonus ? (bonus>0?'+'+bonus:String(bonus)) : '');
  return { dados, qtd:dados.reduce((n,d)=>n+d.qtd,0), lados:dados[0].lados, bonus, texto:textoNorm };
}
// Conversão pontos -> dados (regra do Dudu): dado só a partir do 2º
// ponto — 2=d4, 3=d6, 4=d8, 5=d10, 6=d12; acima de 6, novo dado com
// o resto (7=1d12+1, 8=1d12+1d4, 10=1d12+1d8, 12=2d12).
function pontosParaDados(pontos){
  let resto = Math.max(0, parseInt(pontos)||0);
  if (!resto) return '';
  const contagem = {}; let fixo = 0;
  const ladosPorPontos = {2:4,3:6,4:8,5:10,6:12};
  while (resto > 6){ contagem[12]=(contagem[12]||0)+1; resto -= 6; }
  if (resto === 1) fixo = 1;
  else if (resto >= 2) contagem[ladosPorPontos[resto]] = (contagem[ladosPorPontos[resto]]||0)+1;
  const partes = Object.keys(contagem).map(Number).sort((x,y)=>y-x)
    .map(lados=>contagem[lados]+'d'+lados);
  if (fixo) partes.push(String(fixo));
  return partes.join('+');
}
function ehPontosDanoCura(nome, categoria){
  // Dano imediato (golpe) e Dano de Aprimoramento (buff) podem ser
  // fixo ou em dados; na arena vale o conjunto mais forte entre o
  // buff ativo e a skill usada, sem somar os dois.
  return (nome==='Cura' && categoria==='Efeitos Imediatos') ||
    (nome==='Dano' && (categoria==='Efeitos Imediatos' ||
      categoria==='Buff/Debuff — Aprimoramento'));
}
function textoConversaoPontos(nome, pontos, modo, categoria){
  const pts = Math.max(1, parseInt(pontos)||1);
  const rotulo = nome==='Cura' ? 'de cura'
    : (categoria==='Buff/Debuff — Aprimoramento' ? 'de dano do buff' : 'de dano');
  if (modo==='dados' && pts>=2) return pts+' UPs = '+pontosParaDados(pts)+' '+rotulo;
  if (modo==='dados') return '1 UP = 1 '+rotulo+' fixo (dado só a partir de 2 UPs)';
  return pts+' UPs = '+pts+' '+rotulo+' fixo';
}
window.pontosParaDados = pontosParaDados;

// Migração do antigo campo manual de dados: só converte para a caixinha
// Dano/Cura quando a notação é exatamente a conversão dos pontos
// (1d8 -> Dano/Cura 4 em dados; 1d12+1d8 -> 10). Notação sem equivalente
// exato (2d6, 1d20, bônus que muda a distribuição) fica preservada em
// dadosDano, sem caixa editável, para não perder nem trocar o efeito.
function pontosExatosDaNotacaoDados(texto){
  const d = parseDadosDano(texto);
  if (!d || d.invalido || d.bonus < 0) return null;
  const pontosPorLados = {4:2,6:3,8:4,10:5,12:6};
  let pontos = d.bonus;
  for (const grupo of d.dados){
    if (!pontosPorLados[grupo.lados]) return null;
    pontos += grupo.qtd * pontosPorLados[grupo.lados];
  }
  if (pontos < 1 || pontosParaDados(pontos) !== d.texto) return null;
  return pontos;
}
function migrarDadosManuaisSkill(dados){
  const bruto = String((dados && dados.dadosDano) || '').trim();
  const modificadores = Array.isArray(dados && dados.modificadores)
    ? dados.modificadores.map(m=>Object.assign({}, m)) : [];
  if (!bruto) return { dadosDano:'', modificadores };
  const pontos = pontosExatosDaNotacaoDados(bruto);
  if (!pontos) return { dadosDano:bruto, modificadores };
  const imediatos = modificadores.filter(m =>
    (m.nomeResolvido || m.nome) === 'Dano' || (m.nomeResolvido || m.nome) === 'Cura');
  const temDano = imediatos.some(m=>(m.nomeResolvido || m.nome)==='Dano');
  const temCura = imediatos.some(m=>(m.nomeResolvido || m.nome)==='Cura');
  const funcoes = funcoesSkillValidas(dados.funcoes);
  let alvo = null;
  if (temDano && !temCura) alvo = 'Dano';
  else if (temCura && !temDano) alvo = 'Cura';
  else if (!temDano && !temCura && funcoes.includes('cura') && !funcoes.includes('dano')) alvo = 'Cura';
  else if (!temDano && !temCura && funcoes.includes('dano') && !funcoes.includes('cura')) alvo = 'Dano';
  if (!alvo) return { dadosDano:bruto, modificadores };
  let aplicado = false;
  const migrados = [];
  for (const m of modificadores){
    const nome = m.nomeResolvido || m.nome;
    if (nome === alvo && ((m.categoriaResolvida || m.categoria) === 'Efeitos Imediatos' || !m.categoria)){
      if (!aplicado){
        migrados.push(Object.assign({}, m, { categoria:'Efeitos Imediatos', nome:alvo,
          categoriaResolvida:'Efeitos Imediatos', nomeResolvido:alvo,
          rep:pontos, baseCost:1, modo:pontos>=2 ? 'dados' : 'fixo' }));
        aplicado = true;
      }
      continue; // duplicado do mesmo efeito: o campo manual valia sozinho
    }
    migrados.push(m);
  }
  if (!aplicado) migrados.push({ categoria:'Efeitos Imediatos', nome:alvo,
    categoriaResolvida:'Efeitos Imediatos', nomeResolvido:alvo,
    rep:pontos, baseCost:1, modo:pontos>=2 ? 'dados' : 'fixo' });
  return { dadosDano:'', modificadores:migrados };
}
window.migrarDadosManuaisSkill = migrarDadosManuaisSkill;
window.textoConversaoPontos = textoConversaoPontos;
function dadosDanoValidos(texto){ const d=parseDadosDano(texto); return !d || !d.invalido; }
window.parseDadosDano = parseDadosDano;
const TIPOS_DANO_ITEM = [['generico','Genérico'],['cortante','Cortante'],['perfurante','Perfurante'],['contusao','Contusão'],['magico','Mágico'],['psiquico','Psíquico'],['real','Real']];
function ehDuracaoBuff(nome){ return nome === 'Duração de Aprimoramento'; }
function custoTotalModificador(nome, baseCost, rep){
  return ehDuracaoBuff(nome) ? custoDuracaoBuff(rep) : (parseFloat(baseCost)||0) * rep;
}

function modCustoLabel(item){
  if (!item) return 'legado';
  if (item.duracaoBuff) return 'progressivo';
  if (item.custo === null) return 'mecânica especial';
  if (item.custo === 0) return 'sem custo';
  return fmtCustoMod(item.custo) + ' UP/' + item.unidade;
}

// --- UI HELPERS ---
function toggleMenu() { const menu = document.getElementById('menu-dropdown'); const aberto = menu.classList.toggle('show'); const btn = document.getElementById('btn-menu-ficha'); if (btn) btn.setAttribute('aria-expanded', aberto ? 'true' : 'false'); }
window.onclick = function(event) { if (!event.target.matches('.menu-btn')) { var dropdowns = document.getElementsByClassName("dropdown-content"); for (var i = 0; i < dropdowns.length; i++) { var openDropdown = dropdowns[i]; if (openDropdown.classList.contains('show')) { openDropdown.classList.remove('show'); } } } }

function mudarAbaPrincipal(aba) {
    ['atributos','batalha','habilidades','inventario','radar'].forEach(v => {
        const el = document.getElementById(`view-${v}`);
        if (el) el.style.display = (v === aba) ? 'block' : 'none';
    });
    document.querySelectorAll('.tab-principal-btn').forEach(b =>
        b.classList.toggle('active', b.dataset.capitulo === aba));
    if(aba === 'radar') atualizarGrafico();
}

// --- UTILITÁRIO DE IMAGEM ---
function redimensionarImagem(file, maxWidth, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            let w = img.width; let h = img.height;
            if (w > h) { if (w > maxWidth) { h *= maxWidth/w; w = maxWidth; } }
            else { if (h > maxWidth) { w *= maxWidth/h; h = maxWidth; } }
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            callback(canvas.toDataURL('image/jpeg', 0.7)); 
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}


// --- SAVE LOCAL (por uid: trocar de conta nunca herda ficha alheia) ---
function salvarAutomaticamente() {
    if (carregandoFicha) return;
    const dados = gerarObjetoFicha();
    const envelope = { versao: 2, uid: uidAutosaveAtual || null, uidDonoDoc: uidDonoDocAtual || null, dados };
    try { localStorage.setItem(chaveAutosave(uidAutosaveAtual), JSON.stringify(envelope)); } catch (e) { console.warn("Erro no Auto-Save Local:", e); }
    try {
        if (docIdAtual && assinaturaUltimaSalvaNuvem && uidDonoDocAtual && uidDonoDocAtual === uidAutosaveAtual)
            localStorage.setItem(chaveAssinatura(uidAutosaveAtual), JSON.stringify({ docId: docIdAtual, uid: uidDonoDocAtual, assinatura: assinaturaUltimaSalvaNuvem }));
        else localStorage.removeItem(chaveAssinatura(uidAutosaveAtual));
    } catch (e) {}
    agendarAtualizarCartaCompartilhada();
}
function lerAutosave(uid) {
    try {
        const bruto = localStorage.getItem(chaveAutosave(uid));
        if (bruto) { const env = JSON.parse(bruto); if (env && env.dados && (env.uid || null) === (uid || null)) return env; return null; }
        if (!uid) { // legado global sem dono: só offline, sem vínculo com nuvem
            const legado = localStorage.getItem(STORAGE_KEY);
            if (legado) { const dados = JSON.parse(legado); if (dados && typeof dados === 'object') { dados.docId = null; return { versao: 1, uid: null, uidDonoDoc: null, dados }; } }
        }
    } catch (e) { console.error("Erro ao ler auto-save", e); }
    return null;
}
function aplicarAutosaveDoUid(uid) {
    uidAutosaveAtual = uid || null;
    const env = lerAutosave(uidAutosaveAtual);
    if (env && env.dados) {
        aplicarDadosNaTela(env.dados);
        uidDonoDocAtual = (env.uidDonoDoc && env.uidDonoDoc === uidAutosaveAtual) ? env.uidDonoDoc : null;
        if (!uidDonoDocAtual) docIdAtual = null; // sem prova de dono, salvar cria cópia
        try { const reg = JSON.parse(localStorage.getItem(chaveAssinatura(uidAutosaveAtual)) || 'null');
            if (reg && reg.docId && reg.docId === docIdAtual && reg.uid === uidAutosaveAtual) assinaturaUltimaSalvaNuvem = reg.assinatura || null; } catch (e) {}
    } else if (typeof fichaEmBranco === 'function') {
        aplicarDadosNaTela(fichaEmBranco()); uidDonoDocAtual = null; docIdAtual = null;
    }
    atualizarSistemaCompleto();
    salvarAutomaticamente();
}
function trocarAutosaveParaUid(novoUid) {
    novoUid = novoUid || null;
    if (autosaveInicialCarregado && novoUid === uidAutosaveAtual) return;
    if (autosaveInicialCarregado) salvarAutomaticamente(); // guarda na chave do dono anterior
    listaNuvemCache = [];
    aplicarAutosaveDoUid(novoUid);
}
function carregarDadosAutomaticos() {
    aplicarAutosaveDoUid((typeof usuarioAtual !== 'undefined' && usuarioAtual) ? usuarioAtual.uid : null);
    autosaveInicialCarregado = true;
}

// --- ATRIBUTOS ---
function getAttrValue(name) { const row = document.querySelector(`.atributo-row[data-nome="${name}"]`); if (!row) return 0; const input = row.querySelector('.atributo-input'); return parseInt(input ? input.value : 0) || 0; }
function maximosHPST() { const R = getAttrValue('Resistencia'); const F = getAttrValue('Forca'); return { hp: R * 4, st: R * 2 + F }; }
function mudarAtributoComRecursos(mutacao) { const antes = maximosHPST(); mutacao(); const depois = maximosHPST(); if (window.recursosAtuais) { const hpAntes = window.recursosAtuais.hp || 0; if (hpAntes > 0) window.recursosAtuais.hp = hpAntes + (depois.hp - antes.hp); window.recursosAtuais.st = (window.recursosAtuais.st || 0) + (depois.st - antes.st); } atualizarSistemaCompleto(); salvarAutomaticamente(); }
function incrementAttr(button) { const input = button.closest('.atributo-input-group').querySelector('.atributo-input'); mudarAtributoComRecursos(() => { input.value = (parseInt(input.value) || 0) + 1; }); }
function decrementAttr(button) { const input = button.closest('.atributo-input-group').querySelector('.atributo-input'); let value = parseInt(input.value) || 0; if (value > 0) mudarAtributoComRecursos(() => { input.value = value - 1; }); }
function gerenciarClickTreino(btn) { const row = btn.closest('.atributo-row'); const contadorSpan = row.querySelector('.treino-contador'); const inputAttr = row.querySelector('.atributo-input'); let usoAtual = parseInt(contadorSpan.innerText) || 0; let valorAtributo = parseInt(inputAttr.value) || 0; if (valorAtributo > 0 && usoAtual >= valorAtributo) { avisoGrimorio('INSPIRADO','<p> rerole o dado relacionado na arena/teste e pegue o melhor resultado. Usar consome o inspirado; o atributo não sobe sozinho.</p>'); } else { alterarUsoAtributo(row, 1); } }
function alterarUsoAtributo(row, valor) { const contadorSpan = row.querySelector('.treino-contador'); if (!contadorSpan) return; let usoAtual = parseInt(contadorSpan.innerText) || 0; usoAtual += valor; contadorSpan.innerText = Math.max(0, usoAtual); verificarTreinoAtributo(row); salvarAutomaticamente(); }
function verificarTreinoAtributo(row) { const inputAttr = row.querySelector('.atributo-input'); const valorAtributo = parseInt(inputAttr.value) || 0; const contadorSpan = row.querySelector('.treino-contador'); const usoAtributo = parseInt(contadorSpan.innerText) || 0; const atributoValorDisplay = row.querySelector('.atributo-valor-display'); const statusSpan = row.querySelector('.msg-status'); const treinarBtn = row.querySelector('.treinar-btn'); if (atributoValorDisplay) atributoValorDisplay.innerText = valorAtributo; if (!treinarBtn) return; if (usoAtributo >= valorAtributo && valorAtributo > 0) { row.classList.add('inspirado'); if (statusSpan) { statusSpan.textContent = 'INSPIRADO!'; statusSpan.style.color = 'var(--cor-alerta)'; } treinarBtn.innerText = "INSPIRADO"; treinarBtn.title = "Rerolar o dado relacionado e pegar o melhor (consome o inspirado)"; treinarBtn.classList.add('aplicar-pontos-btn'); treinarBtn.disabled = false; } else { row.classList.remove('inspirado'); if (statusSpan) { statusSpan.textContent = ''; } treinarBtn.innerText = "Treinar"; treinarBtn.classList.remove('aplicar-pontos-btn'); treinarBtn.disabled = false; } const resetBtn = row.querySelector('.reset-treino-btn'); if (resetBtn) resetBtn.disabled = usoAtributo === 0; }
function aplicarTreino(btn) { const row = btn.closest('.atributo-row'); const inputAttr = row.querySelector('.atributo-input'); const contadorSpan = row.querySelector('.treino-contador'); let valorAtual = parseInt(inputAttr.value) || 0; mudarAtributoComRecursos(() => { inputAttr.value = valorAtual + 1; contadorSpan.innerText = '0'; }); }

// --- Feedback item 2: valor digitável, ordem com setinhas e reset de treinos ---
const ORDEM_PADRAO_ATRIBUTOS = ['Forca','Destreza','Agilidade','Resistencia','Espírito','Carisma','Inteligencia'];
let ordemAtributosTravada = true;
function aplicarTravaOrdemAtributos(travada) {
    ordemAtributosTravada = travada !== false;
    const view = document.getElementById('view-atributos');
    if (view) view.classList.toggle('ordem-atributos-travada', ordemAtributosTravada);
    const btn = document.getElementById('btn-trava-ordem-atributos');
    if (btn) {
        btn.classList.toggle('travada', ordemAtributosTravada);
        btn.setAttribute('aria-pressed', ordemAtributosTravada ? 'true' : 'false');
        btn.title = ordemAtributosTravada ? 'Destravar para reordenar os atributos' : 'Travar a ordem dos atributos';
        const rotulo = btn.querySelector('span'); if (rotulo) rotulo.textContent = ordemAtributosTravada ? 'Ordem travada' : 'Ordem destravada';
    }
    const ajuda = document.getElementById('atributos-ordem-ajuda');
    if (ajuda) ajuda.textContent = ordemAtributosTravada
        ? 'Clique no número para digitar o valor. A ordem dos atributos está travada.'
        : 'Clique no número para digitar o valor. Use as setinhas para deixar os atributos na sua ordem.';
    atualizarSetinhasAtributos();
}
function alternarTravaOrdemAtributos(btn) {
    aplicarTravaOrdemAtributos(!ordemAtributosTravada);
    salvarAutomaticamente();
    if (btn) btn.focus();
}
function ordemAtualAtributos() {
    return Array.from(document.querySelectorAll('#atributos-container .atributo-row')).map(row => row.dataset.nome);
}
function atualizarSetinhasAtributos() {
    const rows = Array.from(document.querySelectorAll('#atributos-container .atributo-row'));
    rows.forEach((row, i) => {
        const subir = row.querySelector('.attr-mover-cima');
        const descer = row.querySelector('.attr-mover-baixo');
        if (subir) subir.disabled = ordemAtributosTravada || i === 0;
        if (descer) descer.disabled = ordemAtributosTravada || i === rows.length - 1;
    });
}
function aplicarOrdemAtributos(ordem) {
    const container = document.getElementById('atributos-container');
    if (!container) return;
    const rows = Array.from(container.querySelectorAll('.atributo-row'));
    const porNome = {};
    rows.forEach(row => { porNome[row.dataset.nome] = row; });
    const pedida = Array.isArray(ordem) ? ordem.filter(nome => porNome[nome]) : [];
    const final = pedida.concat(ORDEM_PADRAO_ATRIBUTOS.filter(nome => porNome[nome] && !pedida.includes(nome)));
    // Ficha antiga, sem ordem salva, volta à ordem padrão atual.
    const usar = pedida.length ? final : ORDEM_PADRAO_ATRIBUTOS.filter(nome => porNome[nome]);
    usar.forEach(nome => container.appendChild(porNome[nome]));
    atualizarSetinhasAtributos();
}
function moverAtributo(btn, direcao) {
    if (ordemAtributosTravada) return;
    const row = btn.closest('.atributo-row');
    if (!row) return;
    const irmao = direcao < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!irmao || !irmao.classList.contains('atributo-row')) return;
    if (direcao < 0) row.parentNode.insertBefore(row, irmao);
    else row.parentNode.insertBefore(irmao, row);
    atualizarSetinhasAtributos();
    salvarAutomaticamente();
    btn.focus();
}
function resetarTreinoAtributo(btn) {
    const row = btn.closest('.atributo-row');
    if (!row) return;
    row.querySelector('.treino-contador').innerText = '0';
    verificarTreinoAtributo(row);
    salvarAutomaticamente();
}
function confirmarResetarTreinos(origem) {
    mostrarPopUpGrimorio({
        titulo: 'Resetar treinos',
        mensagemHtml: '<p>Zerar o progresso de treino de <strong>todos os atributos</strong>?</p><p>Os valores dos atributos não mudam, só os contadores de uso voltam para 0.</p>',
        origem,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Resetar treinos', classe: 'grim-btn-perigo', acao: () => {
                document.querySelectorAll('.atributo-row').forEach(row => {
                    row.querySelector('.treino-contador').innerText = '0';
                    verificarTreinoAtributo(row);
                });
                atualizarSistemaCompleto();
                salvarAutomaticamente();
            } }
        ]
    });
}
function prepararAtributosEditaveis() {
    document.querySelectorAll('#atributos-container .atributo-row').forEach(row => {
        if (row.dataset.preparadoItem2) return;
        row.dataset.preparadoItem2 = '1';
        const rotulo = row.querySelector('label') ? row.querySelector('label').textContent.trim() : row.dataset.nome;
        const ordem = document.createElement('div');
        ordem.className = 'attr-ordem-controles';
        ordem.innerHTML = `<button type="button" class="attr-mover-btn attr-mover-cima" aria-label="Subir ${rotulo}" title="Subir ${rotulo}">↑</button><button type="button" class="attr-mover-btn attr-mover-baixo" aria-label="Descer ${rotulo}" title="Descer ${rotulo}">↓</button>`;
        ordem.querySelector('.attr-mover-cima').addEventListener('click', e => moverAtributo(e.currentTarget, -1));
        ordem.querySelector('.attr-mover-baixo').addEventListener('click', e => moverAtributo(e.currentTarget, 1));
        row.insertBefore(ordem, row.firstChild);

        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'reset-treino-btn';
        reset.textContent = '↺';
        reset.title = `Resetar treino de ${rotulo}`;
        reset.setAttribute('aria-label', `Resetar treino de ${rotulo}`);
        reset.addEventListener('click', e => resetarTreinoAtributo(e.currentTarget));
        row.querySelector('.treino-info').appendChild(reset);

        const input = row.querySelector('.atributo-input');
        input.removeAttribute('readonly');
        input.min = '0';
        input.step = '1';
        input.inputMode = 'numeric';
        input.title = `Clique e digite o valor de ${rotulo}`;
        input.setAttribute('aria-label', `Valor de ${rotulo}`);
        input.addEventListener('focus', () => {
            input.dataset.valorOriginal = input.value;
            input.dataset.cancelando = '';
            setTimeout(() => input.select(), 0);
        });
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
            else if (e.key === 'Escape') {
                e.preventDefault();
                input.dataset.cancelando = '1';
                input.value = input.dataset.valorOriginal ?? input.value;
                input.blur();
            }
        });
        input.addEventListener('input', () => { atualizarCarga(); });
        input.addEventListener('blur', () => {
            if (input.dataset.cancelando) { input.dataset.cancelando = ''; return; }
            const bruto = String(input.value).trim();
            const numero = Number(bruto);
            if (!bruto || !Number.isFinite(numero)) {
                input.value = input.dataset.valorOriginal ?? '0';
                return;
            }
            const novoValor = String(Math.max(0, Math.floor(numero)));
            if (novoValor !== String(input.dataset.valorOriginal ?? '')) mudarAtributoComRecursos(() => { input.value = novoValor; });
            else { input.value = novoValor; atualizarSistemaCompleto(); }
        });
    });
    atualizarSetinhasAtributos();
}
prepararAtributosEditaveis();
aplicarTravaOrdemAtributos(true);

function calcularNivelBaseadoEmPontos(gastos) { let nivelBruto = gastos / PONTOS_POR_NIVEL_FLOAT; if (nivelBruto < 0.01) nivelBruto = 0.01; return parseFloat(nivelBruto.toFixed(2)); }

function atualizarSistemaCompleto() { 
    const rows = document.querySelectorAll('.atributo-row'); let gastos = 0; 
    rows.forEach(row => { const input = row.querySelector('.atributo-input'); const valor = parseInt(input.value) || 0; gastos += valor; verificarTreinoAtributo(row); }); 
    const nivelAtual = calcularNivelBaseadoEmPontos(gastos); let totalPontosPermitidos = Math.round(nivelAtual * PONTOS_POR_NIVEL_FLOAT); 
    document.getElementById('nivel-display').innerText = nivelAtual.toFixed(2); 
    document.getElementById('total-pontos').innerText = totalPontosPermitidos; 
    window.regra = { nivelAtual, gastosAtuais: gastos };
    atualizarRaridadePersonagemAuto(gastos);
    calcularRecursos(); 
    calcularPericias(); 
    calcularSkills(); 
    atualizarGrafico();
    calcularStatusDerivados();
    atualizarCarga();
    if (window.GrimorioPreferencias) GrimorioPreferencias.sincronizarFavoritas();
}

// --- HELPER PARA REMOVER ACENTOS ---
function removerAcentos(str) {
    if (!str) return "";
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// --- CÁLCULO DE STATUS AUTOMÁTICO (CORRIGIDO) ---
function calcularStatusDerivados() {
    const todosCampos = document.querySelectorAll('.battle-group, .status-extra-wrapper');
    
    todosCampos.forEach(grupo => {
        let labelEl = grupo.querySelector('label');
        let nomeStatus = "";
        
        if (labelEl) { nomeStatus = labelEl.innerText.trim(); } 
        else {
            let inputNome = grupo.querySelector('.status-nome-editavel');
            if (inputNome) nomeStatus = inputNome.value.trim();
        }

        let inputValor = grupo.querySelector('.batalha-input');
        if (!nomeStatus || !inputValor) return;

        // Normaliza para comparação (remove acentos e lowercase)
        const nomeStatusNorm = removerAcentos(nomeStatus);

        let total = 0;
        
        // 1. ATRIBUTO BASE (Se existir no mapa)
        // Usa a chave original com acento se existir, ou tenta achar compatível
        let attrBase = null;
        for (const [key, val] of Object.entries(MAPA_STATUS_ATRIBUTO)) {
            if (removerAcentos(key) === nomeStatusNorm && val !== null) {
                attrBase = val;
                break;
            }
        }
        if (attrBase) {
            total += getAttrEfetivo(attrBase);
        }
        const BUFF_POR_STATUS={'precisao':'precisao','dano fisico':'danoFisico','acerto magico':'acertoMagico','dano magico':'danoMagico','defesa fisica':'defesaFisica','acerto psiquico':'acertoPsiquico','dano psiquico':'danoPsiquico','defesa psiquica':'defesaPsiquica','defesa magica':'defesaMagica','iniciativa':'iniciativa','aparo':'aparo','esquiva':'esquiva','area critica':'areaCritica','defesa real':'defesaReal','deslocamento':'deslocamento','percepcao':'percepcao','vontade':'vontade','influencia':'influencia','resistir magia':'resistirMagia'};
        if (BUFF_POR_STATUS[nomeStatusNorm]) total += somaBuffEquipado(BUFF_POR_STATUS[nomeStatusNorm]);
        if (['dano fisico','dano magico','dano psiquico'].includes(nomeStatusNorm)) total += somaBuffEquipado('dano');

        // 2. SKILLS (Passivas + Ativas com Buff Ligado)
        document.querySelectorAll('.skill-item').forEach(skill => {
            const tipo = skill.dataset.tipo; 
            const isBuffAtivo = skill.querySelector('.chk-buff-ativo')?.checked;

            if (tipo === 'P' || (tipo === 'A' && isBuffAtivo)) {
                skill.querySelectorAll('.modifier-entry').forEach(mod => {
                    const nomeModNorm = removerAcentos(mod.dataset.modName);
                    const rep = parseInt(mod.dataset.repetitions) || 0;
                    
                    if (nomeModNorm === nomeStatusNorm || nomeModNorm.includes(nomeStatusNorm)) { 
                        total += rep; 
                    }
                    if ((nomeStatusNorm === 'area critica') && nomeModNorm.includes('critico aprimorado')) {
                        total += rep;
                    }
                });
            }
        });

        // 3. ITENS EQUIPADOS (Slots)
        // Recalcula do zero a cada alteração. Se removeu o item, ele não está em 'slotAssignments' ou está vazio.
        for (const [slot, nomeItem] of Object.entries(slotAssignments)) {
            if (!nomeItem || nomeItem.includes('BLOQUEADO')) continue;
            
            const itemInv = Array.from(document.querySelectorAll('.inv-item')).find(i => i.dataset.nome === nomeItem);
            
            if (itemInv) {
                const categoria = itemInv.dataset.categoria;
                const descNorm = removerAcentos(itemInv.dataset.desc || "");
                const extra = parseInt(itemInv.dataset.extra) || 0;

                // Procura bônus explícito na descrição (ex: "Defesa Magica +2")
                const regex1 = new RegExp(`${nomeStatusNorm}\\s*\\+\\s*(\\d+)`); 
                const match1 = descNorm.match(regex1);
                
                const regex2 = new RegExp(`\\+\\s*(\\d+)\\s*${nomeStatusNorm}`); 
                const match2 = descNorm.match(regex2);

                let encontrouNaDescricao = (match1 || match2);

                // Prioridade: Valor escrito na descrição
                if (match1) total += parseInt(match1[1]);
                else if (match2) total += parseInt(match2[1]);

                // Fallback: Valor base da Armadura (dataset.extra)
                // SÓ conta se o status for DEFESA FÍSICA e o item for ARMADURA.
                // Se o status for "Defesa Mágica", ele IGNORA o extra, a menos que esteja escrito na descrição.
                // Adicionalmente: se já achou "Defesa Física +X" na descrição da própria armadura, não soma o extra para não duplicar.
                
                if (!encontrouNaDescricao && 
                    nomeStatusNorm === 'defesa fisica' && 
                    categoria === 'armadura') { 
                    total += extra; 
                }
            }
        }
        
        inputValor.value = total;
    });
}

function adicionarStatusExtra(nome = "", valor = "") {
    const container = document.getElementById('grid-status-extras');
    const div = document.createElement('div');
    div.className = 'status-extra-wrapper';
    div.innerHTML = `
        <button class="btn-remove-status" onclick="this.parentElement.remove(); salvarAutomaticamente();" title="Remover">x</button>
        <input type="text" class="status-nome-editavel" placeholder="NOME" value="${escaparHtml(nome)}" oninput="calcularStatusDerivados(); salvarAutomaticamente()">
        <input type="text" class="batalha-input" placeholder="0" value="${escaparHtml(valor)}" oninput="salvarAutomaticamente()">
    `;
    container.appendChild(div);
    salvarAutomaticamente();
    calcularStatusDerivados();
}

// --- RECURSOS ---
function calcularRecursos() { const F = getAttrEfetivo("Forca"); const R = getAttrEfetivo("Resistencia"); const E = getAttrEfetivo("Espírito"); const I = getAttrEfetivo("Inteligencia"); const C = getAttrEfetivo("Carisma"); const maxHP = Math.max(0,R * 4 + somaBuffEquipado('hpMax')); const maxST = Math.max(0,R * 2 + F + somaBuffEquipado('stMax')); const maxMP = Math.max(0,E * 2 + I + somaBuffEquipado('mpMax')); const maxPSI = Math.max(0,I * 2 + C + somaBuffEquipado('psiMax')); if (!window.recursosAtuais) { window.recursosAtuais = { hp: maxHP, st: maxST, mp: maxMP, psi: maxPSI, sobrevida: 0 }; } if (window.recursosAtuais.sobrevida === undefined) { window.recursosAtuais.sobrevida = Math.max(0, (window.recursosAtuais.hp || 0) - maxHP); window.recursosAtuais.hp = Math.min(window.recursosAtuais.hp || 0, maxHP); } window.recursosAtuais.hp = Math.max(0, Math.min(window.recursosAtuais.hp || 0, maxHP)); window.recursosAtuais.st = Math.max(0, Math.min(window.recursosAtuais.st || 0, maxST)); window.recursosAtuais.mp = Math.max(0, Math.min(window.recursosAtuais.mp || 0, maxMP)); window.recursosAtuais.psi = Math.max(0, Math.min(window.recursosAtuais.psi || 0, maxPSI)); window.recursosAtuais.sobrevida = Math.max(0, window.recursosAtuais.sobrevida || 0); document.getElementById('hp-max').innerText = maxHP; document.getElementById('st-max').innerText = maxST; document.getElementById('mp-max').innerText = maxMP; document.getElementById('psi-max').innerText = maxPSI; atualizarBarrasVisuais(maxHP, maxST, maxMP, maxPSI); }
function atualizarBarrasVisuais(maxHP, maxST, maxMP, maxPSI) { if (!window.recursosAtuais) return; let curHP = window.recursosAtuais.hp; let curST = window.recursosAtuais.st; let curMP = window.recursosAtuais.mp; let curPSI = window.recursosAtuais.psi; document.getElementById('hp-atual').innerText = curHP; document.getElementById('st-atual').innerText = curST; document.getElementById('mp-atual').innerText = curMP; document.getElementById('psi-atual').innerText = curPSI; const sobrevida = Math.max(0, window.recursosAtuais.sobrevida || 0); const dispSobrevida = document.getElementById('sobrevida-display'); if (dispSobrevida) dispSobrevida.innerText = sobrevida > 0 ? ` + ${sobrevida} Sobrevida` : ''; const totalBarra = Math.max(maxHP, curHP + sobrevida, 1); document.getElementById('hp-bar-fill').style.width = Math.min(100, Math.max(0, (curHP / totalBarra) * 100)) + '%'; const fillSobrevida = document.getElementById('sobrevida-bar-fill'); if (fillSobrevida) fillSobrevida.style.width = Math.min(100, (sobrevida / totalBarra) * 100) + '%'; document.getElementById('st-bar-fill').style.width = Math.min(100, Math.max(0, (curST / maxST) * 100)) + '%'; document.getElementById('mp-bar-fill').style.width = Math.min(100, Math.max(0, (curMP / maxMP) * 100)) + '%'; document.getElementById('psi-bar-fill').style.width = Math.min(100, Math.max(0, (curPSI / maxPSI) * 100)) + '%'; }
function alterarRecurso(tipo, multiplicador) { const inputId = `mod-${tipo}`; const inputVal = document.getElementById(inputId).value; const valorDigitado = Math.abs(parseInt(inputVal) || 0); if (valorDigitado === 0) return; if (!window.recursosAtuais) window.recursosAtuais = { hp:0, st:0, mp:0, psi:0, sobrevida:0 }; if (tipo === 'hp' && multiplicador < 0) { let dano = valorDigitado; const escudo = Math.min(window.recursosAtuais.sobrevida || 0, dano); window.recursosAtuais.sobrevida = (window.recursosAtuais.sobrevida || 0) - escudo; dano -= escudo; window.recursosAtuais.hp -= dano; } else { window.recursosAtuais[tipo] += (valorDigitado * multiplicador); } document.getElementById(inputId).value = ''; calcularRecursos(); salvarAutomaticamente(); }
function alterarSobrevida(multiplicador) { const valorDigitado = Math.abs(parseInt(document.getElementById('mod-hp').value) || 0); if (valorDigitado === 0) return; if (!window.recursosAtuais) window.recursosAtuais = { hp:0, st:0, mp:0, psi:0, sobrevida:0 }; window.recursosAtuais.sobrevida = Math.max(0, (window.recursosAtuais.sobrevida || 0) + (valorDigitado * multiplicador)); document.getElementById('mod-hp').value = ''; calcularRecursos(); salvarAutomaticamente(); }

// --- PERÍCIAS ---
function calcularCustoPericia(elemento) { const item = elemento.closest('.pericia-item'); const raridade = item.querySelector('.pericia-raridade').value; item.dataset.custo = CUSTO_RARIDADE[raridade] || 0; calcularPericias(); atualizarCarga(); salvarAutomaticamente(); }
function calcularPericias() { const nivel = window.regra.nivelAtual || 0.01; const ptsBase = Math.floor(nivel * 10); const ptsPrincipal = ptsBase; const ptsSecundaria = Math.max(0, ptsBase - 5); const ptsTerciaria = Math.max(0, ptsBase - 10); document.getElementById('pericia-principal-pts').innerText = ptsPrincipal; document.getElementById('pericia-secundaria-pts').innerText = ptsSecundaria; document.getElementById('pericia-terciaria-pts').innerText = ptsTerciaria; atualizarDisplayGastos('principal', somarGastosPericia('principal'), ptsPrincipal); atualizarDisplayGastos('secundaria', somarGastosPericia('secundaria'), ptsSecundaria); atualizarDisplayGastos('terciaria', somarGastosPericia('terciaria'), ptsTerciaria); }
function somarGastosPericia(cat) { const container = document.getElementById(`pericias-${cat}`); let total = 0; if (container) container.querySelectorAll('.pericia-item').forEach(item => total += parseInt(item.dataset.custo) || 0); return total; }
function atualizarDisplayGastos(cat, gastos, limite) { const display = document.getElementById(`pericia-${cat}-gastos`); if (display) { display.innerText = gastos; display.style.color = (gastos > limite) ? 'var(--cor-perigo)' : 'var(--cor-sucesso)'; } }
function criarPericiaElement(categoria, dados) { const item = document.createElement('div'); item.className = 'pericia-item'; item.dataset.categoria = categoria; item.dataset.custo = dados.custo || CUSTO_RARIDADE[dados.raridade] || 1; const raridade = Object.keys(CUSTO_RARIDADE).find(r => removerAcentos(r) === removerAcentos(dados.raridade || '')) || 'Comum'; const raridadeOptions = Object.keys(CUSTO_RARIDADE).map(r => `<option value="${r}" ${r === raridade ? 'selected' : ''}>${r}</option>`).join(''); item.innerHTML = ` <input type="text" class="pericia-nome" value="${escaparHtml(dados.nome || 'Nova Perícia')}" placeholder="Nome"> <select class="pericia-raridade" onchange="calcularCustoPericia(this)">${raridadeOptions}</select> <button onclick="removerPericia(this)" class="remover-pericia-btn">X</button> `; item.querySelector('.pericia-nome').addEventListener('input', () => { calcularPericias(); atualizarCarga(); salvarAutomaticamente(); }); item.querySelector('.pericia-raridade').addEventListener('change', () => { atualizarCarga(); salvarAutomaticamente(); }); return item; }
function adicionarPericia(cat) { const container = document.getElementById(`pericias-${cat}`); const item = criarPericiaElement(cat, { nome: 'Nova Perícia', raridade: 'Comum' }); container.appendChild(item); calcularCustoPericia(item.querySelector('.pericia-raridade')); salvarAutomaticamente(); }
function removerPericia(btn) { btn.closest('.pericia-item').remove(); calcularPericias(); atualizarCarga(); salvarAutomaticamente(); }

// --- SKILLS ---
function mudarAbaSkills(aba) { currentSkillTab = aba; document.querySelectorAll('.skill-tab-btn').forEach(btn => { if(btn.id === `tab-btn-${aba}`) btn.classList.add('active'); else btn.classList.remove('active'); }); organizarSkillsVisualmente(); }
function mudarSubAba(tipo) { currentSkillType = tipo; document.querySelectorAll('.sub-tab-btn').forEach(btn => { if((tipo === 'A' && btn.innerText === 'Ativas') || (tipo === 'P' && btn.innerText === 'Passivas')) { btn.classList.add('active'); } else { btn.classList.remove('active'); } }); organizarSkillsVisualmente(); }
function organizarSkillsVisualmente() {
    const containerVisualizacao = document.getElementById('container-visualizacao');
    const containerStorage = document.getElementById('skills-storage');
    if (!containerVisualizacao) return;
    if (containerStorage) containerStorage.innerHTML = '';
    // Todas as skills moram num container só, na ordem fixa salva.
    // Trocar de aba só mostra/esconde: nenhum nó muda de lugar, então
    // salvar depois de navegar não embaralha a ordem nem os efeitos.
    const todasSkills = skillsOrdenadas();
    const ordemAtual = Array.from(containerVisualizacao.querySelectorAll(':scope > .skill-item'));
    if (ordemAtual.length !== todasSkills.length || ordemAtual.some((item,i)=>item!==todasSkills[i])) {
        todasSkills.forEach(item => containerVisualizacao.appendChild(item));
    }
    const displayCounter = document.getElementById('skill-rarity-counters');
    let raridadeCount = {}; let visiveis = 0;
    todasSkills.forEach(item => {
        const recurso = item.dataset.recurso; const tipo = item.dataset.tipo;
        const raridade = item.dataset.raridade || 'Comum';
        if (recurso === currentSkillTab) { if (!raridadeCount[raridade]) raridadeCount[raridade] = 0; raridadeCount[raridade]++; }
        const mostrar = (recurso === currentSkillTab) && (tipo === currentSkillType);
        item.hidden = !mostrar;
        item.style.display = mostrar ? '' : 'none';
        if (mostrar) visiveis++;
    });
    if (!displayCounter) return;
    displayCounter.innerHTML = '';
    const raridadesEncontradas = Object.keys(raridadeCount);
    if (raridadesEncontradas.length === 0) {
        const dica = todasSkills.length
            ? ` Há ${todasSkills.length} em outro recurso — troque a aba ST/MP/PSI acima.`
            : '';
        displayCounter.innerHTML = `<span style="color:#666;">Nenhuma habilidade neste recurso.${dica}</span>`;
    } else {
        raridadesEncontradas.forEach(rar => { displayCounter.innerHTML += `<span class="rarity-tag" style="background-color:${CORES_TEXTO_RARIDADE[rar]}; color:#fff; padding:2px 5px; border-radius:3px; margin-right:5px;">${rar}: ${raridadeCount[rar]}</span>`; });
        if (visiveis === 0) displayCounter.innerHTML += `<span style="color:#666;"> Nenhuma ${currentSkillType === 'A' ? 'ativa' : 'passiva'} aqui — veja a sub-aba ${currentSkillType === 'A' ? 'Passivas' : 'Ativas'}.</span>`;
    }
}
function toggleSkill(btn) { editarSkill(btn); }

// SKILL ELEMENT — caixa compacta (pronta) + painel didático só ao criar/editar
function criarSkillElement(dados) {
    const item = document.createElement('div'); item.className = 'skill-item';
    const raridade = dados.raridade || 'Comum'; const tipo = dados.tipo || currentSkillType; const custoRecurso = dados.custoRecurso || currentSkillTab;
    item.dataset.skillId = dados.id || novoIdSkill(); item.dataset.ordem = Number.isFinite(parseFloat(dados.ordem)) ? parseFloat(dados.ordem) : 0; item.dataset.ordemFavorita = Number.isFinite(parseFloat(dados.ordemFavorita)) ? parseFloat(dados.ordemFavorita) : ''; item.dataset.recurso = custoRecurso; item.dataset.tipo = tipo; item.dataset.custo = dados.custo || 0; item.dataset.raridade = raridade; item.dataset.fixada = dados.fixada ? '1' : ''; if (dados.fixada) item.classList.add('fixada');
    const funcoesSkill = funcoesSkillValidas(dados.funcoes);
    item.dataset.funcoes = JSON.stringify(funcoesSkill);
    const descricaoTecnica = dados.descricaoTecnica || '';
    const migracaoDados = migrarDadosManuaisSkill(dados);
    const dadosDanoSkill = migracaoDados.dadosDano;
    item.dataset.dadosDanoLegado = dadosDanoSkill;
    // Migração: texto da antiga descrição poética vira a descrição da
    // habilidade; skill antiga só com descricao mantém o texto nela.
    const descricaoHabilidade = descricaoHabilidadeSalva(dados);
    const isBuffAtivo = dados.isBuffAtivo ? 'checked' : '';
    const raridadeOptions = Object.keys(CUSTO_BASE_SKILL_ATIVA).map(r => `<option value="${r}" ${r === raridade ? 'selected' : ''}>${r} — ${CUSTO_BASE_SKILL_ATIVA[r]} UPs</option>`).join('');
    const buffHtml = (tipo === 'A') ? `<label class="skill-buff-label" title="Buff ativo: os bônus desta skill somam nas defesas"><input type="checkbox" class="chk-buff-ativo" ${isBuffAtivo} disabled onchange="calcularStatusDerivados(); salvarAutomaticamente()"> Buff</label>` : '';
    const tipoTexto = tipo === 'P' ? 'Passiva' : 'Ativa';
    item.innerHTML = `
    <div class="skill-header-row">
      <div class="skill-nome-wrap">${buffHtml}
        <input type="text" class="skill-nome skill-input-text" value="${escaparHtml(dados.nome || 'Nova Skill')}" placeholder="Nome da habilidade" readonly
          data-tippy-content="${escaparHtml(descricaoTecnica || 'Sem descrição')}"
          oninput="this.dataset.tippyContent = this.closest('.skill-item').querySelector('.skill-descricao').value; handleSkillChange(this)">
        <span class="skill-funcoes-alvo">${iconeFuncaoSkillHtml(funcoesSkill)}</span>
      </div>
      <div class="skill-header-info">
        <span class="header-rarity-display" style="color:${CORES_TEXTO_RARIDADE[raridade]}">${raridade}</span>
        <span class="skill-tipo-chip">${tipoTexto} · ${custoRecurso}</span>
        <div class="header-cost-box"><span class="header-cost-label">Custo:</span> <span class="header-cost-val">0.0</span></div>
        <button type="button" class="btn-editar-skill" onclick="editarSkill(this)">Editar</button>
        <button type="button" class="btn-fixar-skill" onclick="alternarFixarSkill(this)" aria-pressed="${dados.fixada ? 'true' : 'false'}" title="${dados.fixada ? 'Desafixar do Combate' : 'Fixar no Combate'}" aria-label="${dados.fixada ? 'Desafixar do Combate' : 'Fixar no Combate'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5l6 6-2.2.7-3.4 3.4.6 4.4-2 2-3.2-5.6-5.1 5.1-1.4-1.4 5.1-5.1-5.6-3.2 2-2 4.4.6 3.4-3.4.7-2.2z"/></svg></button>
        <button type="button" onclick="removerSkill(this)" class="remover-skill-btn" title="Remover habilidade" aria-label="Remover habilidade ${escaparHtml(dados.nome || 'Nova Skill')}">✕</button>
      </div>
    </div>
    <div class="skill-resumo"></div>
    <div class="skill-edicao" hidden>
      <div class="skill-edicao-topo">
        <strong class="skill-edicao-titulo">Editando habilidade</strong>
        <span class="skill-edicao-dica">Monte nos passos abaixo e toque em Feito para voltar à caixa.</span>
      </div>
      <section class="skill-passo">
        <h4><span class="skill-passo-num">1</span> Nome, raridade e tipo</h4>
        <p class="skill-passo-ajuda">O nome fica no topo da caixa. A raridade define quantos UPs você tem para distribuir: <strong>Comum 10 · Incomum 15 · Raro 20 · Rarissima 25 · Epico 30 · Lendario 35 · Mitico 40</strong>${tipo === 'P' ? ' (passiva: metade, arredondando para cima)' : ''}. O saldo aparece no passo 2. Tipo e recurso vêm da aba onde a skill foi criada: <strong>${tipoTexto} · ${custoRecurso}</strong>.</p>
        <div class="skill-main-content">
          <div class="skill-controls-row">
            <div style="flex:1; margin-right:10px;"><label>Raridade e saldo de UPs — raridade (UPs que ela dá):</label>
              <select class="skill-raridade-select" onchange="handleSkillChange(this)" style="width:100%;">${raridadeOptions}</select>
            </div>
            <div class="skill-cost-detail"><label>Limite:</label> <span class="skill-limite-display">0.0</span> <span style="margin:0 5px;">|</span> <label>Total:</label>
              <input type="number" class="skill-custo-input skill-input-num" value="${parseFloat(item.dataset.custo).toFixed(1)}" min="0" readonly>
            </div>
            <span class="skill-gasto-display" style="display:none;">0.0</span>
          </div>
          <div class="skill-funcoes-seletor">
            <span class="skill-funcoes-rotulo">Funções da habilidade (pode marcar mais de uma):</span>
            <div class="skill-funcoes-botoes">${FUNCOES_SKILL.map(f=>`<button type="button" class="funcao-btn${funcoesSkill.includes(f.id)?' ativa':''}" data-funcao="${f.id}" aria-pressed="${funcoesSkill.includes(f.id)?'true':'false'}" onclick="alternarFuncaoSkill(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${f.svg}</svg>${f.rotulo}</button>`).join('')}</div>
          </div>
        </div>
      </section>
      <section class="skill-passo">
        <h4><span class="skill-passo-num">2</span> Modificadores — distribua os UPs</h4>
        <p class="skill-passo-ajuda">Toque em <strong>+ Efeito</strong> e escolha nas divisões. O <strong>?</strong> explica por que um item está naquela categoria e a diferença para o igual em outra divisão. Toda habilidade tem <strong>alcance base de 1 espaço</strong>. Nerfs não somam no custo: aumentam o limite, até <strong>50% dos UPs normais</strong> da raridade. Itens marcados <strong>mecânica especial</strong> não entram na conta automática — conferir com o mestre.</p>
        <div class="skill-medidor" aria-live="polite"></div>
        <div class="skill-modificadores-container">
          <div class="skill-mods-cabecalho"><label>Modificadores escolhidos:</label>
            <button type="button" onclick="adicionarModificador(this)" class="adicionar-mod-btn">+ Efeito</button>
          </div>
          <div class="modifier-list"></div>
          <p class="skill-mods-vazio">Nenhum modificador ainda. Toque em + Efeito para começar.</p>
        </div>
      </section>
      <section class="skill-passo">
        <h4><span class="skill-passo-num">3</span> Descrição</h4>
        <label class="skill-desc-rotulo">Efeito técnico
          <textarea class="skill-descricao skill-descricao-tecnica" placeholder="O que a habilidade faz na regra: dano, alcance, condição..." oninput="handleSkillChange(this)">${escaparHtml(descricaoTecnica)}</textarea>
        </label>
        <label class="skill-desc-rotulo">Descrição da habilidade <span class="skill-desc-dica">(aparece no registro da arena ao usar)</span>
          <textarea class="skill-descricao-habilidade" placeholder="Descreva a habilidade: a frase que a mesa lê quando ela é usada..." oninput="handleSkillChange(this)">${escaparHtml(descricaoHabilidade)}</textarea>
        </label>
      </section>
      <div class="skill-edicao-rodape">
        <p class="skill-feito-aviso" hidden></p>
        <button type="button" class="btn-feito-skill" onclick="fecharEdicaoSkill(this)">Feito</button>
      </div>
    </div>`;
    const modListContainer = item.querySelector('.modifier-list');
    if (migracaoDados.modificadores) { migracaoDados.modificadores.forEach(modData => { modListContainer.appendChild(criarModificadorEntryHTML({ key: modData.categoria, nome: modData.nome, rep: modData.rep, baseCost: modData.baseCost, modo: modData.modo, categoriaResolvida: modData.categoriaResolvida, nomeResolvido: modData.nomeResolvido })); }); }
    if (typeof tippy !== 'undefined') tippy(item.querySelector('.skill-nome'), { theme: 'translucent', animation: 'scale', placement: 'top' });
    setTimeout(() => { calcularCustoSkill(item); calcularSkills(); }, 0);
    return item;
}
// Resumo legível da caixa pronta (sem seletor aberto)
function atualizarResumoSkill(item, upsOcupados, limit, finalCost) {
    const resumo = item.querySelector('.skill-resumo'); if (!resumo) return;
    if (upsOcupados === undefined) { upsOcupados = parseFloat(item.dataset.upsOcupados) || 0; limit = parseFloat(item.dataset.limite) || 0; finalCost = parseFloat(item.dataset.custo) || 0; }
    const desc = item.querySelector('.skill-descricao')?.value || '';
    const descricaoHabilidade = item.querySelector('.skill-descricao-habilidade')?.value || '';
    const dadosDanoResumo = item.dataset.dadosDanoLegado || '';
    const mods = [...item.querySelectorAll('.modifier-entry')];
    const chips = mods.map(e => {
        const nome = e.dataset.modName, rep = parseInt(e.dataset.repetitions) || 1;
        const nomeResolvido = e.dataset.nomeResolvido || nome; const especial = e.dataset.baseCost === '' && !ehDuracaoBuff(nomeResolvido);
        const base = especial ? 0 : (parseFloat(e.dataset.baseCost) || 0);
        const nerf = e.dataset.category === 'Efeitos Adversos (Nerfs)';
        const rotulo = especial ? 'mecânica especial' : nerf ? `+${fmtCustoMod(base * rep)} no limite` : `${fmtCustoMod(nome === 'Redução de custo' ? 2 * rep : custoTotalModificador(nomeResolvido, base, rep))} UP`;
        const etiqueta = e.dataset.legado === '1' ? ' <span class="mod-etiqueta etiqueta-legado">legado — fora da lista atual</span>' : (e.dataset.sinonimo === '1' ? ' <span class="mod-etiqueta etiqueta-legado">nome antigo preservado</span>' : '');
        const conversao = ehPontosDanoCura(nomeResolvido, e.dataset.categoriaResolvida || e.dataset.category)
          ? ' · ' + textoConversaoPontos(nomeResolvido, rep, e.dataset.modoPontos || 'fixo', e.dataset.categoriaResolvida || e.dataset.category) : '';
        return `<span class="skill-resumo-chip${nerf ? ' chip-nerf' : ''}${especial ? ' chip-especial' : ''}" title="${escaparHtml(e.dataset.category)}">${escaparHtml(rotuloModificador(e.dataset.categoriaResolvida || e.dataset.category, nomeResolvido))}${ehDuracaoBuff(nome) ? ' · ' + rep + (rep===1?' turno':' turnos') : (rep > 1 ? ' x' + rep : '')}${escaparHtml(conversao)} <em>${rotulo}</em>${etiqueta}</span>`;
    }).join('');
    const acima = upsOcupados > limit;
    const bonusNerfs = parseFloat(item.dataset.bonusNerfs) || 0;
    const tetoNerfs = parseFloat(item.dataset.tetoNerfs);
    const nerfAcima = !isNaN(tetoNerfs) && bonusNerfs > tetoNerfs;
    resumo.innerHTML = `
      ${desc ? `<p class="skill-resumo-desc"><span class="skill-resumo-desc-rotulo">Efeito técnico:</span> ${escaparHtml(desc)}</p>` : ''}
      ${dadosDanoResumo ? `<p class="skill-resumo-desc"><span class="skill-resumo-desc-rotulo">Dados legados preservados:</span> ${escaparHtml(dadosDanoResumo)}</p>` : ''}
      ${descricaoHabilidade ? `<p class="skill-resumo-descricao">“${escaparHtml(descricaoHabilidade)}”</p>` : ''}
      <div class="skill-resumo-mods">${chips || '<span class="skill-resumo-sem">Sem modificadores — toque em Editar para montar.</span>'}</div>
      <div class="skill-resumo-meta">${escaparHtml(item.querySelector('.skill-raridade-select')?.value || '')} dá <strong>${fmtCustoMod(CUSTO_BASE_SKILL_ATIVA[item.querySelector('.skill-raridade-select')?.value] || 0)} UPs</strong> · Usados <strong>${fmtCustoMod(upsOcupados)}/${fmtCustoMod(limit)}</strong> · ${limit - upsOcupados < 0 ? `<span class="skill-resumo-alerta">Saldo: excesso de ${fmtCustoMod(upsOcupados - limit)} UPs</span>` : `Saldo: restam <strong>${fmtCustoMod(limit - upsOcupados)} UPs</strong>`} · Custo final <strong>${fmtCustoMod(finalCost)} ${escaparHtml(item.dataset.recurso || '')}</strong>
      ${acima ? `<span class="skill-resumo-alerta">Acima do limite em ${fmtCustoMod(upsOcupados - limit)} UP</span>` : ''}
      ${nerfAcima ? `<span class="skill-resumo-alerta">Nerfs acima do teto de 50% (${fmtCustoMod(bonusNerfs)}/${fmtCustoMod(tetoNerfs)})</span>` : ''}</div>`;
    const vazio = item.querySelector('.skill-mods-vazio'); if (vazio) vazio.hidden = mods.length > 0;
}
function atualizarMedidorSkill(item, upsOcupados, limit, finalCost, limiteBase, bonusNerfs) {
    const medidor = item.querySelector('.skill-medidor'); if (!medidor) return;
    const restantes = limit - upsOcupados;
    const pct = limit > 0 ? Math.min(100, (upsOcupados / limit) * 100) : (upsOcupados > 0 ? 100 : 0);
    const raridade = item.querySelector('.skill-raridade-select')?.value || '';
    const tetoNerfs = limiteBase / 2;
    const cabeNerf = Math.max(0, tetoNerfs - bonusNerfs);
    const nerfAcima = bonusNerfs > tetoNerfs;
    const baseRaridade = CUSTO_BASE_SKILL_ATIVA[raridade] || 0;
    medidor.innerHTML = `
      <div class="skill-medidor-titulo">Raridade e saldo de UPs</div>
      <div class="skill-medidor-conta"><strong>${escaparHtml(raridade)} dá ${fmtCustoMod(baseRaridade)} UPs</strong>${item.dataset.tipo === 'P' ? ` · passiva: metade de ${fmtCustoMod(baseRaridade)} arredondando para cima = <strong>${fmtCustoMod(limiteBase)} UPs</strong>` : ''}${bonusNerfs ? ` + ${fmtCustoMod(bonusNerfs)} de nerfs` : ''} = limite de <strong>${fmtCustoMod(limit)} UPs</strong></div>
      <div class="skill-medidor-numeros">
        <span>Usados <strong>${fmtCustoMod(upsOcupados)} UPs</strong></span>
        <span class="${restantes < 0 ? 'medidor-estourou' : 'medidor-resta'}">${restantes < 0 ? 'Saldo: excesso de ' + fmtCustoMod(-restantes) + ' UPs' : restantes === 0 ? 'Saldo: 0 UPs (no limite)' : 'Saldo: restam ' + fmtCustoMod(restantes) + ' UPs'}</span>
        <span>Custo final <strong>${fmtCustoMod(finalCost)} ${escaparHtml(item.dataset.recurso || '')}</strong></span>
      </div>
      <div class="skill-medidor-barra"><span class="${restantes < 0 ? 'barra-estourou' : ''}" style="width:${pct}%"></span></div>
      <p class="skill-medidor-nerfs ${nerfAcima ? 'medidor-estourou' : ''}">Nerfs: <strong>${fmtCustoMod(bonusNerfs)}/${fmtCustoMod(tetoNerfs)} UPs</strong> (teto de 50% dos UPs normais)${nerfAcima ? ' — acima do teto em ' + fmtCustoMod(bonusNerfs - tetoNerfs) + ' UP, nada foi apagado' : ' — ainda cabem ' + fmtCustoMod(cabeNerf) + ' UPs de nerf'}.</p>`;
}
function editarSkill(btn) {
    const item = btn.closest('.skill-item'); if (!item) return;
    document.querySelectorAll('.skill-item.editando-skill').forEach(outra => { if (outra !== item) fecharEdicaoSkill(outra, true); });
    item.classList.add('editando-skill'); item.classList.remove('collapsed');
    item.querySelector('.skill-edicao').hidden = false;
    item.querySelector('.skill-edicao-titulo').textContent = item._criandoSkill ? 'Criando habilidade' : 'Editando habilidade';
    item.querySelector('.skill-nome').readOnly = false;
    const buff = item.querySelector('.chk-buff-ativo'); if (buff) buff.disabled = false;
    calcularCustoSkill(item);
    item.scrollIntoView({ block: 'nearest' });
    const nome = item.querySelector('.skill-nome');
    if (window.innerWidth > 820) { nome.focus(); if (item._criandoSkill) nome.select(); }
}
function fecharEdicaoSkill(btn, silencioso) {
    const item = btn.closest ? btn.closest('.skill-item') : btn; if (!item) return;
    const upsOcupados = parseFloat(item.dataset.upsOcupados) || 0;
    const limit = parseFloat(item.dataset.limite) || 0;
    const aviso = item.querySelector('.skill-feito-aviso');
    const bonusNerfs = parseFloat(item.dataset.bonusNerfs) || 0;
    const tetoNerfs = parseFloat(item.dataset.tetoNerfs);
    const problemas = [];
    if (upsOcupados > limit) problemas.push(`está ${fmtCustoMod(upsOcupados - limit)} UP acima do limite (${fmtCustoMod(upsOcupados)}/${fmtCustoMod(limit)})`);
    if (!isNaN(tetoNerfs) && bonusNerfs > tetoNerfs) problemas.push(`tem nerfs acima do teto de 50% (${fmtCustoMod(bonusNerfs)}/${fmtCustoMod(tetoNerfs)})`);
    if (!silencioso && problemas.length && item.dataset.confirmarFeito !== '1') {
        item.dataset.confirmarFeito = '1';
        if (aviso) { aviso.hidden = false; aviso.textContent = `Esta skill ${problemas.join(' e ')}. Nada foi apagado: ajuste os modificadores ou toque em Feito de novo para fechar assim mesmo.`; }
        return;
    }
    item.dataset.confirmarFeito = '';
    if (aviso) aviso.hidden = true;
    item._criandoSkill = false;
    item.classList.remove('editando-skill');
    item.querySelector('.skill-edicao').hidden = true;
    const seletor = item.querySelector('.mod-seletor'); if (seletor) seletor.hidden = true;
    item.querySelector('.skill-nome').readOnly = true;
    const buff = item.querySelector('.chk-buff-ativo'); if (buff) buff.disabled = true;
    calcularCustoSkill(item); calcularSkills(); calcularStatusDerivados(); salvarAutomaticamente();
    if (window.atualizarHabilidadesFixadas) atualizarHabilidadesFixadas();
    if (!silencioso) { const editar = item.querySelector('.btn-editar-skill'); if (editar) editar.focus(); }
}
// --- Organização dos modificadores: divisões e explicações da lista de regras ---
function modTituloCategoria(categoria){ return categoria; }
/* Mesmo nome em categorias diferentes = papéis diferentes. O rótulo mostra
   o papel sem trocar o nome interno salvo (a regra continua a mesma). */
function rotuloModificador(categoria, nome){
  const cat = String(categoria || '');
  if (nome === 'Dano'){
    if (cat === 'Efeitos Imediatos') return 'Dano do golpe (agora)';
    if (cat === 'Buff/Debuff — Aprimoramento') return 'Dano do buff (temporário)';
    if (cat === 'Habilidades Passivas') return 'Dano passivo (sempre ativo)';
  }
  if (nome === 'Deslocamento'){
    if (cat === 'Efeitos Imediatos') return 'Deslocamento (mover agora)';
    if (cat === 'Buff/Debuff — Aprimoramento') return 'Deslocamento do buff (temporário)';
  }
  if (nome === 'Atraso'){
    if (cat === 'Status Negativos') return 'Atraso (turno do alvo)';
    if (cat === 'Efeitos Adversos (Nerfs)') return 'Atraso (efeito da própria skill)';
  }
  if (cat === 'Buff/Debuff — Aprimoramento' &&
      ['Precisão','Influência','Esquiva','Aparo','Proteção','Defesa'].includes(nome))
    return nome + ' do buff (temporário)';
  if (cat === 'Habilidades Passivas' &&
      ['Precisão','Influência','Esquiva','Aparo','Proteção','Defesa'].includes(nome))
    return nome + ' passivo (sempre ativo)';
  return nome;
}
function modAjudaItem(categoria, nome, categoriaResolvida, nomeResolvido){
  const item = modAcharItem(categoriaResolvida || categoria, nomeResolvido || nome);
  if (!item) return 'Modificador legado, fora da lista atual de regras. Continua valendo pelo custo salvo; para trocar, use Trocar e escolha um item da lista.';
  let texto = ((nomeResolvido && nomeResolvido !== nome) ? 'Nome antigo preservado; na lista atual equivale a ' + nomeResolvido + '. ' : '') + item.ajuda;
  const outras = MOD_CATALOGO.filter(c => c.categoria !== categoria && c.itens.some(i => i.nome === nome)).map(c => c.categoria);
  if (outras.length) texto += ` Também existe em: ${outras.join(', ')} — aqui está em ${categoria} pelo papel descrito acima.`;
  if (item.especial) texto += ' Mecânica especial — conferir com o mestre.';
  if (item.custo === null && !item.duracaoBuff) texto += ' Sem custo automático na conta de UPs.';
  return texto;
}
function criarModificadorEntryHTML(modEntryData = {}) {
  const resolvido = resolverModificador(modEntryData.key || 'Alcances Básicos', modEntryData.nome || 'Toque', modEntryData.baseCost);
  const modKey = resolvido.categoria, modNome = resolvido.nome, item = resolvido.item;
  let rep = parseInt(modEntryData.rep) || 1;
  if (item && item.fixo) rep = 1;
  if (item && item.maxRep) rep = Math.min(item.maxRep, Math.max(1, rep));
  const especial = !!(item && item.custo === null && !item.duracaoBuff);
  const baseCost = item ? item.custo : resolvido.custoSalvo;
  const entry = document.createElement('div'); entry.className = 'modifier-entry';
  entry.dataset.category = modKey; entry.dataset.modName = modNome; entry.dataset.repetitions = rep;
  entry.dataset.baseCost = especial ? '' : (item && item.duracaoBuff ? custoDuracaoBuff(rep) : baseCost);
  entry.dataset.legado = resolvido.legado ? '1' : ''; entry.dataset.sinonimo = resolvido.sinonimo ? '1' : ''; entry.dataset.categoriaResolvida = resolvido.categoriaResolvida; entry.dataset.nomeResolvido = resolvido.nomeResolvido;
  entry.dataset.especial = (item && item.especial) ? '1' : '';
  const pontosDanoCura = ehPontosDanoCura(resolvido.nomeResolvido, resolvido.categoriaResolvida);
  const modoPontos = modEntryData.modo === 'dados' ? 'dados' : 'fixo';
  if (pontosDanoCura) entry.dataset.modoPontos = modoPontos;
  const custoLabel = resolvido.legado ? fmtCustoMod(baseCost) + ' UP/rep (salvo)' : modCustoLabel(item);
  const etiquetas = (resolvido.legado ? '<span class="mod-etiqueta etiqueta-legado">legado — fora da lista atual</span>' : (resolvido.sinonimo ? '<span class="mod-etiqueta etiqueta-legado">nome antigo preservado</span>' : ''))
    + ((item && item.especial) ? '<span class="mod-etiqueta etiqueta-especial">mecânica especial — conferir com mestre</span>' : '');
  const totalLabel = especial ? 'especial' : custoTotalModificador(modNome, baseCost, rep).toFixed(1);
  entry.innerHTML = `
    <span class="mod-entry-info"><span class="mod-entry-categoria">${escaparHtml(modKey)}</span>
    <span class="mod-entry-nome">${escaparHtml(rotuloModificador(resolvido.categoriaResolvida, resolvido.nomeResolvido))} <span class="mod-entry-custo">${escaparHtml(custoLabel)}</span></span>${etiquetas}</span>
    <button type="button" class="mod-ajuda-btn" aria-expanded="false" aria-label="Por que ${escaparHtml(rotuloModificador(resolvido.categoriaResolvida, resolvido.nomeResolvido))} está nesta categoria?" onclick="alternarAjudaModificador(this)">?</button>
    <button type="button" class="mod-trocar-btn" onclick="abrirSeletorModificadores(this,true)">Trocar</button>
    <div class="skill-mod-group"><label>${item && item.duracaoBuff ? 'turnos' : 'x'}</label><input type="number" class="skill-input-num mod-repetitions-input" value="${rep}" min="1" ${item && item.fixo ? 'max="1"' : (item && item.maxRep ? 'max="'+item.maxRep+'"' : '')} oninput="handleModifierChange(this)" aria-label="${item && item.duracaoBuff ? 'Turnos de duração' : 'Repetições'}"></div>
    <div class="skill-mod-group mod-ups-group"><label>UPs:</label><span class="skill-input-num mod-total-cost">${totalLabel}</span></div>
    <button type="button" onclick="removerModificador(this)" class="remover-modificador-btn" aria-label="Remover modificador">X</button>
    ${item && item.duracaoBuff ? '<div class="duracao-escala" aria-live="polite">'+escalaDuracaoBuffHtml(rep)+'</div>' : ''}
    ${pontosDanoCura ? '<div class="pontos-modo" role="group" aria-label="Receber '+escaparHtml(rotuloModificador(resolvido.categoriaResolvida, resolvido.nomeResolvido))+' fixo ou em dados">' +
      '<button type="button" class="pontos-modo-btn'+(modoPontos==='fixo'?' ativa':'')+'" data-modo-pontos="fixo" aria-pressed="'+(modoPontos==='fixo')+'" onclick="alternarModoPontos(this)">Fixo</button>' +
      '<button type="button" class="pontos-modo-btn'+(modoPontos==='dados'?' ativa':'')+'" data-modo-pontos="dados" aria-pressed="'+(modoPontos==='dados')+'" onclick="alternarModoPontos(this)">Dados</button>' +
      '<span class="pontos-conversao" aria-live="polite">'+escaparHtml(textoConversaoPontos(resolvido.nomeResolvido, rep, modoPontos, resolvido.categoriaResolvida))+'</span></div>' : ''}
    <p class="mod-ajuda-texto" hidden>${escaparHtml(modAjudaItem(modKey, modNome, resolvido.categoriaResolvida, resolvido.nomeResolvido))}</p>`;
  return entry;
}
function alternarAjudaModificador(btn){
  const alvo = btn.parentElement.querySelector(':scope > .mod-ajuda-texto') || btn.closest('.mod-secao')?.querySelector('.mod-ajuda-texto');
  if(!alvo) return;
  alvo.hidden = !alvo.hidden;
  btn.setAttribute('aria-expanded', String(!alvo.hidden));
}
// Sinônimos de busca do seletor: quem procura "Cura" quer também
// Regeneração/Panaceia/Triagem (o nome nem sempre diz "cura").
function sinonimosBuscaModificador(mod){
  const texto = (mod.nome + ' ' + (mod.ajuda || '')).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let sinonimos = '';
  if (/regenera|cura|panaceia|triagem|assepsia|recupera \d+ hp/.test(texto))
    sinonimos += ' cura curar regeneracao heal';
  return sinonimos;
}
function abrirSeletorModificadores(btn, substituir){
  const container = btn.closest('.skill-modificadores-container');
  const entryAlvo = substituir ? btn.closest('.modifier-entry') : null;
  let painel = container.querySelector('.mod-seletor');
  if(painel && painel.dataset.alvo === (entryAlvo ? 'trocar' : 'novo') && !painel.hidden){ painel.hidden = true; return; }
  if(!painel){ painel = document.createElement('div'); painel.className = 'mod-seletor'; container.appendChild(painel); }
  painel.dataset.alvo = entryAlvo ? 'trocar' : 'novo';
  painel._entryAlvo = entryAlvo;
  const secoes = MOD_CATALOGO.map((sec, idx) => {
    const itens = sec.itens.map(mod => `<span class="mod-item-linha" data-busca="${escaparHtml((mod.nome+' '+rotuloModificador(sec.categoria, mod.nome)+' '+sec.categoria+' '+(mod.ajuda||'')+sinonimosBuscaModificador(mod)).toLowerCase())}">
        <button type="button" class="mod-item-btn" data-categoria="${escaparHtml(sec.categoria)}" data-nome="${escaparHtml(mod.nome)}" onclick="escolherModificador(this)"><span>${escaparHtml(rotuloModificador(sec.categoria, mod.nome))}${mod.especial ? ' <span class="mod-etiqueta etiqueta-especial">especial</span>' : ''}</span><span class="mod-item-custo">${escaparHtml(modCustoLabel(mod))}</span></button>
        <button type="button" class="mod-ajuda-btn" aria-expanded="false" aria-label="Por que ${escaparHtml(rotuloModificador(sec.categoria, mod.nome))} está em ${escaparHtml(sec.categoria)}?" onclick="alternarAjudaItem(this)">?</button><span class="mod-ajuda-texto" hidden>${escaparHtml(modAjudaItem(sec.categoria, mod.nome))}</span>
      </span>`).join('');
    return `<section class="mod-secao" data-categoria="${escaparHtml(sec.categoria)}">
      <div class="mod-secao-cabecalho">
        <button type="button" class="mod-secao-toggle" aria-expanded="${idx===0}" onclick="alternarSecaoModificadores(this)"><span>${escaparHtml(sec.categoria)}</span><span class="mod-secao-original">${sec.itens.length} itens</span></button>
        <button type="button" class="mod-ajuda-btn" aria-expanded="false" aria-label="O que entra em ${escaparHtml(sec.categoria)}?" onclick="alternarAjudaModificador(this)">?</button>
      </div>
      <p class="mod-ajuda-texto" hidden>${escaparHtml(sec.ajuda)}</p>
      <div class="mod-secao-itens" ${idx===0?'':'hidden'}>${itens}</div>
    </section>`;
  }).join('');
  painel.innerHTML = `
    <div class="mod-seletor-topo">
      <strong>${entryAlvo ? 'Trocar modificador' : 'Adicionar modificador'}</strong>
      <button type="button" class="mod-seletor-fechar" aria-label="Fechar seletor" onclick="this.closest('.mod-seletor').hidden=true">X</button>
    </div>
    <input type="search" class="mod-busca" placeholder="Buscar modificador..." aria-label="Buscar modificador" oninput="filtrarModificadores(this)">
    <p class="mod-seletor-dica">Divisões, custos e unidades da lista de regras atual. Alcance base de toda habilidade: 1 espaço. Nome repetido muda de papel pela categoria: Dano do golpe é agora, Dano do buff é temporário e Dano passivo vale sempre. O ? explica cada categoria e item; <strong>especial</strong> = mecânica especial, conferir com o mestre.</p>
    ${secoes}`;
  painel.hidden = false;
  const busca = painel.querySelector('.mod-busca');
  if(busca && window.innerWidth > 820) busca.focus();
  painel.scrollIntoView({block:'nearest'});
}
function alternarSecaoModificadores(btn){
  const itens = btn.closest('.mod-secao').querySelector('.mod-secao-itens');
  itens.hidden = !itens.hidden;
  btn.setAttribute('aria-expanded', String(!itens.hidden));
}
function alternarAjudaItem(btn){
  const alvo = btn.parentElement.querySelector(':scope > .mod-ajuda-texto');
  if(!alvo) return;
  alvo.hidden = !alvo.hidden;
  btn.setAttribute('aria-expanded', String(!alvo.hidden));
}
function filtrarModificadores(input){
  const termo = input.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  input.closest('.mod-seletor').querySelectorAll('.mod-secao').forEach(secao => {
    let visiveis = 0;
    secao.querySelectorAll('.mod-item-linha').forEach(linha => {
      const texto = linha.dataset.busca.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      const mostrar = !termo || texto.includes(termo);
      linha.hidden = !mostrar;
      if(mostrar) visiveis++;
    });
    secao.hidden = visiveis === 0;
    if(termo && visiveis) secao.querySelector('.mod-secao-itens').hidden = false;
  });
}
function escolherModificador(btn){
  const painel = btn.closest('.mod-seletor');
  const container = btn.closest('.skill-modificadores-container');
  const skillItem = btn.closest('.skill-item');
  const categoria = btn.dataset.categoria, nome = btn.dataset.nome;
  let entry;
  if(painel._entryAlvo && document.contains(painel._entryAlvo)){
    const rep = parseInt(painel._entryAlvo.dataset.repetitions) || 1;
    entry = criarModificadorEntryHTML({ key: categoria, nome, rep, modo: painel._entryAlvo.dataset.modoPontos });
    painel._entryAlvo.replaceWith(entry);
  } else {
    entry = criarModificadorEntryHTML({ key: categoria, nome, rep: 1 });
    container.querySelector('.modifier-list').appendChild(entry);
  }
  painel.hidden = true;
  calcularCustoSkill(skillItem); calcularSkills(); calcularStatusDerivados(); salvarAutomaticamente();
  entry.classList.add('mod-entry-novo');
  setTimeout(()=>entry.classList.remove('mod-entry-novo'), 2600);
  const repInput = entry.querySelector('.mod-repetitions-input');
  if(repInput) repInput.focus();
}
function alternarModoPontos(btn){
  const entry = btn.closest('.modifier-entry'); if (!entry) return;
  entry.dataset.modoPontos = btn.dataset.modoPontos === 'dados' ? 'dados' : 'fixo';
  entry.querySelectorAll('.pontos-modo-btn').forEach(b=>{
    const ativa = b.dataset.modoPontos === entry.dataset.modoPontos;
    b.classList.toggle('ativa', ativa); b.setAttribute('aria-pressed', String(ativa));
  });
  const conv = entry.querySelector('.pontos-conversao');
  if (conv) conv.textContent = textoConversaoPontos(entry.dataset.nomeResolvido || entry.dataset.modName,
    parseInt(entry.dataset.repetitions)||1, entry.dataset.modoPontos, entry.dataset.categoriaResolvida || entry.dataset.category);
  const skillItem = entry.closest('.skill-item');
  if (skillItem) { calcularCustoSkill(skillItem); atualizarResumoSkill(skillItem); }
  salvarAutomaticamente();
}
function handleModifierChange(element) { const entry = element.closest('.modifier-entry'); const skillItem = entry.closest('.skill-item'); let rep = parseInt(entry.querySelector('.mod-repetitions-input').value) || 1; const item = modAcharItem(entry.dataset.categoriaResolvida || entry.dataset.category, entry.dataset.nomeResolvido || entry.dataset.modName); if (item && item.fixo) { rep = 1; entry.querySelector('.mod-repetitions-input').value = 1; } if (item && item.maxRep && rep > item.maxRep) { rep = item.maxRep; entry.querySelector('.mod-repetitions-input').value = rep; } entry.dataset.repetitions = rep; const especial = entry.dataset.baseCost === '' && !ehDuracaoBuff(entry.dataset.nomeResolvido || entry.dataset.modName); const baseCost = especial ? 0 : (parseFloat(entry.dataset.baseCost) || 0); if (ehDuracaoBuff(entry.dataset.nomeResolvido || entry.dataset.modName)) entry.dataset.baseCost = custoDuracaoBuff(rep); entry.querySelector('.mod-total-cost').innerText = especial ? 'especial' : custoTotalModificador(entry.dataset.nomeResolvido || entry.dataset.modName, baseCost, rep).toFixed(1); const escala = entry.querySelector('.duracao-escala'); if (escala) escala.innerHTML = escalaDuracaoBuffHtml(rep); const convPontos = entry.querySelector('.pontos-conversao'); if (convPontos) convPontos.textContent = textoConversaoPontos(entry.dataset.nomeResolvido || entry.dataset.modName, rep, entry.dataset.modoPontos || 'fixo', entry.dataset.categoriaResolvida || entry.dataset.category); calcularCustoSkill(skillItem); calcularSkills(); calcularStatusDerivados(); salvarAutomaticamente(); }
function adicionarModificador(btn) { abrirSeletorModificadores(btn, false); }
function removerModificador(btn) { const item = btn.closest('.skill-item'); btn.closest('.modifier-entry').remove(); calcularCustoSkill(item); calcularSkills(); calcularStatusDerivados(); salvarAutomaticamente(); }
function handleSkillChange(el) { const item = el.closest('.skill-item'); if (el.classList.contains('skill-descricao')) { const nomeInput = item.querySelector('.skill-nome'); const novoTexto = el.value || 'Sem descrição'; nomeInput.dataset.tippyContent = novoTexto; if (nomeInput._tippy) { nomeInput._tippy.setContent(novoTexto); } } if (el.classList.contains('skill-raridade-select')) { item.dataset.raridade = el.value; organizarSkillsVisualmente(); calcularCustoSkill(item); } atualizarResumoSkill(item); calcularSkills(); calcularStatusDerivados(); salvarAutomaticamente(); }
function calcularCustoSkill(item) { const raridade = item.querySelector('.skill-raridade-select').value; const tipo = item.dataset.tipo; let upsOcupados = 0; let upsReais = 0; let bonusLimiteNerfs = 0; item.querySelectorAll('.modifier-entry').forEach(e => { const cat = e.dataset.categoriaResolvida || e.dataset.category; const nome = e.dataset.nomeResolvido || e.dataset.modName; const baseCost = parseFloat(e.dataset.baseCost) || 0; const reps = parseInt(e.dataset.repetitions) || 1; const totalCostMod = custoTotalModificador(nome, baseCost, reps); if (cat === 'Efeitos Adversos (Nerfs)') { bonusLimiteNerfs += totalCostMod; } else { if (nome === 'Redução de custo') { upsOcupados += (2 * reps); upsReais -= (1 * reps); } else { upsOcupados += totalCostMod; upsReais += totalCostMod; } } }); const base = CUSTO_BASE_SKILL_ATIVA[raridade] || 0; const limiteBase = (tipo === 'P' ? Math.ceil(base / 2) : base); const limit = limiteBase + bonusLimiteNerfs; let finalCost = Math.max(0, upsReais); item.dataset.custo = finalCost.toFixed(1); item.dataset.upsOcupados = upsOcupados; item.dataset.limite = limit; item.dataset.bonusNerfs = bonusLimiteNerfs; item.dataset.tetoNerfs = limiteBase / 2; item.dataset.limiteBase = limiteBase; item.dataset.confirmarFeito = ''; const aviso = item.querySelector('.skill-feito-aviso'); if (aviso) aviso.hidden = true; const dispLimit = item.querySelector('.skill-limite-display'); if(dispLimit) dispLimit.innerText = limit.toFixed(1); const inputCusto = item.querySelector('.skill-custo-input'); if(inputCusto) { inputCusto.value = finalCost.toFixed(1); inputCusto.style.color = (upsOcupados > limit) ? 'red' : 'inherit'; } const headerRarity = item.querySelector('.header-rarity-display'); const headerCostVal = item.querySelector('.header-cost-val'); if (headerRarity) { headerRarity.innerText = raridade; headerRarity.style.color = CORES_TEXTO_RARIDADE[raridade] || '#333'; } if (headerCostVal) { headerCostVal.innerText = finalCost.toFixed(1); headerCostVal.style.color = (upsOcupados > limit) ? 'red' : '#2e8b57'; } atualizarMedidorSkill(item, upsOcupados, limit, finalCost, limiteBase, bonusLimiteNerfs); atualizarResumoSkill(item, upsOcupados, limit, finalCost); }
function adicionarSkill() { const container = document.getElementById('container-visualizacao'); const ordemNova = skillsOrdenadas().reduce((m,i)=>Math.max(m,ordemSkill(i)),-1)+1; const novaSkill = criarSkillElement({ custoRecurso: currentSkillTab, tipo: currentSkillType, ordem: ordemNova }); novaSkill._criandoSkill = true; container.appendChild(novaSkill); organizarSkillsVisualmente(); calcularCustoSkill(novaSkill); salvarAutomaticamente(); editarSkill(novaSkill.querySelector('.btn-editar-skill')); }
function removerSkill(btn) {
    const item = btn && btn.closest ? btn.closest('.skill-item') : null;
    if (!item) return;
    const nome = (item.querySelector('.skill-nome')?.value || '').trim() || 'Nova Skill';
    mostrarPopUpGrimorio({
        titulo: 'Remover skill?',
        mensagemHtml: '<p>Apagar <strong>' + escaparHtml(nome) + '</strong>?</p><p>Cancelar mantém a skill na ficha.</p>',
        origem: btn,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Remover skill', classe: 'grim-btn-perigo', acao: () => {
                if (!item.isConnected) return;
                item.remove();
                calcularSkills();
                organizarSkillsVisualmente();
                if (window.atualizarHabilidadesFixadas) atualizarHabilidadesFixadas();
                salvarAutomaticamente();
                const proxima = document.querySelector('.skill-item:not([hidden]) .btn-editar-skill') ||
                    document.querySelector('button[onclick="adicionarSkill()"]');
                if (proxima) proxima.focus();
            } }
        ]
    });
}
function calcularSkills() { let total = 0; document.querySelectorAll('.skill-item').forEach(i => total += parseFloat(i.dataset.custo) || 0); }

// --- OUTROS ---
let currentInvTab = 'equipado'; 
let cropperInstance = null;
function carregarImagemPersonagem(event) { const file = event.target.files[0]; event.target.value = ''; if (file) { redimensionarImagem(file, 900, (base64) => abrirRecorteImagem(base64, 'char-image-display', document.querySelector('.avatar-wrapper'), { aspectRatio: 1, titulo: 'Recortar foto da ficha' })); } }
function carregarImagemCorpo(event) { const file = event.target.files[0]; event.target.value = ''; if (file) { redimensionarImagem(file, 1200, (base64) => abrirRecorteImagem(base64, 'full-body-img', document.querySelector('.char-portrait-vertical'), { aspectRatio: 3/4, titulo: 'Recortar imagem do Combate' })); } }

// --- INVENTÁRIO ---
const ROTULOS_INV = { equipado: 'equipados', arma: 'armas', armadura: 'armaduras', acessorio: 'acessórios', consumivel: 'consumíveis', objeto: 'objetos' };

// --- CARGA (perícia Equipamentos + 10% da Força, sempre pra baixo) ---
const CARGA_BASE_PERICIA = { 'comum':3, 'incomum':5, 'raro':7, 'rarissimo':9, 'rarissima':9, 'epico':13, 'lendario':15, 'mitico':17 };
const CARGA_CUSTO_RARIDADE = { 'comum':1, 'incomum':2, 'raro':3, 'rarissimo':4, 'rarissima':4, 'epico':5, 'lendario':6, 'mitico':7 };
const CATEGORIAS_CARGA = ['arma','armadura']; // só arma e equipamento/armadura contam; acessório, consumível e objeto fora
function custoCargaItem(categoria, raridade) {
    if (!CATEGORIAS_CARGA.includes(categoria)) return 0;
    return CARGA_CUSTO_RARIDADE[removerAcentos(raridade || '')] || 0;
}
function ehPericiaEquipamentos(nomeBruto) {
    // Reconhece variações: Equipamento(s), com acento/caixa/espaços,
    // sufixo entre parênteses ou depois de hífen/dois-pontos.
    const nome = removerAcentos(String(nomeBruto || '')).trim()
        .replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*[-:].*$/, '').trim();
    return nome === 'equipamentos' || nome === 'equipamento';
}
function calcularCarga() {
    let pericia = null;
    document.querySelectorAll('.pericia-item').forEach(item => {
        if (ehPericiaEquipamentos(item.querySelector('.pericia-nome')?.value || '')) {
            const raridade = item.querySelector('.pericia-raridade')?.value || '';
            const base = CARGA_BASE_PERICIA[removerAcentos(raridade)] || 0;
            if (!pericia || base > pericia.base) pericia = { raridade, base };
        }
    });
    const forca = getAttrEfetivo('Forca');
    const bonusForca = Math.floor(forca * 0.10);
    const base = pericia ? pericia.base : 0;
    const maxima = base + bonusForca;
    const itens = [];
    let usada = 0;
    for (const [slot, nomeItem] of Object.entries(slotAssignments)) {
        if (!nomeItem || String(nomeItem).includes('BLOQUEADO') || slot.startsWith('slot-cons')) continue;
        const itemInv = Array.from(document.querySelectorAll('.inv-item')).find(i => i.dataset.nome === nomeItem);
        if (!itemInv) continue;
        const custo = custoCargaItem(itemInv.dataset.categoria, itemInv.dataset.raridade);
        if (custo > 0) { usada += custo; itens.push({ nome: nomeItem, custo, slot }); }
    }
    return { pericia, base, forca, bonusForca, maxima, usada, excesso: Math.max(0, usada - maxima), itens };
}
function htmlCarga(carga) {
    const acima = carga.excesso > 0;
    const semPericia = carga.pericia ? '' : ' <span class="carga-sem-pericia" title="Sem a perícia Equipamentos">(sem perícia)</span>';
    return `<span class="carga-linha"><strong>Carga ${carga.usada}/${carga.maxima}</strong>${semPericia}` +
        (acima ? ` <span class="carga-excesso">— excedeu a carga em ${carga.excesso}</span>` : '') +
        `</span>`;
}
function atualizarCarga() {
    const carga = calcularCarga();
    const inv = document.getElementById('carga-inventario');
    if (inv) { inv.innerHTML = htmlCarga(carga); inv.classList.toggle('carga-acima', carga.excesso > 0); }
    const combate = document.getElementById('carga-combate');
    if (combate) { combate.innerHTML = htmlCarga(carga); combate.classList.toggle('carga-acima', carga.excesso > 0); }
    return carga;
}
function mudarAbaInventario(aba) {
    currentInvTab = aba;
    document.querySelectorAll('.inv-tab-btn').forEach(btn => { if (btn.id === `tab-inv-${aba}`) btn.classList.add('active'); else btn.classList.remove('active'); });
    const itens = document.querySelectorAll('.inv-item');
    let visiveis = 0;
    itens.forEach(item => { const categoriaItem = item.dataset.categoria; let isEquipado = false; const nome = item.dataset.nome; if(nome) { isEquipado = Object.values(slotAssignments).includes(nome); } const mostrar = (aba === 'equipado') ? isEquipado : (categoriaItem === aba); item.style.display = mostrar ? 'block' : 'none'; if (mostrar) visiveis++; });
    const vazio = document.getElementById('inventario-vazio');
    if (vazio) {
        vazio.hidden = visiveis > 0;
        const texto = document.getElementById('inventario-vazio-texto');
        if (texto) texto.textContent = aba === 'equipado'
            ? 'Nenhum item equipado ainda. Adicione um item e equipe nos slots do Combate.'
            : `Nenhum item em ${ROTULOS_INV[aba] || aba} ainda.`;
    }
    atualizarCarga();
    const resumo = document.getElementById('inventario-resumo');
    if (resumo) resumo.textContent = visiveis === 1 ? '1 item nesta aba' : `${visiveis} itens nesta aba`;
}

let ultimoFocoModalItem = null;
let itemEditandoRef = null;
function mostrarErroModalItem(msg, campoId) {
    const erro = document.getElementById('modal-inv-erro');
    if (erro) { erro.textContent = msg; erro.hidden = !msg; }
    ['modal-inv-nome','modal-inv-qtd'].forEach(id => { const el = document.getElementById(id); if (el) el.removeAttribute('aria-invalid'); });
    if (msg && campoId) { const campo = document.getElementById(campoId); if (campo) { campo.setAttribute('aria-invalid','true'); campo.focus(); campo.select && campo.select(); } }
}
function linhaBuffModal(tipo, valor) {
    const opcoes = TIPOS_BUFF_ITEM.map(([v,t])=>`<option value="${v}"${v===tipo?' selected':''}>${t}</option>`).join('');
    return `<div class="item-buff-linha">
        <div class="item-campo"><label>Tipo de buff</label><select class="modal-buff-tipo">${opcoes}</select></div>
        <div class="item-campo item-buff-qtd"><label>Pontos</label><input type="number" class="modal-buff-valor" value="${valor==null?'':valor}" placeholder="Ex: 2" inputmode="numeric"></div>
        <button type="button" class="item-buff-remover" onclick="this.closest('.item-buff-linha').remove()" aria-label="Remover este buff">Remover</button>
    </div>`;
}
function adicionarBuffModal(tipo, valor) {
    const lista = document.getElementById('modal-buffs-lista');
    if (!lista) return;
    lista.insertAdjacentHTML('beforeend', linhaBuffModal(tipo || 'precisao', valor));
    const linhas = lista.querySelectorAll('.item-buff-linha');
    const ultima = linhas[linhas.length-1];
    if (ultima && valor == null) ultima.querySelector('.modal-buff-valor').focus();
}
function lerBuffsModal() {
    const buffs = [];
    let invalido = false;
    document.querySelectorAll('#modal-buffs-lista .item-buff-linha').forEach(linha => {
        const tipo = linha.querySelector('.modal-buff-tipo').value;
        const bruto = linha.querySelector('.modal-buff-valor').value.trim();
        const valor = parseInt(bruto, 10);
        if (!bruto || !Number.isFinite(valor) || valor === 0) { invalido = true; linha.querySelector('.modal-buff-valor').setAttribute('aria-invalid','true'); return; }
        buffs.push({ tipo, valor });
    });
    return { buffs: normalizarBuffsItem(buffs), invalido };
}
function abrirModalItem(origem) {
    itemEditandoRef = null;
    ultimoFocoModalItem = origem || document.getElementById('btn-adicionar-item');
    document.getElementById('item-modal-titulo').textContent = 'Adicionar ao Inventário';
    document.querySelector('#item-modal .item-btn-salvar').textContent = 'Salvar item';
    document.getElementById('modal-inv-nome').value = ''; document.getElementById('modal-inv-qtd').value = 1; document.getElementById('modal-inv-desc').value = '';
    if(document.getElementById('modal-img-prompt')) document.getElementById('modal-img-prompt').value = '';
    document.getElementById('modal-inv-categoria').value = ['arma','armadura','acessorio','consumivel','objeto'].includes(currentInvTab) ? currentInvTab : 'arma';
    document.getElementById('modal-inv-raridade').value = 'Comum';
    document.getElementById('modal-img-preview').src = ''; document.getElementById('modal-img-preview-box').style.display = 'none'; document.getElementById('modal-img-upload').value = '';
    mostrarErroModalItem('');
    tempItemImage = null; handleModalCategoryChange(); document.getElementById('item-modal').style.display = 'flex';
    setTimeout(() => document.getElementById('modal-inv-nome').focus(), 30);
}
function abrirEditarItem(btn) {
    const item = btn.closest('.inv-item');
    if (!item) return;
    itemEditandoRef = item;
    ultimoFocoModalItem = btn;
    const dados = { categoria:item.dataset.categoria, raridade:item.dataset.raridade, nome:item.dataset.nome,
        qtd:item.dataset.qtd, desc:item.dataset.desc||'', extra:item.dataset.extra||'',
        tipoDano:item.dataset.tipodano||'', bonusDano:parseInt(item.dataset.bonusdano)||0,
        buffs:buffsDatasetItem(item), alcance:parseInt(item.dataset.alcance)||'', atributoDominante:item.dataset.atributodominante||'', imagem:item.dataset.imagem||'',
        duasMaos:item.dataset.duasmaos==='true', efeitoConsumivel:efeitoDatasetItem(item) };
    document.getElementById('item-modal-titulo').textContent = 'Editar item';
    document.querySelector('#item-modal .item-btn-salvar').textContent = 'Salvar alterações';
    document.getElementById('modal-inv-nome').value = dados.nome || '';
    document.getElementById('modal-inv-qtd').value = Math.max(1, parseInt(dados.qtd)||1);
    // Descrição legada de defesa vira buff na tela; tira o colchete pra não duplicar ao salvar.
    document.getElementById('modal-inv-desc').value = (dados.desc||'').replace(/\s*\[(?:Defesa (?:Física|Mágica|Psíquica) \+\d+(?: \| )?)+\]\s*$/,'').trim();
    document.getElementById('modal-inv-categoria').value = dados.categoria || 'objeto';
    document.getElementById('modal-inv-raridade').value = dados.raridade || 'Comum';
    tempItemImage = dados.imagem || null;
    const preview = document.getElementById('modal-img-preview');
    preview.src = tempItemImage || '';
    document.getElementById('modal-img-preview-box').style.display = tempItemImage ? 'flex' : 'none';
    document.getElementById('modal-img-upload').value = '';
    mostrarErroModalItem('');
    handleModalCategoryChange();
    if (dados.categoria === 'arma') {
        document.getElementById('modal-inv-dano').value = dados.extra || '';
        document.getElementById('modal-inv-tipo-dano').value = dados.tipoDano || 'generico';
        document.getElementById('modal-inv-bonus-dano').value = dados.bonusDano || '';
        document.getElementById('modal-inv-alcance').value = dados.alcance || 1;
        document.getElementById('modal-inv-atributo-dominante').value = atributoDominanteItem(dados);
        document.getElementById('modal-inv-duas-maos').checked = !!dados.duasMaos;
    } else if (dados.categoria === 'armadura') {
        const legados = buffsLegadosItem(dados);
        const def = tipo => { const b=legados.find(x=>x.tipo===tipo); return b?b.valor:''; };
        document.getElementById('modal-inv-def-fis').value = dados.extra || def('defesaFisica');
        document.getElementById('modal-inv-def-mag').value = def('defesaMagica');
        document.getElementById('modal-inv-def-psi').value = def('defesaPsiquica');
        document.getElementById('modal-inv-bonus-dano').value = dados.bonusDano || '';
    } else if (dados.categoria === 'consumivel') {
        const e = normalizarEfeitoConsumivel(dados.efeitoConsumivel, dados);
        document.getElementById('modal-inv-efeito-tipo').value = e ? e.tipo : '';
        document.getElementById('modal-inv-efeito-valor').value = e ? e.valor : '';
        document.getElementById('modal-inv-efeito-buff').value = e ? e.buffTipo : 'precisao';
        document.getElementById('modal-inv-efeito-duracao').value = e ? e.duracao : 3;
        atualizarCamposEfeitoConsumivel();
    } else if (dados.categoria === 'acessorio') {
        const lista = document.getElementById('modal-buffs-lista');
        lista.innerHTML = '';
        buffsExibicaoItem(dados).forEach(b=>adicionarBuffModal(b.tipo,b.valor));
        if (!lista.children.length) adicionarBuffModal('precisao','');
    }
    document.getElementById('item-modal').style.display = 'flex';
    setTimeout(() => document.getElementById('modal-inv-nome').focus(), 30);
}
function fecharModalItem() {
    document.getElementById('item-modal').style.display = 'none';
    itemEditandoRef = null;
    if (ultimoFocoModalItem && document.contains(ultimoFocoModalItem)) ultimoFocoModalItem.focus();
}
(function ligarModalItem(){
    const modal = document.getElementById('item-modal');
    if (!modal) return;
    modal.addEventListener('click', e => { if (e.target === modal) fecharModalItem(); });
    document.addEventListener('keydown', e => {
        if (modal.style.display === 'none') return;
        const recorte = document.getElementById('cropper-modal');
        if (recorte && recorte.style.display !== 'none') return; // Esc é do recorte, não cancela a criação
        if (e.key === 'Escape') { e.preventDefault(); fecharModalItem(); }
        else if (e.key === 'Enter' && e.target.matches('#modal-inv-nome,#modal-inv-qtd,#modal-inv-dano,#modal-inv-alcance,.modal-buff-valor')) { e.preventDefault(); adicionarItemInventario(); }
    });
    ['modal-inv-nome','modal-inv-qtd'].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener('input', () => mostrarErroModalItem('')); });
    modal.addEventListener('input', e => { if (e.target.id==='modal-inv-dano') mostrarErroModalItem(''); });
})();

function atualizarCamposEfeitoConsumivel(){
    const tipo=document.getElementById('modal-inv-efeito-tipo');
    if(!tipo) return;
    const buff=document.getElementById('modal-inv-efeito-buff-campo');
    const dur=document.getElementById('modal-inv-efeito-duracao-campo');
    const valor=document.getElementById('modal-inv-efeito-valor-campo');
    if(buff) buff.style.display=tipo.value==='buff'?'':'none';
    if(dur) dur.style.display=tipo.value==='buff'?'':'none';
    if(valor) valor.style.display=(tipo.value&&tipo.value!=='remover-status')?'':'none';
}
function handleModalCategoryChange() {
    const categoria = document.getElementById('modal-inv-categoria').value;
    const container = document.getElementById('modal-inv-extra-container');
    const campoRaridade = document.getElementById('modal-inv-raridade-campo');
    if (campoRaridade) campoRaridade.style.display = categoria === 'objeto' ? 'none' : '';
    let html = '';
    if (categoria === 'arma') {
        html = `
        <div class="item-modal-grade item-modal-grade-arma">
            <div class="item-campo"><label for="modal-inv-dano">Dano (dados)</label><input type="text" id="modal-inv-dano" placeholder="Ex: 2d6 ou 1d8+3"></div>
            <div class="item-campo"><label for="modal-inv-tipo-dano">Tipo de dano</label><select id="modal-inv-tipo-dano">${TIPOS_DANO_ITEM.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></div>
            <div class="item-campo"><label for="modal-inv-bonus-dano">Bônus de dano</label><input type="number" id="modal-inv-bonus-dano" placeholder="0" inputmode="numeric"></div>
            <div class="item-campo"><label for="modal-inv-alcance">Alcance (espaços)</label><input type="number" id="modal-inv-alcance" value="1" min="1" max="99" step="1" inputmode="numeric"></div>
            <div class="item-campo"><label for="modal-inv-atributo-dominante">Atributo dominante</label><select id="modal-inv-atributo-dominante">${ATRIBUTOS_DOMINANTE_ARMA.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></div>
            <label class="item-duas-maos" for="modal-inv-duas-maos"><input type="checkbox" id="modal-inv-duas-maos"> <span>Duas mãos</span></label>
        </div>
        <p class="item-modal-dica">O valor do atributo dominante soma junto com os dados da arma no dano. Automático usa o maior entre Força e Destreza.</p>`;
    }
    else if (categoria === 'armadura') {
        html = `
        <div class="item-modal-grade item-modal-grade-defesas">
            <div class="item-campo"><label for="modal-inv-def-fis">Def. Física</label><input type="number" id="modal-inv-def-fis" placeholder="0" inputmode="numeric"></div>
            <div class="item-campo"><label for="modal-inv-def-mag">Def. Mágica</label><input type="number" id="modal-inv-def-mag" placeholder="0" inputmode="numeric"></div>
            <div class="item-campo"><label for="modal-inv-def-psi">Def. Psíquica</label><input type="number" id="modal-inv-def-psi" placeholder="0" inputmode="numeric"></div>
            <div class="item-campo"><label for="modal-inv-bonus-dano">Bônus de dano</label><input type="number" id="modal-inv-bonus-dano" placeholder="0" inputmode="numeric"></div>
        </div>
        <p class="item-modal-dica">Armadura conta na carga. Bônus de dano soma no ataque enquanto equipada.</p>`;
    }
    else if (categoria === 'acessorio') {
        html = `
        <div class="item-buffs-box">
            <div class="item-buffs-topo"><strong>Buffs do acessório</strong><span>Escolha o tipo e os pontos. Pode adicionar vários.</span></div>
            <div id="modal-buffs-lista"></div>
            <button type="button" class="item-buff-adicionar" onclick="adicionarBuffModal()">+ Adicionar buff</button>
        </div>
        <p class="item-modal-dica">Buffs valem enquanto o acessório estiver equipado. Acessório não conta na carga.</p>`;
    }
    else if (categoria === 'consumivel') {
        html = `<div class="item-modal-grade">
            <div class="item-campo"><label for="modal-inv-efeito-tipo">Efeito ao usar</label><select id="modal-inv-efeito-tipo" onchange="atualizarCamposEfeitoConsumivel()">${TIPOS_EFEITO_CONSUMIVEL.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></div>
            <div class="item-campo" id="modal-inv-efeito-valor-campo"><label for="modal-inv-efeito-valor">Valor ou dados</label><input type="text" id="modal-inv-efeito-valor" placeholder="Ex: 10 ou 2d6+3"></div>
            <div class="item-campo" id="modal-inv-efeito-buff-campo"><label for="modal-inv-efeito-buff">Tipo de buff</label><select id="modal-inv-efeito-buff">${TIPOS_BUFF_ITEM.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></div>
            <div class="item-campo" id="modal-inv-efeito-duracao-campo"><label for="modal-inv-efeito-duracao">Duração (turnos)</label><input type="number" id="modal-inv-efeito-duracao" value="3" min="1" max="99" inputmode="numeric"></div>
        </div>
        <p class="item-modal-dica">Na arena, Usar aplica o efeito, some 1 unidade e sincroniza a ficha. Não conta carga.</p>`;
    }
    else if (categoria === 'objeto') {
        html = `<p class="item-modal-dica">Objeto é só nome, quantidade, imagem e descrição: sem raridade, sem dano/defesa, não equipa nos slots e não conta carga.</p>`;
    }
    container.innerHTML = html;
    if (categoria === 'acessorio') adicionarBuffModal('precisao','');
    if (categoria === 'consumivel') atualizarCamposEfeitoConsumivel();
}

function previewItemImage(event) {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    const btnImportar = document.querySelector('#item-modal .item-imagem-acoes .item-imagem-btn:last-child');
    redimensionarImagem(file, 700, (base64) => abrirRecorteImagem(base64, null, btnImportar || document.getElementById('modal-img-upload'), {
        aspectRatio: 1, titulo: 'Recortar imagem do item',
        aoConfirmar: (recortada) => {
            tempItemImage = recortada;
            document.getElementById('modal-img-preview').src = tempItemImage;
            document.getElementById('modal-img-preview-box').style.display = 'flex';
        }
    }));
}

function adicionarItemInventario() {
    const categoria = document.getElementById('modal-inv-categoria').value;
    const raridade = categoria === 'objeto' ? '' : document.getElementById('modal-inv-raridade').value;
    const nome = document.getElementById('modal-inv-nome').value.trim();
    const qtd = parseInt(document.getElementById('modal-inv-qtd').value, 10);
    let desc = document.getElementById('modal-inv-desc').value;
    if (!nome) { mostrarErroModalItem('Dê um nome ao item para salvar.', 'modal-inv-nome'); return; }
    if (!Number.isFinite(qtd) || qtd < 1) { mostrarErroModalItem('Quantidade precisa ser 1 ou mais.', 'modal-inv-qtd'); return; }
    mostrarErroModalItem('');
    let extraVal = '', isDuasMaos = false, tipoDanoItem = '', bonusDanoItem = 0, buffsItem = [], alcanceArmaItem = '', atributoDominanteArmaItem = '', efeitoConsumivelItem = null;
    if (categoria === 'arma') {
        extraVal = document.getElementById('modal-inv-dano') ? document.getElementById('modal-inv-dano').value.trim() : '';
        if (extraVal && !dadosDanoValidos(extraVal)) { mostrarErroModalItem('Dano da arma em formato não reconhecido. Use 2d6, 1d8+3 ou deixe vazio.', 'modal-inv-dano'); return; }
        if (extraVal) extraVal = parseDadosDano(extraVal).texto;
        tipoDanoItem = document.getElementById('modal-inv-tipo-dano') ? document.getElementById('modal-inv-tipo-dano').value : 'generico';
        bonusDanoItem = parseInt(document.getElementById('modal-inv-bonus-dano')?.value) || 0;
        alcanceArmaItem = Math.max(1, Math.min(99, parseInt(document.getElementById('modal-inv-alcance')?.value,10) || 1));
        atributoDominanteArmaItem = atributoDominanteItem({atributoDominante:document.getElementById('modal-inv-atributo-dominante')?.value});
        isDuasMaos = document.getElementById('modal-inv-duas-maos') ? document.getElementById('modal-inv-duas-maos').checked : false;
    }
    else if (categoria === 'armadura') {
        bonusDanoItem = parseInt(document.getElementById('modal-inv-bonus-dano')?.value) || 0;
        const defFis = parseInt(document.getElementById('modal-inv-def-fis')?.value) || 0;
        const defMag = parseInt(document.getElementById('modal-inv-def-mag')?.value) || 0;
        const defPsi = parseInt(document.getElementById('modal-inv-def-psi')?.value) || 0;
        let bonusTexto = [];
        if (defFis > 0) bonusTexto.push(`Defesa Física +${defFis}`);
        if (defMag > 0) bonusTexto.push(`Defesa Mágica +${defMag}`);
        if (defPsi > 0) bonusTexto.push(`Defesa Psíquica +${defPsi}`);
        desc = desc.replace(/\s*\[(?:Defesa (?:Física|Mágica|Psíquica) \+\d+(?: \| )?)+\]\s*$/,'').trim();
        if (bonusTexto.length > 0) desc += (desc ? "\n" : "") + "[" + bonusTexto.join(" | ") + "]";
        extraVal = defFis > 0 ? defFis : '';
    }
    else if (categoria === 'acessorio') {
        const lidos = lerBuffsModal();
        if (lidos.invalido) { mostrarErroModalItem('Preencha os pontos de cada buff (ou remova a linha vazia).'); return; }
        buffsItem = lidos.buffs;
        // Espelho legado: arena antiga e carta leem bonusDano.
        bonusDanoItem = buffsItem.filter(b=>b.tipo==='dano').reduce((t,b)=>t+b.valor,0);
    }
    else if (categoria === 'consumivel') {
        const tipoEfeito = document.getElementById('modal-inv-efeito-tipo')?.value || '';
        const valorEfeito = document.getElementById('modal-inv-efeito-valor')?.value.trim() || '';
        if (tipoEfeito && tipoEfeito !== 'remover-status' && (!valorEfeito || !dadosDanoValidos(valorEfeito))) {
            mostrarErroModalItem('Efeito do consumível precisa de valor ou dados, ex.: 10 ou 2d6+3.'); return;
        }
        efeitoConsumivelItem = normalizarEfeitoConsumivel({ tipo:tipoEfeito, valor:valorEfeito,
            buffTipo:document.getElementById('modal-inv-efeito-buff')?.value,
            duracao:document.getElementById('modal-inv-efeito-duracao')?.value });
    }
    const container = document.getElementById('inventario-container');
    const dadosNovos = { categoria, raridade, nome, qtd, desc, extra: extraVal, tipoDano: tipoDanoItem,
        bonusDano: bonusDanoItem, buffs: buffsItem, alcance: alcanceArmaItem, atributoDominante: atributoDominanteArmaItem, duasMaos: isDuasMaos, efeitoConsumivel: efeitoConsumivelItem, imagem: tempItemImage };
    let itemResultante;
    if (itemEditandoRef && document.contains(itemEditandoRef)) {
        const antigo = itemEditandoRef, nomeAntigo = antigo.dataset.nome, categoriaAntiga = antigo.dataset.categoria;
        itemResultante = criarElementoItem(container, dadosNovos);
        container.replaceChild(itemResultante, antigo);
        // Equipado acompanha: renomeia nos slots; trocar de categoria desequipa.
        for (const slot of Object.keys(slotAssignments)) {
            if (slotAssignments[slot] === nomeAntigo) {
                slotAssignments[slot] = categoria === categoriaAntiga ? nome : '';
                renderizarSlot(slot, slotAssignments[slot]);
            }
        }
        if (categoria !== categoriaAntiga && slotAssignments['slot-arma2'] === 'BLOQUEADO (2 Mãos)' && !slotAssignments['slot-arma1']) {
            slotAssignments['slot-arma2'] = ''; renderizarSlot('slot-arma2','');
        }
    } else {
        const itensExistentes = Array.from(container.querySelectorAll('.inv-item'));
        const itemDuplicado = itensExistentes.find(item => item.dataset.categoria === categoria && item.dataset.nome.toLowerCase() === nome.toLowerCase() && item.dataset.raridade === raridade);
        if (itemDuplicado) {
            const dados = { categoria, raridade, nome:itemDuplicado.dataset.nome,
                qtd:(parseInt(itemDuplicado.dataset.qtd)||0)+qtd,
                desc: desc || itemDuplicado.dataset.desc, extra: extraVal !== '' ? extraVal : itemDuplicado.dataset.extra,
                tipoDano: tipoDanoItem, bonusDano: bonusDanoItem, buffs: buffsItem,
                alcance: alcanceArmaItem, atributoDominante: atributoDominanteArmaItem, duasMaos: isDuasMaos, efeitoConsumivel: efeitoConsumivelItem || efeitoDatasetItem(itemDuplicado),
                imagem: tempItemImage || itemDuplicado.dataset.imagem };
            itemResultante = criarElementoItem(container, dados);
            container.replaceChild(itemResultante, itemDuplicado);
        } else {
            itemResultante = criarElementoItem(container, dadosNovos);
        }
    }
    mudarAbaInventario(itemResultante.dataset.categoria || categoria);
    fecharModalItem(); atualizarSistemaCompleto(); salvarAutomaticamente();
    itemResultante.classList.add('inv-item-novo');
    itemResultante.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    setTimeout(() => itemResultante.classList.remove('inv-item-novo'), 2600);
}

function criarElementoItem(container, dados) { 
    const div = document.createElement('div'); div.className = 'inv-item'; 
    div.dataset.categoria = dados.categoria; div.dataset.raridade = dados.raridade; div.dataset.nome = dados.nome; div.dataset.qtd = dados.qtd; div.dataset.desc = dados.desc; div.dataset.extra = dados.extra; div.dataset.imagem = dados.imagem || ''; div.dataset.tipodano = dados.tipoDano || ''; div.dataset.bonusdano = (dados.bonusDano==null?'':dados.bonusDano); div.dataset.buffs = JSON.stringify(normalizarBuffsItem(dados.buffs)); div.dataset.alcance = dados.alcance==null?'':dados.alcance; div.dataset.atributodominante = atributoDominanteItem(dados); div.dataset.duasmaos = (dados.duasMaos !== undefined ? dados.duasMaos : dados.duasmaos); div.dataset.efeitoConsumivel = JSON.stringify(normalizarEfeitoConsumivel(dados.efeitoConsumivel, dados));
    
    let displayStats = '';
    if(dados.categoria === 'arma') displayStats = `Dano: ${dados.extra || '—'}${dados.tipoDano ? ' · ' + ((TIPOS_DANO_ITEM.find(([v])=>v===dados.tipoDano)||[])[1]||dados.tipoDano) : ''} · Alcance ${alcanceItem(dados)} · Dominante ${rotuloDominanteItem(dados)}${parseInt(dados.bonusDano) ? ' · Bônus de dano +' + parseInt(dados.bonusDano) : ''} ${(dados.duasMaos === true || dados.duasMaos === 'true' || dados.duasmaos === 'true') ? '(2 Mãos)' : ''}`;
    else if(dados.categoria === 'armadura') displayStats = `Def. Física: ${dados.extra || 0}` + (parseInt(dados.bonusDano) ? ' · Bônus de dano +' + parseInt(dados.bonusDano) : '');
    else if(dados.categoria === 'objeto') displayStats = 'Objeto · só descrição';
    else if(dados.categoria === 'consumivel') displayStats = 'Consumível' + (textoEfeitoConsumivel(dados) ? ' · ' + textoEfeitoConsumivel(dados) : '');
    else if(dados.categoria === 'acessorio') displayStats = 'Acessório mágico' + (textoBuffsItem(dados) ? ' · ' + textoBuffsItem(dados) : ' · sem buff');
    else displayStats = dados.categoria.charAt(0).toUpperCase() + dados.categoria.slice(1);
    const rotuloRaridade = dados.categoria === 'objeto' ? 'Objeto' : escaparHtml(dados.raridade || '');
    
    const colorRaridade = CORES_TEXTO_RARIDADE[dados.raridade] || '#333'; let imgHtml = ''; if (dados.imagem) { imgHtml = `<img src="${escaparHtml(dados.imagem)}" class="inv-item-real-img">`; } else { imgHtml = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:0.7rem;color:#777;">S/ IMG</div>`; }
    div.innerHTML = ` <div class="inv-main-row"> <div class="inv-img-wrapper" onclick="this.querySelector('input[type=file]').click()" title="Alterar Imagem"> ${imgHtml} <div class="inv-img-upload-icon">Trocar</div> <input type="file" accept="image/*" style="display:none;" onchange="uploadImagemItemInventario(event, this)"> </div> <div class="inv-info-col"> <div class="inv-nome-linha"> ${escaparHtml(dados.nome)} <span style="color:#aaa;">|</span> <span class="inv-raridade-text" style="color:${colorRaridade};">${rotuloRaridade}</span> </div> <div class="inv-stats-text">${escaparHtml(displayStats)}</div> </div> <div class="inv-contador-absolute"> <button onclick="alterarQtdInventario(this.closest('.inv-item'), 1)" class="btn-qtd-mini">+</button> <span class="inv-qtd-display">x${dados.qtd}</span> <button onclick="alterarQtdInventario(this.closest('.inv-item'), -1)" class="btn-qtd-mini">-</button> </div> </div> <div class="inv-desc-display">${escaparHtml(dados.desc || '')}</div> <div class="inv-footer"> <button type="button" onclick="abrirEditarItem(this)" class="btn-editar-item" aria-label="Editar item ${escaparHtml(dados.nome)}">Editar item</button> <button type="button" onclick="removerItemInventario(this)" class="btn-remover-mini">Remover item</button> </div> `; 
    container.appendChild(div); return div;
}

function uploadImagemItemInventario(event, inputEl) {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    const itemDiv = inputEl.closest('.inv-item'); const wrapper = inputEl.closest('.inv-img-wrapper');
    redimensionarImagem(file, 700, (base64) => abrirRecorteImagem(base64, null, wrapper, {
        aspectRatio: 1, titulo: 'Recortar imagem do item',
        aoConfirmar: (recortada) => {
            itemDiv.dataset.imagem = recortada;
            const oldImg = wrapper.querySelector('img'); const oldDiv = wrapper.querySelector('div:not(.inv-img-upload-icon)'); if(oldImg) oldImg.remove(); if(oldDiv) oldDiv.remove();
            const newImg = document.createElement('img'); newImg.src = recortada; newImg.className = 'inv-item-real-img'; newImg.style.width = '100%'; newImg.style.height = '100%'; newImg.style.objectFit = 'cover'; wrapper.insertBefore(newImg, wrapper.firstChild);
            for (const [id, nome] of Object.entries(slotAssignments)) { if(nome === itemDiv.dataset.nome) { renderizarSlot(id, nome); } }
            salvarAutomaticamente();
        }
    }));
}

function removerItemInventario(btn) {
    const itemDiv = btn.closest('.inv-item');
    if (!itemDiv) return;
    const nome = itemDiv.dataset.nome || 'este item';
    mostrarPopUpGrimorio({
        titulo: 'Remover item',
        mensagemHtml: `<p>Remover <strong>${escaparHtml(nome)}</strong> do inventário?</p><p>Ele também sai dos slots onde estiver equipado.</p>`,
        origem: btn,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Remover item', classe: 'grim-btn-perigo', acao: () => {
                for (let slot in slotAssignments) { if (slotAssignments[slot] === nome) { slotAssignments[slot] = ''; renderizarSlot(slot, ''); } }
                itemDiv.remove(); atualizarCarga(); salvarAutomaticamente(); mudarAbaInventario(currentInvTab);
            } }
        ]
    });
}
function alterarQtdInventario(itemDiv, valor) {
    let qtdAtual = (parseInt(itemDiv.dataset.qtd) || 0) + valor;
    if (qtdAtual <= 0) {
        const nome = itemDiv.dataset.nome || 'este item';
        mostrarPopUpGrimorio({
            titulo: 'Quantidade zerada',
            mensagemHtml: `<p><strong>${escaparHtml(nome)}</strong> chegou a zero. Remover do inventário?</p>`,
            origem: itemDiv.querySelector('.btn-qtd-mini'),
            botoes: [
                { rotulo: 'Manter com 1', classe: 'grim-btn-secundario', cancelar: true, acao: () => {
                    itemDiv.dataset.qtd = 1;
                    const disp = itemDiv.querySelector('.inv-qtd-display'); if (disp) disp.innerText = 'x1';
                    for (let slot in slotAssignments) { if (slotAssignments[slot] === nome) renderizarSlot(slot, nome); }
                    salvarAutomaticamente();
                } },
                { rotulo: 'Remover item', classe: 'grim-btn-perigo', acao: () => {
                    for (let slot in slotAssignments) { if (slotAssignments[slot] === nome) { slotAssignments[slot] = ''; renderizarSlot(slot, ''); } }
                    itemDiv.remove(); atualizarCarga(); salvarAutomaticamente(); mudarAbaInventario(currentInvTab);
                } }
            ]
        });
        return;
    }
    itemDiv.dataset.qtd = qtdAtual;
    itemDiv.querySelector('.inv-qtd-display').innerText = `x${qtdAtual}`;
    for (let slot in slotAssignments) { if (slotAssignments[slot] === itemDiv.dataset.nome) renderizarSlot(slot, itemDiv.dataset.nome); }
    salvarAutomaticamente();
}

// --- SLOTS E CONSUMÍVEIS ---
function gerarSlotConsumivelHTML(idSlot) {
    const div = document.createElement('div'); div.className = 'consumivel-compacto'; div.id = idSlot.replace('slot-cons', 'con-slot-');
    const numeroCons = (idSlot.match(/\d+/) || [''])[0];
    div.innerHTML = ` <div class="slot-wrapper-relative"> <button class="btn-fechar-slot" onclick="removerSlotConsumivel('${idSlot}', this)" title="Remover">x</button> <div class="equip-slot" onclick="cliqueSlot('consumivel', '${idSlot}')" id="${idSlot}"> <img src="" class="slot-img" alt=""> <span class="slot-placeholder" aria-hidden="true"></span> <span class="cons-qtd-badge" id="${idSlot.replace('slot-', 'qtd-')}">0</span> </div> </div> <span class="slot-caption"><span class="slot-label">Consumível ${numeroCons}</span><span class="slot-name-display" id="${idSlot.replace('slot-', 'name-')}">-</span></span> <button class="mod-btn btn-usar-mini" onclick="usarConsumivel('${idSlot}')">Usar</button> `;
    return div;
}

function adicionarNovoSlotConsumivel() {
    let maxIndex = 0; const regex = /slot-cons(\d+)/; for (const key in slotAssignments) { const match = key.match(regex); if (match) { const idx = parseInt(match[1]); if (idx > maxIndex) maxIndex = idx; } }
    const newIndex = maxIndex + 1; const newId = `slot-cons${newIndex}`; slotAssignments[newId] = '';
    const container = document.getElementById('consumiveis-grid'); container.appendChild(gerarSlotConsumivelHTML(newId)); salvarAutomaticamente();
}

function removerSlotConsumivel(idSlot, origem) {
    mostrarPopUpGrimorio({
        titulo: 'Remover atalho',
        mensagemHtml: '<p>Remover este slot de atalho de consumível?</p><p>O item continua no inventário.</p>',
        origem: origem || document.activeElement,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Remover atalho', classe: 'grim-btn-perigo', acao: () => {
                delete slotAssignments[idSlot];
                const wrapper = document.getElementById(idSlot.replace('slot-cons', 'con-slot-'));
                if (wrapper) wrapper.remove();
                salvarAutomaticamente();
            } }
        ]
    });
}

function renderizarSlotsConsumiveisIniciais() {
    const container = document.getElementById('consumiveis-grid'); if(!container) return; container.innerHTML = '';
    const consSlots = Object.keys(slotAssignments).filter(k => k.startsWith('slot-cons')).sort((a,b) => { return parseInt(a.replace('slot-cons','')) - parseInt(b.replace('slot-cons','')); });
    if (consSlots.length === 0) { ['slot-cons1', 'slot-cons2', 'slot-cons3'].forEach(id => { slotAssignments[id] = ''; container.appendChild(gerarSlotConsumivelHTML(id)); }); } 
    else { consSlots.forEach(id => { container.appendChild(gerarSlotConsumivelHTML(id)); }); }
}

function cliqueSlot(tipo, idSlot) { abrirSelecaoSlot(tipo, idSlot); }
function abrirSelecaoSlot(tipoFiltro, idSlot) {
    slotAtualParaSelecao = idSlot; const listaDiv = document.getElementById('lista-selecao-itens'); listaDiv.innerHTML = '';
    const btnDesequipar = document.createElement('button'); btnDesequipar.type = 'button'; btnDesequipar.className = 'item-selecao-row'; btnDesequipar.innerHTML = `<span><strong>Remover item do slot</strong></span>`; btnDesequipar.onclick = () => confirmarSelecaoSlot(''); listaDiv.appendChild(btnDesequipar);
    const todosItens = document.querySelectorAll('.inv-item'); let encontrou = false;
    todosItens.forEach(divItem => {
        const cat = divItem.dataset.categoria;
        if (cat === tipoFiltro || (tipoFiltro === 'arma' && cat === 'arma') || (tipoFiltro === 'consumivel' && cat === 'consumivel') || (tipoFiltro === 'acessorio' && (cat === 'acessorio' || cat === 'acessorio'))) {
            const nome = divItem.dataset.nome; const img = divItem.dataset.imagem; const qtd = divItem.dataset.qtd;
            const row = document.createElement('button'); row.type = 'button'; row.className = 'item-selecao-row'; let imgTag = img ? `<img src="${escaparHtml(img)}" class="item-selecao-img" alt="">` : `<span class="item-selecao-img" aria-hidden="true"></span>`;
            const detalheSel = divItem.dataset.categoria==='arma' ? 'Alcance '+alcanceItem({alcance:divItem.dataset.alcance,desc:divItem.dataset.desc})+' · Dominante '+rotuloDominanteItem({atributoDominante:divItem.dataset.atributodominante}) : textoBuffsItem({buffs:buffsDatasetItem(divItem),bonusDano:divItem.dataset.bonusdano,desc:divItem.dataset.desc}); row.innerHTML = `${imgTag} <div><strong>${escaparHtml(nome)}</strong> <span style="font-size:0.8rem;">(x${qtd})</span>${detalheSel?`<div style="font-size:0.8rem;color:#c9a876;">${escaparHtml(detalheSel)}</div>`:''}</div>`; row.setAttribute('aria-label', 'Equipar ' + nome); row.onclick = () => confirmarSelecaoSlot(nome); const btnEditarSlot = document.createElement('button'); btnEditarSlot.type = 'button'; btnEditarSlot.className = 'btn-editar-item btn-editar-item-slot'; btnEditarSlot.textContent = 'Editar item'; btnEditarSlot.setAttribute('aria-label', 'Editar item ' + nome); btnEditarSlot.onclick = (ev) => { ev.stopPropagation(); fecharSelecaoSlot(true); abrirEditarItem(divItem.querySelector('.btn-editar-item')); ultimoFocoModalItem = document.getElementById(idSlot) || ultimoFocoModalItem; }; const linhaSelecao = document.createElement('div'); linhaSelecao.className = 'item-selecao-linha'; linhaSelecao.appendChild(row); linhaSelecao.appendChild(btnEditarSlot); listaDiv.appendChild(linhaSelecao); encontrou = true;
        }
    });
    if (!encontrou) { const vazio = document.createElement('div'); vazio.className = 'selecao-vazia'; vazio.textContent = 'Nenhum item deste tipo no inventário ainda.'; listaDiv.appendChild(vazio); }
    ultimoFocoModal = document.activeElement;
    document.getElementById('modal-selecao-equip').style.display = 'flex';
    setTimeout(() => { const primeiro = listaDiv.querySelector('button'); if (primeiro) primeiro.focus(); }, 30);
}

function fecharSelecaoSlot(semDevolverFoco) {
    const modal = document.getElementById('modal-selecao-equip');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    if (!semDevolverFoco && ultimoFocoModal && document.contains(ultimoFocoModal)) ultimoFocoModal.focus();
}
// Recorte de imagem (retrato/corpo): usa Cropper.js quando o CDN carrega;
// sem ele, aplica a imagem redimensionada direto, sem travar o fluxo.
let recortePendente = null;
function abrirRecorteImagem(dataUrl, destinoId, origem, opcoes) {
    opcoes = opcoes || {};
    recortePendente = { destinoId, aoConfirmar: opcoes.aoConfirmar || null };
    ultimoFocoModal = origem || document.activeElement;
    const titulo = document.getElementById('cropper-titulo');
    if (titulo) titulo.textContent = opcoes.titulo || 'Ajustar imagem';
    const img = document.getElementById('image-to-crop');
    img.src = dataUrl;
    document.getElementById('cropper-modal').style.display = 'flex';
    if (cropperInstance) { cropperInstance.destroy(); cropperInstance = null; }
    const iniciar = () => {
        if (!recortePendente) return;
        if (typeof Cropper !== 'undefined') {
            cropperInstance = new Cropper(img, {
                aspectRatio: opcoes.aspectRatio || NaN, viewMode: 1, autoCropArea: 0.9,
                dragMode: 'move', zoomable: true, zoomOnWheel: true, zoomOnTouch: true,
                movable: true, cropBoxMovable: true, cropBoxResizable: true
            });
        } else {
            iniciarRecorteProprio(img, opcoes.aspectRatio || 1);
        }
    };
    if (img.complete && img.naturalWidth) iniciar(); else img.onload = iniciar;
    setTimeout(() => { const b = document.querySelector('#cropper-modal .grim-btn-primario'); if (b) b.focus(); }, 30);
}
function zoomRecorte(delta) {
    if (cropperInstance) cropperInstance.zoom(delta);
    else if (recorteProprio) aplicarZoomRecorteProprio(1 + delta);
}
// Recorte próprio (sem CDN): moldura fixa no centro, imagem arrasta e dá zoom.
let recorteProprio = null;
function iniciarRecorteProprio(img, aspectRatio) {
    const caixa = img.closest('.img-container-crop');
    if (!caixa || !img.naturalWidth) return;
    caixa.classList.add('recorte-proprio');
    let moldura = caixa.querySelector('.recorte-moldura');
    if (!moldura) { moldura = document.createElement('div'); moldura.className = 'recorte-moldura'; caixa.appendChild(moldura); }
    const larguraCaixa = caixa.clientWidth || 560, alturaCaixa = caixa.clientHeight || 420;
    let frameW = Math.min(larguraCaixa * 0.82, alturaCaixa * 0.9 * aspectRatio);
    let frameH = frameW / aspectRatio;
    const frameX = (larguraCaixa - frameW) / 2, frameY = (alturaCaixa - frameH) / 2;
    moldura.style.cssText = `left:${frameX}px;top:${frameY}px;width:${frameW}px;height:${frameH}px;`;
    const escalaMin = Math.max(frameW / img.naturalWidth, frameH / img.naturalHeight);
    recorteProprio = { img, caixa, aspectRatio, frameW, frameH, frameX, frameY,
        escala: escalaMin, escalaMin, x: 0, y: 0 };
    recorteProprio.x = frameX + (frameW - img.naturalWidth * escalaMin) / 2;
    recorteProprio.y = frameY + (frameH - img.naturalHeight * escalaMin) / 2;
    desenharRecorteProprio();
    if (!caixa.dataset.recorteLigado) {
        caixa.dataset.recorteLigado = '1';
        let arrastando = null;
        caixa.addEventListener('pointerdown', e => {
            if (!recorteProprio) return;
            arrastando = { px: e.clientX, py: e.clientY, x: recorteProprio.x, y: recorteProprio.y };
            caixa.setPointerCapture(e.pointerId);
        });
        caixa.addEventListener('pointermove', e => {
            if (!arrastando || !recorteProprio) return;
            recorteProprio.x = arrastando.x + (e.clientX - arrastando.px);
            recorteProprio.y = arrastando.y + (e.clientY - arrastando.py);
            desenharRecorteProprio();
        });
        const soltar = () => { arrastando = null; };
        caixa.addEventListener('pointerup', soltar);
        caixa.addEventListener('pointercancel', soltar);
        caixa.addEventListener('wheel', e => {
            if (!recorteProprio) return;
            e.preventDefault();
            aplicarZoomRecorteProprio(e.deltaY < 0 ? 1.1 : 0.9);
        }, { passive: false });
    }
}
function desenharRecorteProprio() {
    const r = recorteProprio; if (!r) return;
    const w = r.img.naturalWidth * r.escala, h = r.img.naturalHeight * r.escala;
    r.x = Math.min(r.frameX, Math.max(r.frameX + r.frameW - w, r.x));
    r.y = Math.min(r.frameY, Math.max(r.frameY + r.frameH - h, r.y));
    r.img.style.cssText = `position:absolute;left:0;top:0;max-width:none;transform-origin:0 0;` +
        `width:${r.img.naturalWidth}px;height:${r.img.naturalHeight}px;` +
        `transform:translate(${r.x}px,${r.y}px) scale(${r.escala});`;
}
function aplicarZoomRecorteProprio(fator) {
    const r = recorteProprio; if (!r) return;
    const nova = Math.min(r.escalaMin * 6, Math.max(r.escalaMin, r.escala * fator));
    const cx = r.frameX + r.frameW / 2, cy = r.frameY + r.frameH / 2;
    r.x = cx - (cx - r.x) * (nova / r.escala);
    r.y = cy - (cy - r.y) * (nova / r.escala);
    r.escala = nova;
    desenharRecorteProprio();
}
function resultadoRecorteProprio() {
    const r = recorteProprio; if (!r) return null;
    const sx = (r.frameX - r.x) / r.escala, sy = (r.frameY - r.y) / r.escala;
    const sw = r.frameW / r.escala, sh = r.frameH / r.escala;
    const canvas = document.createElement('canvas');
    canvas.width = 720; canvas.height = Math.round(720 / r.aspectRatio);
    canvas.getContext('2d').drawImage(r.img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
}
function limparRecorteProprio() {
    const caixa = document.querySelector('.img-container-crop');
    if (caixa) {
        caixa.classList.remove('recorte-proprio');
        const moldura = caixa.querySelector('.recorte-moldura');
        if (moldura) moldura.remove();
    }
    const img = document.getElementById('image-to-crop');
    if (img) img.removeAttribute('style');
    recorteProprio = null;
}
function fecharRecorte() {
    if (cropperInstance) { cropperInstance.destroy(); cropperInstance = null; }
    limparRecorteProprio();
    recortePendente = null;
    document.getElementById('cropper-modal').style.display = 'none';
    if (ultimoFocoModal && document.contains(ultimoFocoModal) && typeof ultimoFocoModal.focus === 'function') ultimoFocoModal.focus();
}
function cancelarRecorte() { fecharRecorte(); }
function confirmarRecorte() {
    if (!recortePendente) { fecharRecorte(); return; }
    const pendente = recortePendente;
    let resultado = document.getElementById('image-to-crop').src;
    if (recorteProprio) {
        resultado = resultadoRecorteProprio() || resultado;
    } else if (cropperInstance) {
        const canvas = cropperInstance.getCroppedCanvas({ maxWidth: 900, maxHeight: 900 });
        if (canvas) resultado = canvas.toDataURL('image/jpeg', 0.85);
    }
    fecharRecorte();
    if (pendente.aoConfirmar) pendente.aoConfirmar(resultado);
    else {
        const destino = pendente.destinoId ? document.getElementById(pendente.destinoId) : null;
        if (destino) destino.src = resultado;
        salvarAutomaticamente();
    }
}

function confirmarSelecaoSlot(nomeItem) {
    if (!slotAtualParaSelecao) return;
    if (slotAtualParaSelecao === 'slot-arma1') {
        const itemInv = Array.from(document.querySelectorAll('.inv-item')).find(i => i.dataset.nome === nomeItem);
        if (itemInv && itemInv.dataset.duasmaos === "true") {
            if (slotAssignments['slot-arma2'] && slotAssignments['slot-arma2'] !== 'BLOQUEADO (2 Mãos)') { avisoGrimorio('Mão esquerda ocupada', '<p>Desequipe a <strong>Mão Esquerda</strong> antes de usar uma arma de duas mãos.</p>'); return; }
            slotAssignments['slot-arma1'] = nomeItem; slotAssignments['slot-arma2'] = 'BLOQUEADO (2 Mãos)';
            renderizarSlot('slot-arma1', nomeItem); renderizarSlot('slot-arma2', 'BLOQUEADO (2 Mãos)');
            fecharSelecaoSlot(true); atualizarSistemaCompleto(); salvarAutomaticamente(); return;
        } 
        if (slotAssignments['slot-arma2'] === 'BLOQUEADO (2 Mãos)') { slotAssignments['slot-arma2'] = ''; renderizarSlot('slot-arma2', ''); }
    }
    if (slotAtualParaSelecao === 'slot-arma2') { if (slotAssignments['slot-arma1']) { const arma1 = Array.from(document.querySelectorAll('.inv-item')).find(i => i.dataset.nome === slotAssignments['slot-arma1']); if (arma1 && arma1.dataset.duasmaos === "true") { avisoGrimorio('Arma de duas mãos', '<p>A <strong>Mão Direita</strong> está com uma arma de duas mãos, então a esquerda fica bloqueada.</p>'); return; } } }
    slotAssignments[slotAtualParaSelecao] = nomeItem; renderizarSlot(slotAtualParaSelecao, nomeItem); fecharSelecaoSlot(true); atualizarSistemaCompleto(); salvarAutomaticamente();
}

function rotuloDoSlot(idSlot) {
    if (idSlot === 'slot-arma1') return 'Mão D.';
    if (idSlot === 'slot-arma2') return 'Mão E.';
    if (idSlot === 'slot-armadura') return 'Traje';
    if (idSlot === 'slot-acessorio') return 'Acessório';
    const mag = idSlot.match(/slot-magico(\d+)/); if (mag) return 'Mágico ' + mag[1];
    const cons = idSlot.match(/slot-cons(\d+)/); if (cons) return 'Consumível ' + cons[1];
    return 'Slot';
}

function renderizarSlot(idSlot, nomeItem) {
    const slotEl = document.getElementById(idSlot); if(!slotEl) return;
    const imgEl = slotEl.querySelector('.slot-img'); const placeholderEl = slotEl.querySelector('.slot-placeholder');
    const nameDisplay = document.getElementById(idSlot.replace('slot-', 'name-')); const qtdDisplay = document.getElementById(idSlot.replace('slot-', 'qtd-'));
    if (slotEl._tippy) { slotEl._tippy.destroy(); }
    if (nomeItem === 'BLOQUEADO (2 Mãos)') { imgEl.style.display = 'none'; placeholderEl.textContent = ''; placeholderEl.style.display = 'block'; slotEl.classList.add('slot-bloqueado'); slotEl.classList.remove('slot-vazio','slot-sem-imagem'); slotEl.title = 'Slot bloqueado pela arma de duas mãos'; slotEl.setAttribute('aria-label', slotEl.title); if(nameDisplay) { nameDisplay.innerText = "(2 Mãos)"; nameDisplay.title = 'Slot bloqueado pela arma de duas mãos'; } slotEl.style.backgroundColor = "#331111"; tippy(slotEl, { content: "Slot bloqueado pela arma de duas mãos", theme: 'translucent' }); return; } else { slotEl.style.backgroundColor = ""; slotEl.classList.remove('slot-bloqueado'); }
    if (!nomeItem) { imgEl.style.display = 'none'; imgEl.removeAttribute('src'); placeholderEl.textContent = ''; placeholderEl.style.display = 'block'; slotEl.classList.add('slot-vazio'); slotEl.classList.remove('slot-sem-imagem'); slotEl.title = rotuloDoSlot(idSlot) + ' (vazio)'; slotEl.setAttribute('aria-label', slotEl.title); if(nameDisplay) { nameDisplay.innerText = '-'; nameDisplay.title = ''; } if(qtdDisplay) qtdDisplay.innerText = '0'; return; }
    const itemInv = Array.from(document.querySelectorAll('.inv-item')).find(i => i.dataset.nome === nomeItem);
    if (itemInv) {
        const imgSrc = itemInv.dataset.imagem; const qtd = itemInv.dataset.qtd; const desc = itemInv.dataset.desc || "Sem descrição"; const raridade = itemInv.dataset.raridade || "Comum"; const extra = [itemInv.dataset.extra ? `(${itemInv.dataset.extra})` : '', itemInv.dataset.categoria==='arma' ? 'Alcance '+alcanceItem({alcance:itemInv.dataset.alcance,desc:itemInv.dataset.desc})+' · Dominante '+rotuloDominanteItem({atributoDominante:itemInv.dataset.atributodominante}) : '', textoBuffsItem({buffs:buffsDatasetItem(itemInv),bonusDano:itemInv.dataset.bonusdano,desc:itemInv.dataset.desc})].filter(Boolean).join(' · '); const corRaridade = CORES_TEXTO_RARIDADE[raridade] || '#fff';
        placeholderEl.textContent = ''; placeholderEl.removeAttribute('title');
        if (imgSrc) { imgEl.src = imgSrc; imgEl.alt = nomeItem; imgEl.style.display = 'block'; placeholderEl.style.display = 'none'; slotEl.classList.remove('slot-vazio','slot-sem-imagem'); } else { imgEl.style.display = 'none'; imgEl.removeAttribute('src'); placeholderEl.style.display = 'block'; slotEl.classList.add('slot-sem-imagem'); slotEl.classList.remove('slot-vazio'); }
        slotEl.title = nomeItem; slotEl.setAttribute('aria-label', nomeItem);
        if(nameDisplay) { nameDisplay.innerText = nomeItem; nameDisplay.title = nomeItem; } if(qtdDisplay) { qtdDisplay.innerText = qtd; qtdDisplay.title = 'Quantidade: ' + qtd; }
        const htmlTooltip = ` <div style="text-align: center; min-width: 200px; max-width: 300px;"> <strong style="color: var(--cor-destaque); font-size: 1rem; display:block; margin-bottom:2px;">${escaparHtml(nomeItem)}</strong> <span style="font-size: 0.8rem; color: #ccc;">${escaparHtml(extra)}</span> <div style="font-size: 0.75rem; color: ${corRaridade}; margin-bottom: 5px; font-weight: bold;">${raridade}</div> <hr style="border-color: #555; margin: 4px 0;"> <div style="font-size: 0.85rem; text-align: left; line-height: 1.4; white-space: pre-wrap; word-wrap: break-word; color: #e0e0e0;">${escaparHtml(desc)}</div> </div> `;
        tippy(slotEl, { content: htmlTooltip, allowHTML: true, theme: 'translucent', animation: 'scale', placement: 'top', maxWidth: 350 });
    } else { imgEl.style.display = 'none'; imgEl.removeAttribute('src'); placeholderEl.textContent = ''; placeholderEl.removeAttribute('title'); placeholderEl.style.display = 'block'; slotEl.classList.add('slot-sem-imagem'); slotEl.classList.remove('slot-vazio'); slotEl.title = nomeItem; slotEl.setAttribute('aria-label', nomeItem); if(nameDisplay) { nameDisplay.innerText = `${nomeItem} (?)`; nameDisplay.title = nomeItem; } tippy(slotEl, { content: "Item não encontrado no inventário", theme: 'translucent' }); }
    
    calcularStatusDerivados(); // GATILHO AUTOMÁTICO
}

function usarConsumivel(idSlot) {
    const nomeItem = slotAssignments[idSlot]; if (!nomeItem) { avisoGrimorio('Slot vazio', '<p>Este atalho ainda não tem item. Toque no slot para escolher um consumível.</p>'); return; }
    const itemInv = Array.from(document.querySelectorAll('.inv-item')).find(i => i.dataset.nome === nomeItem);
    if (itemInv) { alterarQtdInventario(itemInv, -1); setTimeout(() => renderizarSlot(idSlot, nomeItem), 100); } else { avisoGrimorio('Item não encontrado', '<p>Este consumível não está mais no inventário.</p>'); }
}

// --- INSPIRAÇÃO E DADO DO DIA ---
// Inspiração: presente do mestre por interpretação/ideia boa; usa como
// quiser, só avisar. Dado do dia: 1 rerolagem ou gastar num teste;
// renova depois de 24h ou na próxima sessão (botão Renovar).
window.inspiracaoAtual = 0;
window.dadoDiaUsadoEm = 0;
const DADO_DIA_MS_FICHA = 24*60*60*1000;
function dadoDiaDisponivelFicha(agora){
    return !window.dadoDiaUsadoEm || (agora==null?Date.now():agora) - window.dadoDiaUsadoEm >= DADO_DIA_MS_FICHA;
}
function atualizarInspiracaoDadoDia(){
    const el = document.getElementById('inspiracao-atual');
    if (el) el.innerText = Math.max(0, parseInt(window.inspiracaoAtual)||0);
    const disp = dadoDiaDisponivelFicha();
    const estado = document.getElementById('dado-dia-estado');
    if (estado) estado.innerText = disp ? 'disponível' : 'usado (renova em 24h/sessão)';
    const btn = document.getElementById('btn-usar-dado-dia');
    if (btn) btn.disabled = !disp;
}
function alterarInspiracao(delta){
    window.inspiracaoAtual = Math.max(0, (parseInt(window.inspiracaoAtual)||0) + delta);
    atualizarInspiracaoDadoDia();
    if (typeof salvarAutomaticamente === 'function') salvarAutomaticamente();
}
function usarInspiracaoFicha(){
    if (!(parseInt(window.inspiracaoAtual)>0)) return false;
    window.inspiracaoAtual = parseInt(window.inspiracaoAtual)-1;
    atualizarInspiracaoDadoDia();
    if (typeof salvarAutomaticamente === 'function') salvarAutomaticamente();
    return true;
}
function usarDadoDiaFicha(){
    if (!dadoDiaDisponivelFicha()) return false;
    window.dadoDiaUsadoEm = Date.now();
    atualizarInspiracaoDadoDia();
    if (typeof salvarAutomaticamente === 'function') salvarAutomaticamente();
    return true;
}
function renovarDadoDiaFicha(){
    window.dadoDiaUsadoEm = 0;
    atualizarInspiracaoDadoDia();
    if (typeof salvarAutomaticamente === 'function') salvarAutomaticamente();
    return true;
}

// --- GERAR E APLICAR DADOS ---
function gerarObjetoFicha() {
    const dados = {
        docId: docIdAtual,
        nome: document.getElementById('nome-personagem-input').value,
        cabecalho: {
            titulo: document.getElementById('cabecalho-titulo') ? document.getElementById('cabecalho-titulo').value : '',
            talento: document.getElementById('cabecalho-talento').value,
            ascensao: document.getElementById('cabecalho-ascensao').value,
            racial: document.getElementById('cabecalho-racial').value,
            info: document.getElementById('cabecalho-info').value
        },
        imagem: document.getElementById('char-image-display').src,
        imagemCorpo: document.getElementById('full-body-img').src,
        slotAssignments: slotAssignments, 
        notasCombate: document.getElementById('notas-combate') ? document.getElementById('notas-combate').value : '',
        titulosPericias: {
            principal: document.getElementById('titulo-principal').value,
            secundaria: document.getElementById('titulo-secundaria').value,
            terciaria: document.getElementById('titulo-terciaria').value
        },
        personalizacao: window.GrimorioPreferencias ? GrimorioPreferencias.personagem() : { cor:'', aro:'', moldura:'simples', fundo:'obsidiana', fraseToken:'' },
        recursosAtuais: window.recursosAtuais,
        inspiracao: Math.max(0, parseInt(window.inspiracaoAtual)||0),
        dadoDia: { usadoEm: Math.max(0, parseFloat(window.dadoDiaUsadoEm)||0) },
        hpAtual: document.getElementById('hp-atual').innerText, maxHP: document.getElementById('hp-max').innerText,
        mpAtual: document.getElementById('mp-atual').innerText, maxMP: document.getElementById('mp-max').innerText,
        stAtual: document.getElementById('st-atual').innerText, maxST: document.getElementById('st-max').innerText,
        psiAtual: document.getElementById('psi-atual').innerText, maxPSI: document.getElementById('psi-max').innerText,
        iniciativa: (() => { let v = 0; document.querySelectorAll('.battle-group').forEach(g => { if (g.querySelector('label') && g.querySelector('label').innerText.includes('Iniciativa')) v = g.querySelector('input').value; }); return v; })(),
        atributos: {}, ordemAtributos: ordemAtualAtributos(), ordemAtributosTravada, batalha: {}, batalhaExtras: [], pericias: { principal: [], secundaria: [], terciaria: [] }, skills: [], inventario: [] 
    };
    
    document.querySelectorAll('.atributo-row').forEach(row => { dados.atributos[row.dataset.nome] = { valor: parseInt(row.querySelector('.atributo-input').value) || 0, uso: parseInt(row.querySelector('.treino-contador').innerText) || 0 }; });
    document.querySelectorAll('.batalha-input').forEach(input => { 
        if(!input.closest('.status-extra-wrapper')) { dados.batalha[input.dataset.id] = input.value; }
    });
    document.querySelectorAll('.status-extra-wrapper').forEach(wrapper => {
        const nome = wrapper.querySelector('.status-nome-editavel').value;
        const valor = wrapper.querySelector('.batalha-input').value;
        dados.batalhaExtras.push({ nome, valor });
    });
    ['principal', 'secundaria', 'terciaria'].forEach(cat => { document.getElementById(`pericias-${cat}`).querySelectorAll('.pericia-item').forEach(item => { dados.pericias[cat].push({ nome: item.querySelector('.pericia-nome').value, raridade: item.querySelector('.pericia-raridade').value, custo: item.dataset.custo }); }); });
    skillsOrdenadas().forEach(item => { 
        const mods = []; 
        item.querySelectorAll('.modifier-entry').forEach(entry => { mods.push(Object.assign({ categoria: entry.dataset.category, nome: entry.dataset.modName, categoriaResolvida: entry.dataset.categoriaResolvida || entry.dataset.category, nomeResolvido: entry.dataset.nomeResolvido || entry.dataset.modName, rep: parseInt(entry.dataset.repetitions), baseCost: entry.dataset.baseCost === '' ? null : parseFloat(entry.dataset.baseCost) }, entry.dataset.modoPontos ? { modo: entry.dataset.modoPontos } : {})); }); 
        const isBuffAtivo = item.querySelector('.chk-buff-ativo') ? item.querySelector('.chk-buff-ativo').checked : false;
        let funcoesSalvas = []; try { funcoesSalvas = funcoesSkillValidas(JSON.parse(item.dataset.funcoes || '[]')); } catch(e) {}
        dados.skills.push({ id: item.dataset.skillId || novoIdSkill(), ordem: ordemSkill(item), nome: item.querySelector('.skill-nome').value, raridade: item.querySelector('.skill-raridade-select').value, tipo: item.dataset.tipo, custoRecurso: item.dataset.recurso, descricao: item.querySelector('.skill-descricao-habilidade')?.value || '', descricaoTecnica: item.querySelector('.skill-descricao').value, funcoes: funcoesSalvas, dadosDano: item.dataset.dadosDanoLegado || '', modificadores: mods, isBuffAtivo: isBuffAtivo, fixada: item.dataset.fixada === '1', ordemFavorita: Number.isFinite(parseFloat(item.dataset.ordemFavorita)) ? parseFloat(item.dataset.ordemFavorita) : null }); 
    });
    document.querySelectorAll('.inv-item').forEach(item => { 
        dados.inventario.push({ categoria: item.dataset.categoria, raridade: item.dataset.raridade, nome: item.dataset.nome, qtd: item.dataset.qtd, desc: item.dataset.desc, extra: item.dataset.extra, tipoDano: item.dataset.tipodano || '', bonusDano: parseInt(item.dataset.bonusdano) || 0, buffs: buffsDatasetItem(item), alcance: parseInt(item.dataset.alcance) || '', atributoDominante: item.dataset.atributodominante || '', imagem: item.dataset.imagem, duasMaos: item.dataset.duasmaos, efeitoConsumivel: efeitoDatasetItem(item) }); 
    });
    return dados;
}

function aplicarDadosNaTela(dados) {
    carregandoFicha = true;
    try {
    if (dados.docId) { docIdAtual = dados.docId; } else { docIdAtual = null; }
    assinaturaUltimaSalvaNuvem = null; // quem abre/salva define a assinatura certa depois
    document.getElementById('nome-personagem-input').value = dados.nome || '';
    if (typeof atualizarInicialAvatar === 'function') atualizarInicialAvatar();
    document.getElementById('char-image-display').src = dados.imagem || 'https://via.placeholder.com/150/000000/FFFFFF?text=Avatar';
    document.getElementById('full-body-img').src = dados.imagemCorpo || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22450%22%3E%3Crect width=%22200%22 height=%22450%22 fill=%22%2326221d%22/%3E%3Ccircle cx=%22100%22 cy=%22120%22 r=%2252%22 fill=%22none%22 stroke=%22%23ffb347%22 stroke-width=%224%22/%3E%3Ctext x=%22100%22 y=%22142%22 font-size=%2264%22 text-anchor=%22middle%22 fill=%22%23ffb347%22 font-family=%22Georgia%22%3ES%3C/text%3E%3Cpath d=%22M100 190 L100 330 M55 240 L145 240 M100 330 L62 420 M100 330 L138 420%22 stroke=%22%23ffb347%22 stroke-width=%227%22 stroke-linecap=%22round%22 fill=%22none%22/%3E%3C/svg%3E';
    if(document.getElementById('titulo-principal')) document.getElementById('titulo-principal').value = (dados.titulosPericias && dados.titulosPericias.principal) || ''; if(document.getElementById('titulo-secundaria')) document.getElementById('titulo-secundaria').value = (dados.titulosPericias && dados.titulosPericias.secundaria) || ''; if(document.getElementById('titulo-terciaria')) document.getElementById('titulo-terciaria').value = (dados.titulosPericias && dados.titulosPericias.terciaria) || '';
    { const cab = dados.cabecalho || {}; dados.cabecalho = cab; if(document.getElementById('cabecalho-titulo')) document.getElementById('cabecalho-titulo').value = dados.cabecalho.titulo || ""; atualizarTituloPersonagem(); if(document.getElementById('cabecalho-talento')) document.getElementById('cabecalho-talento').value = dados.cabecalho.talento || ""; if(document.getElementById('cabecalho-ascensao')) document.getElementById('cabecalho-ascensao').value = dados.cabecalho.ascensao || ""; if(document.getElementById('cabecalho-racial')) document.getElementById('cabecalho-racial').value = dados.cabecalho.racial || ""; if(document.getElementById('cabecalho-info')) document.getElementById('cabecalho-info').value = dados.cabecalho.info || ""; document.querySelectorAll('.auto-resize').forEach(el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }); }
    if (window.GrimorioPreferencias) GrimorioPreferencias.definirPersonagem(dados.personalizacao || {}, { semSalvar:true });
    window.inspiracaoAtual = Math.max(0, parseInt(dados.inspiracao)||0);
    window.dadoDiaUsadoEm = Math.max(0, parseFloat(dados.dadoDia && dados.dadoDia.usadoEm)||0);
    atualizarInspiracaoDadoDia();
    if (dados.recursosAtuais) { window.recursosAtuais = dados.recursosAtuais; } else if (dados.hpAtual !== undefined) { window.recursosAtuais = { hp: parseInt(dados.hpAtual) || 0, st: parseInt(dados.stAtual) || 0, mp: parseInt(dados.mpAtual) || 0, psi: parseInt(dados.psiAtual) || 0 }; } else { window.recursosAtuais = null; }
    const ordemSalvaAtributos = Array.isArray(dados.ordemAtributos) ? dados.ordemAtributos : (Array.isArray(dados.atributos) ? dados.atributos.map(a => a && a.nome).filter(Boolean) : null); aplicarOrdemAtributos(ordemSalvaAtributos); aplicarTravaOrdemAtributos(dados.ordemAtributosTravada !== false); if (Array.isArray(dados.atributos)) { const obj = {}; dados.atributos.forEach(a => { if (a && a.nome) obj[a.nome] = { valor: parseInt(a.valor) || 0, uso: parseInt(a.uso) || 0 }; }); dados.atributos = obj; } if (dados.atributos) { document.querySelectorAll('.atributo-row').forEach(row => { const nomeAttr = row.dataset.nome; if (dados.atributos[nomeAttr]) { let valor = typeof dados.atributos[nomeAttr] === 'object' ? dados.atributos[nomeAttr].valor : dados.atributos[nomeAttr]; let uso = typeof dados.atributos[nomeAttr] === 'object' ? dados.atributos[nomeAttr].uso : 0; row.querySelector('.atributo-input').value = valor; row.querySelector('.treino-contador').innerText = uso; } }); }
    ['principal', 'secundaria', 'terciaria'].forEach(cat => { const container = document.getElementById(`pericias-${cat}`); container.innerHTML = ''; if(dados.pericias && dados.pericias[cat]) dados.pericias[cat].forEach(p => { const novo = criarPericiaElement(cat, p); container.appendChild(novo); calcularCustoPericia(novo.querySelector('.pericia-raridade')); }); });
    document.getElementById('container-visualizacao').innerHTML = ''; document.getElementById('skills-storage').innerHTML = ''; const containerSkills = document.getElementById('container-visualizacao'); const idsSkills = new Set(); if(dados.skills) dados.skills.forEach((s,indice) => { const copia = Object.assign({}, s); if (!copia.id || idsSkills.has(copia.id)) copia.id = novoIdSkill(); idsSkills.add(copia.id); if (!Number.isFinite(parseFloat(copia.ordem))) copia.ordem = indice; containerSkills.appendChild(criarSkillElement(copia)); }); organizarSkillsVisualmente();
    const invContainer = document.getElementById('inventario-container'); invContainer.innerHTML = ''; if(dados.inventario) { dados.inventario.forEach(item => criarElementoItem(invContainer, item)); }
    if (Array.isArray(dados.batalha) && !dados.batalhaExtras) { dados.batalhaExtras = dados.batalha; dados.batalha = {}; } document.querySelectorAll('.batalha-input').forEach(input => { if(input.dataset.id && !input.closest('.status-extra-wrapper')) input.value = (dados.batalha && dados.batalha[input.dataset.id]) || ''; });
    
    const containerExtras = document.getElementById('grid-status-extras');
    if (containerExtras) { containerExtras.innerHTML = ''; if (dados.batalhaExtras && Array.isArray(dados.batalhaExtras)) { dados.batalhaExtras.forEach(item => { adicionarStatusExtra(item.nome, item.valor); }); } }

    if (dados.slotAssignments) { slotAssignments = Object.assign({ 'slot-arma1':'', 'slot-arma2':'', 'slot-armadura':'', 'slot-acessorio':'', 'slot-magico1':'', 'slot-magico2':'', 'slot-magico3':'', 'slot-magico4':'', 'slot-magico5':'', 'slot-cons1':'', 'slot-cons2':'', 'slot-cons3':'' }, dados.slotAssignments); renderizarSlotsConsumiveisIniciais(); setTimeout(() => { for (const [id, nome] of Object.entries(slotAssignments)) { renderizarSlot(id, nome); } }, 100); } else { renderizarSlotsConsumiveisIniciais(); }
    if (document.getElementById('notas-combate')) document.getElementById('notas-combate').value = dados.notasCombate || '';
    mudarAbaInventario('equipado'); 
    setTimeout(() => { atualizarSistemaCompleto(); calcularStatusDerivados(); }, 500);
    } finally { carregandoFicha = false; }
}

// --- FIREBASE (conta e nuvem reais) ---
// Salvar atualiza o mesmo documento (mesmo id), sem duplicar; criar ficha
// nova nunca sobrescreve as salvas. Sem login, nada finge ter ido à nuvem.
const firebaseConfig = { apiKey: "AIzaSyB4tfFp463ZwSHTW22uiyV35GwdlCEgk8k", authDomain: "ficha-rpg-3112e.firebaseapp.com", projectId: "ficha-rpg-3112e", storageBucket: "ficha-rpg-3112e.firebasestorage.app", messagingSenderId: "1009323913618", appId: "1:1009323913618:web:202ed84838549bf990514b" };
let usuarioAtual = null;
let auth = null; let db = null;
if (typeof firebase !== 'undefined') {
    if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
    auth = firebase.auth(); db = firebase.firestore();
    auth.onAuthStateChanged((user) => { const novoUid = user ? user.uid : null; if (autosaveInicialCarregado && novoUid !== uidAutosaveAtual) trocarAutosaveParaUid(novoUid); usuarioAtual = user || null; if (user) { document.getElementById('login-modal').style.display = 'none'; } else if (!new URLSearchParams(location.search).get('carta')) document.getElementById('login-modal').style.display = 'flex'; });
} else {
    console.warn('Firebase não carregou (CDN indisponível): a ficha funciona neste aparelho, sem nuvem.');
}
let ultimoFocoModal = null;
let listaNuvemCache = []; // fichas da conta: [{ id, nome, atualizadoEm, dados }]

function fecharMenuFicha() {
    const menu = document.getElementById('menu-dropdown');
    if (menu) menu.classList.remove('show');
    const btn = document.getElementById('btn-menu-ficha');
    if (btn) btn.setAttribute('aria-expanded', 'false');
}
document.addEventListener('click', e => {
    const menu = document.getElementById('menu-dropdown');
    if (!menu || !menu.classList.contains('show')) return;
    if (!e.target.closest('.dropdown-menu-container')) fecharMenuFicha();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenuFicha(); });

// ---------- Pop-up genérico do tema (substitui alert/confirm/prompt) ----------
let grimModalEstado = null;
function mostrarPopUpGrimorio(opcoes) {
    const overlay = document.getElementById('grim-modal');
    if (!overlay) return;
    ultimoFocoModal = opcoes.origem || document.activeElement;
    document.getElementById('grim-modal-titulo').textContent = opcoes.titulo || 'Aviso';
    const sub = document.getElementById('grim-modal-sub');
    sub.textContent = opcoes.subtitulo || '';
    sub.hidden = !opcoes.subtitulo;
    document.getElementById('grim-modal-corpo').innerHTML = opcoes.mensagemHtml || '';
    const campoWrap = document.getElementById('grim-modal-campo-wrap');
    const campo = document.getElementById('grim-modal-campo');
    const campoErro = document.getElementById('grim-modal-campo-erro');
    campoErro.hidden = true; campo.removeAttribute('aria-invalid');
    if (opcoes.campo) {
        campoWrap.hidden = false;
        document.getElementById('grim-modal-campo-rotulo').textContent = opcoes.campo.rotulo || 'Nome';
        campo.value = opcoes.campo.valor || '';
        campo.placeholder = opcoes.campo.placeholder || '';
    } else {
        campoWrap.hidden = true; campo.value = '';
    }
    const botoesDiv = document.getElementById('grim-modal-botoes');
    botoesDiv.innerHTML = '';
    const botoes = (opcoes.botoes && opcoes.botoes.length) ? opcoes.botoes : [{ rotulo: 'Entendi', classe: 'grim-btn-primario' }];
    grimModalEstado = { botoes, campoObrigatorio: !!(opcoes.campo && opcoes.campo.obrigatorio) };
    botoes.forEach((b, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'grim-btn ' + (b.classe || 'grim-btn-secundario');
        btn.textContent = b.rotulo;
        btn.dataset.grimBotao = String(i);
        btn.addEventListener('click', () => acionarBotaoPopUp(i));
        botoesDiv.appendChild(btn);
    });
    document.getElementById('grim-modal-fechar').onclick = () => acionarBotaoPopUp(indiceCancelarPopUp());
    overlay.style.display = 'flex';
    setTimeout(() => {
        if (opcoes.campo) { campo.focus(); campo.select(); }
        else {
            const primario = botoesDiv.querySelector('.grim-btn-primario') || botoesDiv.querySelector('button');
            if (primario) primario.focus();
        }
    }, 30);
}
function indiceCancelarPopUp() {
    if (!grimModalEstado) return -1;
    const i = grimModalEstado.botoes.findIndex(b => b.cancelar);
    return i >= 0 ? i : grimModalEstado.botoes.length - 1;
}
function fecharPopUpGrimorio() {
    const overlay = document.getElementById('grim-modal');
    if (overlay) overlay.style.display = 'none';
    grimModalEstado = null;
    if (ultimoFocoModal && document.contains(ultimoFocoModal) && typeof ultimoFocoModal.focus === 'function') ultimoFocoModal.focus();
}
function acionarBotaoPopUp(indice) {
    if (!grimModalEstado || indice < 0) { fecharPopUpGrimorio(); return; }
    const botao = grimModalEstado.botoes[indice];
    const campo = document.getElementById('grim-modal-campo');
    const valorCampo = campo ? campo.value.trim() : '';
    if (botao.exigeCampo && grimModalEstado.campoObrigatorio && !valorCampo) {
        const erro = document.getElementById('grim-modal-campo-erro');
        erro.textContent = 'Preencha este campo para continuar.';
        erro.hidden = false;
        campo.setAttribute('aria-invalid', 'true');
        campo.focus();
        return;
    }
    const acao = botao.acao;
    fecharPopUpGrimorio();
    if (typeof acao === 'function') acao(valorCampo);
}
(function ligarPopUpGenerico() {
    const overlay = document.getElementById('grim-modal');
    if (!overlay) return;
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) acionarBotaoPopUp(indiceCancelarPopUp()); });
    document.addEventListener('keydown', e => {
        if (overlay.style.display === 'none') return;
        if (e.key === 'Escape') { e.preventDefault(); acionarBotaoPopUp(indiceCancelarPopUp()); }
        else if (e.key === 'Enter' && e.target.id === 'grim-modal-campo') {
            e.preventDefault();
            const i = grimModalEstado ? grimModalEstado.botoes.findIndex(b => b.exigeCampo) : -1;
            acionarBotaoPopUp(i >= 0 ? i : 0);
        }
    });
})();
function avisoGrimorio(titulo, mensagemHtml, origem) {
    mostrarPopUpGrimorio({ titulo, mensagemHtml, origem, botoes: [{ rotulo: 'Entendi', classe: 'grim-btn-primario', cancelar: true }] });
}

// ---------- Fichas salvas na nuvem (Firestore) ----------
function normalizarParaAssinatura(valor, chave) {
    if (valor === null || valor === undefined) return null;
    if (Array.isArray(valor)) return valor.map(v => normalizarParaAssinatura(v, chave));
    if (typeof valor === 'object') {
        const saida = {};
        Object.keys(valor).sort().forEach(k => {
            if (['docId','hpAtual','maxHP','mpAtual','maxMP','stAtual','maxST','psiAtual','maxPSI'].includes(k)) return;
            saida[k] = normalizarParaAssinatura(valor[k], k);
        });
        return saida;
    }
    if (typeof valor === 'string') {
        let s = valor.trim();
        // placeholder de retrato/corpo muda de forma ao abrir (relativo/absoluto/inicial): não é alteração
        if ((chave === 'imagem' || chave === 'imagemCorpo') &&
            (s.includes('via.placeholder.com') || s.startsWith('data:image/svg+xml'))) return '';
        if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
        if (s === 'true') return true;
        if (s === 'false') return false;
        return s;
    }
    return valor;
}
function assinaturaFicha(dados) {
    let obj = dados;
    if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch (e) { return obj; } }
    return JSON.stringify(normalizarParaAssinatura(obj || {}));
}
function fichaAtualConfereComRegistro(registro) {
    if (!registro || registro.id !== docIdAtual) return false;
    try { return assinaturaFicha(gerarObjetoFicha()) === assinaturaFicha(registro.dados); }
    catch (e) { return false; }
}
function fichaAtualEstaLimpa() {
    const nome = (document.getElementById('nome-personagem-input').value || '').trim();
    const temConteudo = nome ||
        document.querySelectorAll('.skill-item').length > 0 ||
        document.querySelectorAll('.inv-item').length > 0 ||
        document.querySelectorAll('.pericia-item').length > 0;
    return !temConteudo;
}
function fichaAtualTemAlteracoesNaoSalvas() {
    if (fichaAtualEstaLimpa()) return false;
    if (!docIdAtual) return true;
    const atual = assinaturaFicha(gerarObjetoFicha());
    if (assinaturaUltimaSalvaNuvem) return atual !== assinaturaUltimaSalvaNuvem;
    const registro = (typeof listaNuvemCache !== 'undefined' ? listaNuvemCache : []).find(f => f.id === docIdAtual);
    if (registro && atual === assinaturaFicha(registro.dados)) {
        assinaturaUltimaSalvaNuvem = atual;
        try { localStorage.setItem(ASSINATURA_NUVEM_KEY, JSON.stringify({ docId: docIdAtual, assinatura: atual })); } catch (e) {}
        return false;
    }
    return true;
}
function nomeFichaAtual() {
    return (document.getElementById('nome-personagem-input').value || '').trim();
}

function popupPrecisaLogin(origem, acaoTexto) {
    mostrarPopUpGrimorio({
        titulo: 'Entrar para usar a nuvem',
        mensagemHtml: `<p>Para ${acaoTexto} é preciso estar logado na sua conta.</p><p>A ficha da tela continua guardada neste aparelho pelo salvamento automático, mas <strong>não foi para a nuvem</strong>.</p>`,
        origem,
        botoes: [
            { rotulo: 'Agora não', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Salvar arquivo (.json)', classe: 'grim-btn-secundario', acao: () => baixarFicha() },
            { rotulo: 'Entrar na conta', classe: 'grim-btn-primario', acao: () => abrirModalLogin(origem) }
        ]
    });
}


function salvarFichaAtual(origem, depois) {
    fecharMenuFicha();
    const nome = nomeFichaAtual();
    if (!nome) {
        mostrarPopUpGrimorio({
            titulo: 'Salvar ficha',
            subtitulo: 'Dê um nome ao personagem para guardar esta ficha.',
            campo: { rotulo: 'Nome do personagem', placeholder: 'Nome do personagem', obrigatorio: true },
            origem,
            botoes: [
                { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
                { rotulo: 'Salvar ficha', classe: 'grim-btn-primario', exigeCampo: true, acao: valor => {
                    document.getElementById('nome-personagem-input').value = valor;
                    salvarFichaAtual(origem, depois);
                } }
            ]
        });
        return;
    }
    if (!usuarioAtual || !db) { popupPrecisaLogin(origem, 'salvar esta ficha na nuvem'); return; }
    const dados = gerarObjetoFicha();
    dados.docId = docIdAtual;
    const tamanhoFicha = new Blob([JSON.stringify(dados)]).size;
    if (tamanhoFicha > 950000) {
        avisoGrimorio('Ficha grande demais para a nuvem',
            `<p>A ficha está com ${(tamanhoFicha/1024).toFixed(0)} KB e o limite da nuvem é de cerca de 1 MB. Provavelmente são as imagens (retrato, corpo inteiro ou itens).</p><p>Troque por imagens menores e tente de novo. Nada foi apagado: a ficha continua na tela e neste aparelho.</p>`, origem);
        return;
    }
    if (docIdAtual && uidDonoDocAtual !== usuarioAtual.uid) { docIdAtual = null; uidDonoDocAtual = null; assinaturaUltimaSalvaNuvem = null; } // ficha de outra conta vira cópia, nunca update alheio
    const uidSalvar = usuarioAtual.uid;
    const jaExistia = !!docIdAtual;
    const btn = (origem && origem.tagName === 'BUTTON') ? origem : null;
    const textoBtn = btn ? btn.innerText : '';
    if (btn) { btn.disabled = true; btn.innerText = 'Salvando...'; }
    const payload = { nome_personagem: nome, dados: JSON.stringify(dados), data_atualizacao: firebase.firestore.FieldValue.serverTimestamp() };
    const promessa = jaExistia
        ? db.collection('fichas').doc(docIdAtual).update(payload).then(() => docIdAtual)
        : db.collection('fichas').add(Object.assign({ uid_dono: usuarioAtual.uid }, payload)).then(docRef => docRef.id);
    promessa.then(id => {
        if (!usuarioAtual || usuarioAtual.uid !== uidSalvar) return; // conta trocou com salvar em voo
        docIdAtual = id; uidDonoDocAtual = uidSalvar;
        assinaturaUltimaSalvaNuvem = assinaturaFicha(gerarObjetoFicha());
        salvarAutomaticamente();
        const registro = { id, nome, atualizadoEm: new Date(), dados: JSON.stringify(gerarObjetoFicha()) };
        const indice = listaNuvemCache.findIndex(f => f.id === id);
        if (indice >= 0) listaNuvemCache[indice] = registro; else listaNuvemCache.unshift(registro);
        renderizarListaNuvem();
        atualizarCartaCompartilhadaNuvem();
        if (typeof depois === 'function') { depois(registro); return; }
        mostrarPopUpGrimorio({
            titulo: 'Ficha salva na nuvem',
            mensagemHtml: `<p><strong>${escaparHtml(nome)}</strong> ${jaExistia ? 'foi atualizada' : 'foi salva'} na sua conta.</p><p>Salvar de novo atualiza esta mesma ficha, sem criar cópia.</p>`,
            origem,
            botoes: [
                { rotulo: 'Ver fichas salvas', classe: 'grim-btn-secundario', acao: () => abrirModalNuvem(origem) },
                { rotulo: 'Continuar', classe: 'grim-btn-primario', cancelar: true }
            ]
        });
    }).catch(error => {
        avisoGrimorio('Não deu para salvar na nuvem',
            `<p>${escaparHtml(error && error.message ? error.message : 'Erro inesperado ao salvar.')}</p><p>Nada foi apagado: a ficha continua na tela e guardada neste aparelho.</p>`, origem);
    }).finally(() => { if (btn) { btn.disabled = false; btn.innerText = textoBtn; } });
}
function salvarNovaFichaNuvem(origem) { salvarFichaAtual(origem || document.getElementById('btn-salvar-ficha-nuvem')); }

function fichaEmBranco() {
    const atributo = () => ({ valor: 1, uso: 0 });
    return {
        docId: null,
        nome: '',
        cabecalho: { titulo: '', talento: '', ascensao: '', racial: '', info: '' },
        imagem: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22150%22 height=%22150%22%3E%3Crect width=%22150%22 height=%22150%22 fill=%22%2326221d%22/%3E%3Ctext x=%2275%22 y=%2298%22 font-size=%2264%22 text-anchor=%22middle%22 fill=%22%23ffb347%22 font-family=%22Georgia%22%3E%3F%3C/text%3E%3C/svg%3E',
        imagemCorpo: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22450%22%3E%3Crect width=%22200%22 height=%22450%22 fill=%22%2326221d%22/%3E%3Ccircle cx=%22100%22 cy=%22120%22 r=%2252%22 fill=%22none%22 stroke=%22%23ffb347%22 stroke-width=%224%22/%3E%3Ctext x=%22100%22 y=%22142%22 font-size=%2264%22 text-anchor=%22middle%22 fill=%22%23ffb347%22 font-family=%22Georgia%22%3E%3F%3C/text%3E%3Cpath d=%22M100 190 L100 330 M55 240 L145 240 M100 330 L62 420 M100 330 L138 420%22 stroke=%22%23ffb347%22 stroke-width=%227%22 stroke-linecap=%22round%22 fill=%22none%22/%3E%3C/svg%3E',
        ordemAtributosTravada: true,
        personalizacao: { cor:'', aro:'', moldura:'simples', fundo:'obsidiana', fraseToken:'' },
        inspiracao: 0,
        dadoDia: { usadoEm: 0 },
        titulosPericias: { principal: 'Perícias Principais', secundaria: 'Perícias Secundárias', terciaria: 'Perícias Terciárias' },
        recursosAtuais: null,
        iniciativa: '',
        atributos: { Forca: atributo(), Destreza: atributo(), Agilidade: atributo(), Resistencia: atributo(), 'Espírito': atributo(), Carisma: atributo(), Inteligencia: atributo() },
        pericias: { principal: [], secundaria: [], terciaria: [] },
        skills: [],
        inventario: [],
        slotAssignments: {},
        batalha: {}, batalhaExtras: [], notasCombate: ''
    };
}
function aplicarFichaNova() {
    fecharModalNuvem(true);
    aplicarDadosNaTela(fichaEmBranco());
    atualizarSistemaCompleto();
    salvarAutomaticamente();
    const nome = document.getElementById('nome-personagem-input');
    if (nome) { nome.focus(); }
    avisoGrimorio('Ficha nova criada', '<p>Ficha limpa, do zero: nome, retrato, atributos, perícias, skills, inventário e slots zerados.</p><p>As fichas já salvas na nuvem continuam guardadas em <strong>Fichas salvas na nuvem</strong>.</p>', document.getElementById('btn-criar-ficha-topo'));
}
function criarNovaFicha(origem) {
    fecharMenuFicha();
    if (!fichaAtualTemAlteracoesNaoSalvas()) {
        mostrarPopUpGrimorio({
            titulo: 'Criar ficha nova',
            mensagemHtml: '<p>Começar uma ficha do zero? A ficha atual sai da tela e entra uma limpa.</p><p>As fichas já salvas na nuvem não são apagadas nem sobrescritas.</p>',
            origem,
            botoes: [
                { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
                { rotulo: 'Criar ficha nova', classe: 'grim-btn-primario', acao: aplicarFichaNova }
            ]
        });
        return;
    }
    const nome = nomeFichaAtual() || 'a ficha atual';
    mostrarPopUpGrimorio({
        titulo: 'Criar ficha nova',
        mensagemHtml: `<p><strong>${escaparHtml(nome)}</strong> tem alterações que ainda não foram salvas na nuvem.</p><p>Salve antes para não perder nada, ou crie a nova mesmo assim.</p>`,
        origem,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Criar mesmo assim', classe: 'grim-btn-perigo', acao: aplicarFichaNova },
            { rotulo: 'Salvar antes e criar', classe: 'grim-btn-primario', acao: () => salvarFichaAtual(origem, aplicarFichaNova) }
        ]
    });
}

function abrirModalNuvem(origem) {
    fecharMenuFicha();
    if (!usuarioAtual || !db) { popupPrecisaLogin(origem, 'ver as fichas salvas na nuvem'); return; }
    ultimoFocoModal = origem || document.getElementById('btn-salvar-ficha-topo');
    document.getElementById('nuvem-modal').style.display = 'flex';
    listarFichasNuvem();
    setTimeout(() => { const b = document.getElementById('btn-salvar-ficha-nuvem'); if (b) b.focus(); }, 30);
}
function fecharModalNuvem(semDevolverFoco) {
    const modal = document.getElementById('nuvem-modal');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    if (!semDevolverFoco && ultimoFocoModal && document.contains(ultimoFocoModal)) ultimoFocoModal.focus();
}
function listarFichasNuvem() {
    if (!usuarioAtual || !db) return;
    const listaDiv = document.getElementById('lista-fichas-nuvem');
    if (listaDiv) listaDiv.innerHTML = '<div class="nuvem-vazia">Carregando suas fichas...</div>';
    const guardar = (querySnapshot) => {
        listaNuvemCache = [];
        querySnapshot.forEach((doc) => {
            const ficha = doc.data() || {};
            let atualizadoEm = null;
            if (ficha.data_atualizacao && ficha.data_atualizacao.toDate) atualizadoEm = ficha.data_atualizacao.toDate();
            listaNuvemCache.push({ id: doc.id, nome: ficha.nome_personagem || 'Sem nome', atualizadoEm, dados: ficha.dados });
        });
        renderizarListaNuvem();
    };
    db.collection('fichas').where('uid_dono', '==', usuarioAtual.uid).orderBy('data_atualizacao', 'desc').get()
        .then(guardar)
        .catch((error) => {
            console.warn('Falha na ordenação, tentando sem ordem...', error);
            db.collection('fichas').where('uid_dono', '==', usuarioAtual.uid).get()
                .then(guardar)
                .catch((e2) => { if (listaDiv) listaDiv.innerHTML = '<div class="nuvem-vazia">Erro ao listar: ' + escaparHtml(e2.message) + '</div>'; });
        });
}
function atualizarTituloPersonagem() {
    const campo = document.getElementById('cabecalho-titulo');
    const display = document.getElementById('titulo-personagem-display');
    if (!display) return;
    const titulo = campo ? campo.value.trim() : '';
    display.textContent = titulo;
    display.hidden = !titulo;
}
const FAIXAS_RARIDADE_PERSONAGEM = [
    { minimo: 3.5, nome: 'Mítico', faixa: 'nível 3,5 ou mais' },
    { minimo: 3.0, nome: 'Lendário', faixa: 'nível 3,0 até menos de 3,5' },
    { minimo: 2.5, nome: 'Épico', faixa: 'nível 2,5 até menos de 3,0' },
    { minimo: 2.0, nome: 'Raríssimo', faixa: 'nível 2,0 até menos de 2,5' },
    { minimo: 1.5, nome: 'Raro', faixa: 'nível 1,5 até menos de 2,0' },
    { minimo: 1.0, nome: 'Incomum', faixa: 'nível 1,0 até menos de 1,5' },
    { minimo: 0.5, nome: 'Comum', faixa: 'nível 0,5 até menos de 1,0' }
];
function raridadeAutomaticaPersonagem(nivel) {
    const n = Number(nivel);
    if (!Number.isFinite(n) || n < 0.5) return null;
    return FAIXAS_RARIDADE_PERSONAGEM.find(f => n >= f.minimo) || null;
}
function formatarNivelPersonagem(nivel) {
    return Number(nivel).toFixed(2).replace('.', ',');
}
function atualizarRaridadePersonagemAuto(somaAtributos) {
    const caixa = document.getElementById('raridade-personagem-auto');
    const conta = document.getElementById('raridade-personagem-conta');
    if (!caixa || !conta) return;
    let soma = Number(somaAtributos);
    if (!Number.isFinite(soma)) {
        soma = 0;
        document.querySelectorAll('.atributo-row .atributo-input').forEach(input => { soma += parseInt(input.value) || 0; });
    }
    const nivel = soma / PONTOS_POR_NIVEL_FLOAT;
    const raridade = raridadeAutomaticaPersonagem(nivel);
    caixa.textContent = raridade ? raridade.nome : 'Sem raridade ainda';
    caixa.classList.toggle('sem-raridade', !raridade);
    conta.textContent = raridade
        ? `Automática: ${soma} de atributos ÷ 70 = nível ${formatarNivelPersonagem(nivel)} · faixa ${raridade.faixa}.`
        : `Automática: ${soma} de atributos ÷ 70 = nível ${formatarNivelPersonagem(nivel)} · abaixo de 0,5 ainda não tem raridade.`;
}
function nivelDaFichaSalva(dados) {
    const attrs = (dados && dados.atributos) || {};
    let soma = 0;
    Object.values(attrs).forEach(a => { soma += parseInt(a && typeof a === 'object' ? a.valor : a) || 0; });
    if (!soma) return null;
    return Math.max(0.01, soma / PONTOS_POR_NIVEL_FLOAT);
}
function svgInicialAvatar(letra) {
    return 'data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='150' height='150'><rect width='150' height='150' fill='#26221d'/><text x='75' y='95' font-size='64' text-anchor='middle' fill='#ffb347' font-family='Georgia'>" + letra + '</text></svg>');
}
function atualizarInicialAvatar() {
    const img = document.getElementById('char-image-display');
    const nome = (document.getElementById('nome-personagem-input')?.value || '').trim();
    if (!img) return;
    const atual = img.getAttribute('src') || '';
    if (atual.startsWith('data:image/svg+xml') || atual.includes('via.placeholder.com'))
        img.src = svgInicialAvatar((nome.charAt(0) || '?').toUpperCase());
}
document.addEventListener('input', (e) => { if (e.target && e.target.id === 'nome-personagem-input') atualizarInicialAvatar(); });
function retratoDaFichaSalva(dados) {
    const img = dados && dados.imagem;
    if (!img || typeof img !== 'string') return '';
    if (img.includes('via.placeholder.com') || img.includes('%3E%3F%3C') || img.includes('>?<')) return '';
    if (img.startsWith('data:image/svg+xml')) return ''; // placeholder com inicial: carta usa a inicial do nome
    return img;
}
function renderizarListaNuvem() {
    const listaDiv = document.getElementById('lista-fichas-nuvem');
    if (!listaDiv) return;
    const info = document.getElementById('nuvem-atual-info');
    if (info) {
        const nome = nomeFichaAtual();
        info.innerHTML = nome
            ? `Na tela agora: <strong>${escaparHtml(nome)}</strong>${fichaAtualTemAlteracoesNaoSalvas() ? ' · alterações ainda não salvas na nuvem' : ' · salva na nuvem'}`
            : 'Na tela agora: ficha nova, ainda sem nome.';
    }
    const lista = listaNuvemCache;
    listaDiv.innerHTML = '';
    if (!lista.length) {
        listaDiv.innerHTML = '<div class="nuvem-vazia">Nenhuma ficha salva ainda.<br>Use <strong>Salvar ficha atual</strong> para guardar a primeira.</div>';
        return;
    }
    lista.forEach(registro => {
        const item = document.createElement('div');
        item.className = 'nuvem-item' + (registro.id === docIdAtual ? ' atual' : '');
        const data = registro.atualizadoEm ? new Date(registro.atualizadoEm).toLocaleString('pt-BR') : 'sem data';
        let dadosSalvos = registro.dados || {};
        if (typeof dadosSalvos === 'string') { try { dadosSalvos = JSON.parse(dadosSalvos); } catch (e) { dadosSalvos = {}; } }
        const cabSalvo = dadosSalvos.cabecalho || {};
        const tituloSalvo = (cabSalvo.titulo || '').trim();
        const nivelSalvo = nivelDaFichaSalva(dadosSalvos);
        const raridadeAutomatica = raridadeAutomaticaPersonagem(nivelSalvo);
        const retratoSalvo = retratoDaFichaSalva(dadosSalvos);
        const inicial = (registro.nome || '?').trim().charAt(0).toUpperCase() || '?';
        item.innerHTML = `
            ${retratoSalvo
                ? `<img class="nuvem-item-retrato" src="${escaparHtml(retratoSalvo)}" alt="Retrato de ${escaparHtml(registro.nome || 'personagem')}">`
                : `<span class="nuvem-item-retrato nuvem-item-sem-retrato" aria-hidden="true">${escaparHtml(inicial)}</span>`}
            <div class="nuvem-item-info">
                <span class="nuvem-item-nome">${escaparHtml(registro.nome || 'Sem nome')}${registro.id === docIdAtual ? '<span class="nuvem-selo-atual">Atual</span>' : ''}</span>
                ${tituloSalvo ? `<span class="nuvem-item-titulo">${escaparHtml(tituloSalvo)}</span>` : '<span class="nuvem-item-titulo nuvem-item-sem-titulo">Sem título</span>'}
                <span class="nuvem-item-selos">
                    ${nivelSalvo !== null ? `<span class="nuvem-selo">Nv. ${nivelSalvo.toFixed(2)}</span>` : ''}
                    ${raridadeAutomatica ? `<span class="nuvem-selo nuvem-selo-raridade">${escaparHtml(raridadeAutomatica.nome)}</span>` : ''}
                </span>
                <span class="nuvem-item-data">Salva em ${escaparHtml(data)}</span>
            </div>
            <div class="nuvem-item-acoes">
                <button type="button" class="grim-btn grim-btn-primario" data-abrir-ficha="${escaparHtml(registro.id)}">Abrir</button>
                <button type="button" class="grim-btn grim-btn-perigo" data-excluir-ficha="${escaparHtml(registro.id)}" aria-label="Excluir ${escaparHtml(registro.nome || 'ficha')}">Excluir</button>
            </div>`;
        listaDiv.appendChild(item);
    });
    listaDiv.querySelectorAll('[data-abrir-ficha]').forEach(btn => btn.addEventListener('click', () => carregarDaNuvem(btn.dataset.abrirFicha, btn)));
    listaDiv.querySelectorAll('[data-excluir-ficha]').forEach(btn => btn.addEventListener('click', () => deletarDaNuvem(btn.dataset.excluirFicha, btn)));
}
function abrirFichaSalva(registro) {
    let dados;
    try {
        dados = (typeof registro.dados === 'string') ? JSON.parse(registro.dados) : JSON.parse(JSON.stringify(registro.dados));
    } catch (e) {
        avisoGrimorio('Não deu para abrir', `<p>Erro ao ler os dados desta ficha: ${escaparHtml(e.message)}</p>`, document.getElementById('btn-salvar-ficha-topo'));
        return;
    }
    dados.docId = registro.id;
    uidDonoDocAtual = usuarioAtual ? usuarioAtual.uid : null;
    fecharModalNuvem(true);
    aplicarDadosNaTela(dados);
    atualizarSistemaCompleto();
    assinaturaUltimaSalvaNuvem = assinaturaFicha(gerarObjetoFicha());
    salvarAutomaticamente();
    avisoGrimorio('Ficha aberta', `<p><strong>${escaparHtml(registro.nome || 'Ficha')}</strong> está na tela.</p>`, document.getElementById('btn-salvar-ficha-topo'));
}

function tentarAbrirFichaSalva(registro, origem) {
    if (registro.id === docIdAtual && !fichaAtualTemAlteracoesNaoSalvas()) { fecharModalNuvem(); return; }
    if (!fichaAtualTemAlteracoesNaoSalvas()) { abrirFichaSalva(registro); return; }
    const nome = nomeFichaAtual() || 'a ficha atual';
    mostrarPopUpGrimorio({
        titulo: 'Abrir ficha salva',
        mensagemHtml: `<p><strong>${escaparHtml(nome)}</strong> tem alterações ainda não salvas na nuvem.</p><p>Abrir <strong>${escaparHtml(registro.nome || 'a ficha salva')}</strong> troca o que está na tela.</p>`,
        origem,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Abrir mesmo assim', classe: 'grim-btn-perigo', acao: () => abrirFichaSalva(registro) },
            { rotulo: 'Salvar antes e abrir', classe: 'grim-btn-primario', acao: () => salvarFichaAtual(origem, () => abrirFichaSalva(registro)) }
        ]
    });
}
function carregarDaNuvem(id, origem) {
    const registro = listaNuvemCache.find(f => f.id === id);
    if (registro) { tentarAbrirFichaSalva(registro, origem); return; }
    if (!db) { avisoGrimorio('Ficha não encontrada', '<p>Essa ficha não está mais na lista de salvas.</p>', origem); return; }
    db.collection('fichas').doc(id).get().then((doc) => {
        if (!doc.exists) { avisoGrimorio('Ficha não encontrada', '<p>Essa ficha não está mais na nuvem.</p>', origem); listarFichasNuvem(); return; }
        const ficha = doc.data() || {};
        tentarAbrirFichaSalva({ id: doc.id, nome: ficha.nome_personagem || 'Sem nome', dados: ficha.dados }, origem);
    }).catch(e => avisoGrimorio('Erro de conexão', `<p>${escaparHtml(e.message)}</p>`, origem));
}
function deletarDaNuvem(id, origem) {
    const registro = listaNuvemCache.find(f => f.id === id);
    mostrarPopUpGrimorio({
        titulo: 'Excluir ficha salva',
        mensagemHtml: `<p>Excluir <strong>${escaparHtml(registro ? registro.nome : 'esta ficha')}</strong> da nuvem?</p><p>${id === docIdAtual ? 'Ela continua aberta na tela; salvar de novo guarda uma nova cópia.' : 'Isso não mexe na ficha que está na tela.'}</p>`,
        origem,
        botoes: [
            { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Excluir ficha', classe: 'grim-btn-perigo', acao: () => {
                db.collection('fichas').doc(id).delete().then(() => {
                    listaNuvemCache = listaNuvemCache.filter(f => f.id !== id);
                    if (docIdAtual === id) { docIdAtual = null; uidDonoDocAtual = null; assinaturaUltimaSalvaNuvem = null; salvarAutomaticamente(); }
                    renderizarListaNuvem();
                }).catch(e => avisoGrimorio('Não deu para excluir', `<p>${escaparHtml(e.message)}</p>`, origem));
            } }
        ]
    });
}

// ---------- Login (Firebase Auth) ----------
function abrirModalLogin(origem) {
    fecharMenuFicha();
    ultimoFocoModal = origem || document.getElementById('btn-menu-ficha');
    const erro = document.getElementById('msg-erro');
    if (erro) erro.hidden = true;
    document.getElementById('login-modal').style.display = 'flex';
    setTimeout(() => { const e = document.getElementById('email-input'); if (e) e.focus(); }, 30);
}
function fecharModalLogin() {
    const modal = document.getElementById('login-modal');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    if (ultimoFocoModal && document.contains(ultimoFocoModal)) ultimoFocoModal.focus();
}
function mostrarErroLogin(texto) {
    const erro = document.getElementById('msg-erro');
    if (erro) { erro.textContent = texto; erro.hidden = false; }
}
function traduzirErroAuth(e) {
    const cod = (e && e.code) || '', msg = (e && e.message) || String(e || '');
    if (/invalid-email/.test(cod+msg)) return 'E-mail inválido: confira o endereço digitado.';
    if (/email-already-in-use/.test(cod+msg)) return 'Esse e-mail já tem conta. Use Entrar em vez de criar.';
    if (/weak-password/.test(cod+msg)) return 'Senha fraca: use pelo menos 6 caracteres.';
    if (/missing-password|invalid-credential|wrong-password|user-not-found/.test(cod+msg)) return 'E-mail ou senha não conferem. Confira e tente de novo.';
    if (/too-many-requests/.test(cod+msg)) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.';
    if (/network|offline/i.test(cod+msg)) return 'Sem conexão com o servidor de login. Confira a internet e tente de novo.';
    return 'Não deu para concluir agora. Confira os dados e tente de novo.';
}
function fazerLogin() {
    if (!auth) { mostrarErroLogin('O login não carregou (sem internet, o Firebase não vem). Você pode continuar offline neste aparelho.'); return; }
    const email = document.getElementById('email-input').value.trim();
    const pass = document.getElementById('senha-input').value.trim();
    if (!email || !pass) { mostrarErroLogin('Preencha e-mail e senha para entrar.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { mostrarErroLogin('E-mail inválido: confira o endereço digitado.'); return; }
    auth.signInWithEmailAndPassword(email, pass)
        .then(() => { document.getElementById('senha-input').value = ''; fecharModalLogin(); })
        .catch((error) => { mostrarErroLogin(traduzirErroAuth(error)); });
}
function criarConta() {
    if (!auth) { mostrarErroLogin('O login não carregou (sem internet, o Firebase não vem). Você pode continuar offline neste aparelho.'); return; }
    const email = document.getElementById('email-input').value.trim();
    const pass = document.getElementById('senha-input').value.trim();
    if (!email || !pass) { mostrarErroLogin('Preencha E-mail e Senha.'); return; }
    auth.createUserWithEmailAndPassword(email, pass)
        .then(() => { document.getElementById('senha-input').value = ''; fecharModalLogin(); })
        .catch((error) => { mostrarErroLogin(traduzirErroAuth(error)); });
}
function fazerLogout(origem) {
    fecharMenuFicha();
    if (!usuarioAtual || !auth) {
        mostrarPopUpGrimorio({
            titulo: 'Sair da conta',
            mensagemHtml: '<p>Você não está logado agora. A ficha da tela continua guardada neste aparelho.</p>',
            origem,
            botoes: [
                { rotulo: 'Voltar', classe: 'grim-btn-secundario', cancelar: true },
                { rotulo: 'Entrar na conta', classe: 'grim-btn-primario', acao: () => abrirModalLogin(origem) }
            ]
        });
        return;
    }
    auth.signOut().then(() => {
        listaNuvemCache = [];
        avisoGrimorio('Desconectado', '<p>Você saiu da conta. A ficha da tela continua guardada neste aparelho; para salvar na nuvem, entre de novo.</p>', origem);
    }).catch(e => avisoGrimorio('Não deu para sair', `<p>${escaparHtml(e.message)}</p>`, origem));
}

// Esc / clique fora nos modais da ficha (o de item já tinha o seu)
(function ligarModaisFicha() {
    const mapa = [
        ['nuvem-modal', () => fecharModalNuvem()],
        ['login-modal', () => fecharModalLogin()],
        ['modal-selecao-equip', () => fecharSelecaoSlot()],
        ['cropper-modal', () => cancelarRecorte()]
    ];
    mapa.forEach(([id, fechar]) => {
        const modal = document.getElementById(id);
        if (!modal) return;
        modal.addEventListener('mousedown', e => { if (e.target === modal) fechar(); });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && modal.style.display !== 'none') { e.preventDefault(); fechar(); }
        });
    });
})();

window.addEventListener('DOMContentLoaded', () => { carregarDadosAutomaticos(); document.querySelectorAll('input, textarea, select').forEach(el => { if (el.classList.contains('atributo-input')) return; el.addEventListener('input', salvarAutomaticamente); el.addEventListener('change', salvarAutomaticamente); }); document.querySelectorAll('.auto-resize').forEach(textarea => { textarea.addEventListener('input', function() { this.style.height = 'auto'; this.style.height = (this.scrollHeight) + 'px'; }); }); organizarSkillsVisualmente(); atualizarSistemaCompleto(); });

// --- EXPORTAR / IMPORTAR / D20 ---
function baixarFicha() {
    fecharMenuFicha();
    const dados = gerarObjetoFicha();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
    a.download = (dados.nome || 'Ficha') + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    avisoGrimorio('Arquivo gerado', `<p>O arquivo <strong>${escaparHtml(a.download)}</strong> foi gerado para download.</p><p>Ele guarda a ficha inteira e pode ser carregado de volta pelo Menu.</p>`, document.getElementById('btn-menu-ficha'));
}
function aplicarFichaCarregada(dados) {
    dados = Object.assign({}, dados, { docId: null }); uidDonoDocAtual = null; // arquivo importado é cópia
    aplicarDadosNaTela(dados);
    atualizarSistemaCompleto();
    salvarAutomaticamente();
    avisoGrimorio('Ficha carregada', `<p><strong>${escaparHtml(dados.nome || 'Ficha')}</strong> foi carregada do arquivo e está na tela.</p><p>Para guardar nas fichas salvas, use <strong>Salvar ficha</strong>.</p>`, document.getElementById('btn-menu-ficha'));
}
function carregarFicha(event) {
    const file = event.target.files[0];
    event.target.value = '';
    fecharMenuFicha();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        let dados;
        try { dados = JSON.parse(e.target.result); }
        catch (err) {
            avisoGrimorio('Arquivo não reconhecido', `<p>Não deu para ler este arquivo como ficha.</p><p>${escaparHtml(err.message)}</p>`, document.getElementById('btn-menu-ficha'));
            return;
        }
        if (!fichaAtualTemAlteracoesNaoSalvas()) { aplicarFichaCarregada(dados); return; }
        const nome = nomeFichaAtual() || 'a ficha atual';
        mostrarPopUpGrimorio({
            titulo: 'Carregar arquivo',
            mensagemHtml: `<p><strong>${escaparHtml(nome)}</strong> tem alterações ainda não salvas.</p><p>Carregar <strong>${escaparHtml(dados.nome || 'a ficha do arquivo')}</strong> troca o que está na tela.</p>`,
            origem: document.getElementById('btn-menu-ficha'),
            botoes: [
                { rotulo: 'Cancelar', classe: 'grim-btn-secundario', cancelar: true },
                { rotulo: 'Carregar mesmo assim', classe: 'grim-btn-perigo', acao: () => aplicarFichaCarregada(dados) },
                { rotulo: 'Salvar antes e carregar', classe: 'grim-btn-primario', acao: () => salvarFichaAtual(document.getElementById('btn-menu-ficha'), () => aplicarFichaCarregada(dados)) }
            ]
        });
    };
    reader.readAsText(file);
}
function rolarD20(origem) {
    const resultado = Math.floor(Math.random() * 20) + 1;
    let extra = '';
    if (resultado === 20) extra = '<p><strong>Crítico!</strong></p>';
    else if (resultado === 1) extra = '<p><strong>Falha!</strong></p>';
    mostrarPopUpGrimorio({
        titulo: 'Rolagem de d20',
        mensagemHtml: `<div class="grim-modal-resultado">${resultado}</div>${extra}`,
        origem: origem || document.querySelector('.dice-btn'),
        botoes: [
            { rotulo: 'Fechar', classe: 'grim-btn-secundario', cancelar: true },
            { rotulo: 'Rolar de novo', classe: 'grim-btn-primario', acao: () => rolarD20(origem) }
        ]
    });
}
async function gerarImagemIA() {
    const nome = document.getElementById('modal-inv-nome').value; const descGeral = document.getElementById('modal-inv-desc').value; const descVisual = document.getElementById('modal-img-prompt') ? document.getElementById('modal-img-prompt').value : ""; const tipo = document.getElementById('modal-inv-categoria').value; const btn = document.getElementById('btn-gerar-ia');
    if (!nome) { mostrarErroModalItem('Digite o nome do item primeiro para gerar a imagem.', 'modal-inv-nome'); return; } const textoOriginal = btn.innerText; btn.innerText = "Criando imagem..."; btn.disabled = true; let textoParaIA = ""; if (descVisual && descVisual.trim() !== "") { textoParaIA = descVisual; } else { textoParaIA = `${nome}, ${descGeral}`; } const promptBase = `RPG item icon, ${tipo}, ${textoParaIA}, white background, fantasy art style, high quality, 2d game asset, no text, centered, full color`; const promptEncoded = encodeURIComponent(promptBase); const seed = Math.floor(Math.random() * 999999); const url = `https://image.pollinations.ai/prompt/${promptEncoded}?width=256&height=256&seed=${seed}&model=nanobanana-pro&nologo=true`;
    try { const response = await fetch(url); if (!response.ok) throw new Error("Erro na API"); const blob = await response.blob(); const reader = new FileReader(); reader.onloadend = function() { redimensionarImagem(new File([blob], "ia.jpg"), 150, (base64) => { tempItemImage = base64; mostrarPreview(tempItemImage); finalizarBotao(btn, textoOriginal); }); }; reader.readAsDataURL(blob); } catch (error) { tempItemImage = url; mostrarPreview(url); finalizarBotao(btn, textoOriginal); }
}
function mostrarPreview(src) { const imgPreview = document.getElementById('modal-img-preview'); const boxPreview = document.getElementById('modal-img-preview-box'); imgPreview.src = src; boxPreview.style.display = 'flex'; }
function finalizarBotao(btn, texto) { btn.innerText = texto; btn.disabled = false; }
function atualizarGrafico() { const ctx = document.getElementById('graficoAtributos'); if (!ctx) return; const dados = [ getAttrValue("Forca"), getAttrValue("Destreza"), getAttrValue("Agilidade"), getAttrValue("Resistencia"), getAttrValue("Espírito"), getAttrValue("Carisma"), getAttrValue("Inteligencia") ]; if (graficoInstance) { graficoInstance.data.datasets[0].data = dados; graficoInstance.update(); return; } if (typeof Chart === 'undefined') return; graficoInstance = new Chart(ctx, { type: 'radar', data: { labels: ['FOR', 'DES', 'AGI', 'RES', 'ESP', 'CAR', 'INT'], datasets: [{ label: 'Nível', data: dados, backgroundColor: 'rgba(255, 122, 26, 0.28)', borderColor: '#ff7a1a', borderWidth: 2, pointBackgroundColor: '#ffb347', pointBorderColor: '#0a0a0a' }] }, options: { scales: { r: { angleLines: { color: 'rgba(243,233,220,0.25)' }, grid: { color: 'rgba(243,233,220,0.14)' }, pointLabels: { color: '#ffb347', font: { size: 13, family: 'Crimson Pro', weight: '700' } }, ticks: { display: false }, suggestedMin: 0, suggestedMax: 10 } }, plugins: { legend: { display: false } } } }); }
function gerarPDF() {
    fecharMenuFicha();
    const elemento = document.querySelector('.book') || document.body;
    if (typeof html2pdf === 'undefined') {
        avisoGrimorio('PDF indisponível agora', '<p>A biblioteca de PDF não carregou (sem internet, ela não vem).</p><p>A ficha continua salva neste aparelho; tente de novo com internet.</p>', document.getElementById('btn-menu-ficha'));
        return;
    }
    const nome = nomeFichaAtual() || 'Grimorio';
    avisoGrimorio('Gerando PDF', `<p>Preparando o PDF de <strong>${escaparHtml(nome)}</strong>. O download começa em instantes.</p>`, document.getElementById('btn-menu-ficha'));
    const opt = { margin: [5, 5, 5, 5], filename: nome + '.pdf', image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2, backgroundColor: '#14100c', useCORS: true }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' } };
    html2pdf().set(opt).from(elemento).save().catch(err => {
        avisoGrimorio('Não deu para gerar o PDF', `<p>${escaparHtml(err && err.message ? err.message : 'Erro inesperado ao gerar o PDF.')}</p>`, document.getElementById('btn-menu-ficha'));
    });
}

// --- Compartilhar ficha como carta de perfil ---
const ROTULOS_ATRIBUTOS_CARTA = { Forca:'Força', Destreza:'Destreza', Agilidade:'Agilidade', Resistencia:'Resistência', 'Espírito':'Espírito', Carisma:'Carisma', Inteligencia:'Inteligência' };
function perfilCartaDaFichaAtual() {
    const dados = gerarObjetoFicha();
    const soma = Object.values(dados.atributos || {}).reduce((t,a)=>t+(parseInt(a&&a.valor)||0),0);
    const nivel = soma ? soma / PONTOS_POR_NIVEL_FLOAT : null;
    const raridade = raridadeAutomaticaPersonagem(nivel);
    const ordem = (dados.ordemAtributos && dados.ordemAtributos.length) ? dados.ordemAtributos : ORDEM_PADRAO_ATRIBUTOS;
    const defesasPorRotulo = {};
    document.querySelectorAll('.battle-group').forEach(grupo=>{
        const rotulo = grupo.querySelector('label')?.innerText.trim();
        const valor = grupo.querySelector('.batalha-input')?.value;
        if (rotulo && valor !== undefined && valor !== '') defesasPorRotulo[rotulo] = valor;
    });
    const equipados = [];
    for (const [slot,nomeItem] of Object.entries(dados.slotAssignments || {})) {
        if (!nomeItem || String(nomeItem).includes('BLOQUEADO') || slot.startsWith('slot-cons')) continue;
        const item = (dados.inventario || []).find(i=>i.nome===nomeItem);
        if (!item || item.categoria==='objeto' || item.categoria==='consumivel') continue;
        const detalhes = [];
        if (item.extra) detalhes.push(item.categoria==='arma' ? 'Dano '+item.extra : 'Extra '+item.extra);
        if (item.tipoDano) detalhes.push(item.tipoDano);
        if (item.categoria==='arma') detalhes.push('Alcance '+alcanceItem(item), 'Dominante '+rotuloDominanteItem(item));
        if (textoBuffsItem(item)) detalhes.push(textoBuffsItem(item));
        else if (parseInt(item.bonusDano)) detalhes.push('Bônus de dano +'+parseInt(item.bonusDano));
        equipados.push({ nome:item.nome, raridade:item.raridade || '', detalhe:detalhes.join(' · ') });
    }
    const skills = skillsOrdenadas().map(item=>{
        const nome = item.querySelector('.skill-nome')?.value || 'Skill';
        const raridadeSkill = item.querySelector('.skill-raridade-select')?.value || '';
        const custo = parseFloat(item.dataset.custo);
        const recurso = item.dataset.recurso || 'ST';
        let funcoes = [];
        try { funcoes = funcoesSkillValidas(JSON.parse(item.dataset.funcoes || '[]')); } catch(e) {}
        return {
            nome, raridade:raridadeSkill,
            custo: Number.isFinite(custo) ? 'Custo '+String(custo).replace('.',',')+' '+recurso : '',
            dados:(()=>{ const legado=item.dataset.dadosDanoLegado || ''; if (legado) return legado;
              const entradas=[...item.querySelectorAll('.modifier-entry')].filter(e=>ehPontosDanoCura(e.dataset.nomeResolvido || e.dataset.modName, e.dataset.categoriaResolvida || e.dataset.category) && e.dataset.modoPontos==='dados');
              return entradas.map(e=>((e.dataset.categoriaResolvida||e.dataset.category)==='Buff/Debuff — Aprimoramento'?'buff ':'')+pontosParaDados(parseInt(e.dataset.repetitions)||1)).filter(Boolean).join(' + '); })(),
            funcoes:funcoes.map(id=>(FUNCOES_SKILL.find(f=>f.id===id)||{}).rotulo || id),
            iconesHtml:iconeFuncaoSkillHtml(funcoes),
            detalhe:item.querySelector('.skill-descricao')?.value.trim() || '',
            descricao:item.querySelector('.skill-descricao-habilidade')?.value.trim() || ''
        };
    });
    const recursos = window.recursosAtuais || {};
    return {
        nome:dados.nome || 'Sem nome',
        titulo:(dados.cabecalho && dados.cabecalho.titulo) || '',
        personalizacao:dados.personalizacao || {},
        imagem:retratoDaFichaSalva(dados),
        nivel, raridade:raridade ? raridade.nome : '',
        atributos:ordem.filter(nome=>dados.atributos[nome]).map(nome=>({ nome:ROTULOS_ATRIBUTOS_CARTA[nome]||nome, valor:String(parseInt(dados.atributos[nome].valor)||0) })), // carta sem contador/progresso de treino (uso fica só na ficha)
        defesas:[
            { nome:'Física', valor:String(defesasPorRotulo['Defesa Física'] ?? getAttrValue('Resistencia')) },
            { nome:'Mágica', valor:String(defesasPorRotulo['Defesa Mágica'] ?? getAttrValue('Espírito')) },
            { nome:'Psíquica', valor:String(defesasPorRotulo['Defesa Psíquica'] ?? getAttrValue('Inteligencia')) }
        ],
        recursos:[
            { rotulo:'HP', atual:recursos.hp||0, max:parseInt(document.getElementById('hp-max')?.innerText)||0, extra:(recursos.sobrevida?' + '+recursos.sobrevida+' Sobrevida':'') },
            { rotulo:'ST', atual:recursos.st||0, max:parseInt(document.getElementById('st-max')?.innerText)||0 },
            { rotulo:'Mana (MP)', atual:recursos.mp||0, max:parseInt(document.getElementById('mp-max')?.innerText)||0 },
            { rotulo:'PSI', atual:recursos.psi||0, max:parseInt(document.getElementById('psi-max')?.innerText)||0 }
        ],
        pericias:((dados.pericias && dados.pericias.principal) || []).map(p=>({ nome:p.nome, valor:p.raridade || '' })),
        equipados,
        carga:calcularCarga(),
        skills
    };
}
// Carta compartilhada de verdade: coleção `compartilhamentos/{codigo}`
// guarda SÓ o perfil filtrado (sem Anotações/inventário completo).
// Quem tem o link lê sem login (regra: get só se não revogado);
// só o dono cria/atualiza/revoga. Sem as regras novas no Console,
// o Firestore nega e a tela avisa o passo que falta.
const CARTA_CODIGOS_KEY = 'grimorio_carta_codigos'; // { fichaDocId: codigo }
const CARTA_REVOGADAS_KEY = 'grimorio_carta_revogadas'; // códigos mortos neste aparelho: nunca ressuscitar
let cartaEstadoAtual = null; // { codigo, revogado } da ficha aberta
let cartaTimerAtualizar = null;
function lerCodigosCarta() {
    try { return JSON.parse(localStorage.getItem(CARTA_CODIGOS_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function gravarCodigoCarta(fichaDocId, codigo) {
    const mapa = lerCodigosCarta();
    if (codigo) mapa[fichaDocId] = codigo; else delete mapa[fichaDocId];
    try { localStorage.setItem(CARTA_CODIGOS_KEY, JSON.stringify(mapa)); } catch (e) {}
}
function codigoCartaDaFichaAtual() {
    return docIdAtual ? (lerCodigosCarta()[docIdAtual] || null) : null;
}
function lerCartasRevogadas() {
    try { const l = JSON.parse(localStorage.getItem(CARTA_REVOGADAS_KEY) || '[]'); return Array.isArray(l) ? l : []; }
    catch (e) { return []; }
}
function cartaEstaRevogadaLocal(codigo) { return !!codigo && lerCartasRevogadas().includes(codigo); }
function marcarCartaRevogadaLocal(codigo) {
    if (!codigo) return;
    clearTimeout(cartaTimerAtualizar);
    try {
        const lista = lerCartasRevogadas().filter(c => c !== codigo);
        lista.push(codigo);
        localStorage.setItem(CARTA_REVOGADAS_KEY, JSON.stringify(lista.slice(-80)));
    } catch (e) {}
    const mapa = lerCodigosCarta();
    Object.keys(mapa).forEach(id => { if (mapa[id] === codigo) delete mapa[id]; });
    try { localStorage.setItem(CARTA_CODIGOS_KEY, JSON.stringify(mapa)); } catch (e) {}
    if (cartaEstadoAtual && cartaEstadoAtual.codigo === codigo) cartaEstadoAtual = { codigo, revogado: true };
}
async function apagarCartaNuvem(codigo) {
    const ref = db.collection('compartilhamentos').doc(codigo);
    try { await ref.delete(); return; }
    catch (eDelete) {
        // Regra antiga pode negar delete: marcar revogado + apagar perfil também bloqueia o visitante.
        try { await ref.set({ revogado: true, perfil: null,
            atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); }
        catch (eSet) { throw eDelete; }
    }
}
function linkCartaCompartilhada(codigo) {
    return location.href.split(/[?#]/)[0] + '?carta=' + encodeURIComponent(codigo);
}
function gerarCodigoCarta() {
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let codigo = '';
    for (let i = 0; i < 10; i++) codigo += alfabeto[Math.floor(Math.random() * alfabeto.length)];
    return codigo;
}
function erroCartaTexto(e) {
    const msg = (e && e.message) || String(e || '');
    if ((e && e.code === 'permission-denied') || /permission|insufficient/i.test(msg))
        return 'O Firestore ainda não liberou os compartilhamentos: falta colar as regras novas no Console do Firebase (Firestore → Regras) e publicar. O código já está pronto; assim que as regras entrarem, o link funciona.';
    return msg || 'Erro inesperado.';
}
async function gravarCartaNuvem(codigo, revogado) {
    const perfil = revogado ? null : perfilCartaDaFichaAtual();
    const perfilJson = perfil ? JSON.stringify(perfil) : null;
    if (perfilJson && new Blob([perfilJson]).size > 900000)
        throw new Error('A carta ficou grande demais para a nuvem (provavelmente o retrato). Troque por uma imagem menor e tente de novo.');
    await db.collection('compartilhamentos').doc(codigo).set({
        uid_dono: usuarioAtual.uid,
        fichaDocId: docIdAtual,
        nome_personagem: nomeFichaAtual(),
        perfil: perfilJson,
        revogado: !!revogado,
        atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
}
function agendarAtualizarCartaCompartilhada() {
    clearTimeout(cartaTimerAtualizar);
    cartaTimerAtualizar = setTimeout(atualizarCartaCompartilhadaNuvem, 3000);
}
async function atualizarCartaCompartilhadaNuvem() {
    const codigo = codigoCartaDaFichaAtual();
    if (!codigo || !db || !usuarioAtual || !docIdAtual) return;
    if (cartaEstaRevogadaLocal(codigo) ||
        (cartaEstadoAtual && cartaEstadoAtual.codigo === codigo && cartaEstadoAtual.revogado)) {
        marcarCartaRevogadaLocal(codigo); return;
    }
    try {
        // Confere no servidor antes de gravar: link revogado/apagado NUNCA volta
        // só porque a ficha salvou (era o bug: salvar ressuscitava o link).
        const doc = await db.collection('compartilhamentos').doc(codigo).get({ source: 'server' });
        const dados = doc.exists ? (doc.data() || {}) : null;
        if (!dados || dados.revogado || !dados.perfil || dados.uid_dono !== usuarioAtual.uid) {
            marcarCartaRevogadaLocal(codigo); return;
        }
        await gravarCartaNuvem(codigo, false);
    } catch (e) {
        if (e && (e.code === 'permission-denied' || /permission|insufficient/i.test(e.message || '')))
            marcarCartaRevogadaLocal(codigo); // visitante já não lê: não recriar
        else console.warn('Carta compartilhada não atualizou:', e);
    }
}
function htmlPainelCompartilhamentoCarta() {
    const codigo = codigoCartaDaFichaAtual();
    const ativo = codigo && !cartaEstaRevogadaLocal(codigo) && !(cartaEstadoAtual && cartaEstadoAtual.codigo === codigo && cartaEstadoAtual.revogado);
    const link = ativo ? linkCartaCompartilhada(codigo) : '';
    const podeGerar = !!(db && usuarioAtual && docIdAtual);
    return '<section class="carta-compartilhar-painel" aria-label="Compartilhar carta de perfil">' +
      '<h3>Link da carta de perfil</h3>' +
      '<p>Quem abrir vê só o resumo necessário, em somente leitura, sem precisar de login. Anotações de Aventura e inventário completo ficam privados.</p>' +
      (ativo
        ? '<p class="carta-status">Link ativo · código ' + escaparHtml(codigo) + ' · atualiza quando a ficha salva.</p>' +
          '<div class="carta-link-linha"><input id="carta-link-compartilhado" readonly value="' + escaparHtml(link) + '" aria-label="Link de compartilhamento">' +
          '<button type="button" class="primario" onclick="copiarLinkCarta(this)">Copiar link</button></div>' +
          '<div class="carta-acoes"><button type="button" class="primario" onclick="baixarCartaImagem(this)">Baixar imagem PNG</button>' +
          '<button type="button" onclick="verCartaComoVisitante()">Ver como visitante</button>' +
          '<button type="button" onclick="revogarCartaCompartilhada()">Revogar link</button></div>'
        : '<p class="carta-status">' + (codigo ? 'Link revogado. Gere um novo quando quiser compartilhar de novo.' : 'Nenhum link ativo ainda.') + '</p>' +
          (podeGerar ? '' : '<p class="carta-status">Para gerar o link, entre na sua conta e salve a ficha na nuvem primeiro. Baixar a imagem funciona sem isso.</p>') +
          '<div class="carta-acoes"><button type="button" class="primario" onclick="gerarLinkCarta()"' + (podeGerar ? '' : ' disabled') + '>Gerar link de compartilhamento</button>' +
          '<button type="button" onclick="baixarCartaImagem(this)">Baixar imagem PNG</button></div>') +
      '<p id="carta-compartilhar-aviso" aria-live="polite"></p></section>';
}
function abrirCompartilhamentoCarta(origem) {
    fecharMenuFicha();
    const perfil = perfilCartaDaFichaAtual();
    CartaPerfil.abrirHtml(htmlPainelCompartilhamentoCarta() + CartaPerfil.html(perfil), 'Prévia do que o mestre e os jogadores veem');
}
async function gerarLinkCarta() {
    const aviso = document.getElementById('carta-compartilhar-aviso');
    if (!db || !usuarioAtual || !docIdAtual) { if (aviso) aviso.textContent = 'Entre na conta e salve a ficha na nuvem primeiro.'; return; }
    let codigo = gerarCodigoCarta();
    while (cartaEstaRevogadaLocal(codigo)) codigo = gerarCodigoCarta();
    try {
        const anterior = codigoCartaDaFichaAtual();
        if (anterior && anterior !== codigo) { await apagarCartaNuvem(anterior); marcarCartaRevogadaLocal(anterior); }
        await gravarCartaNuvem(codigo, false);
        gravarCodigoCarta(docIdAtual, codigo);
        cartaEstadoAtual = { codigo, revogado: false };
        abrirCompartilhamentoCarta();
    } catch (e) { if (aviso) aviso.textContent = erroCartaTexto(e); }
}
async function revogarCartaCompartilhada() {
    const codigo = codigoCartaDaFichaAtual();
    const aviso = document.getElementById('carta-compartilhar-aviso');
    if (!codigo || !db || !usuarioAtual) return;
    try {
        clearTimeout(cartaTimerAtualizar);
        await apagarCartaNuvem(codigo);
        marcarCartaRevogadaLocal(codigo);
        cartaEstadoAtual = { codigo, revogado: true };
        abrirCompartilhamentoCarta();
    } catch (e) { if (aviso) aviso.textContent = erroCartaTexto(e); }
}
async function copiarLinkCarta(btn) {
    const input = document.getElementById('carta-link-compartilhado');
    const aviso = document.getElementById('carta-compartilhar-aviso');
    if (!input) return;
    input.select();
    let copiou = false;
    try { await navigator.clipboard.writeText(input.value); copiou = true; }
    catch (e) { try { copiou = document.execCommand('copy'); } catch (_) {} }
    if (aviso) aviso.textContent = copiou ? 'Link copiado.' : 'Link selecionado: copie com Ctrl+C.';
    if (btn && copiou) { const texto = btn.textContent; btn.textContent = 'Copiado'; setTimeout(() => { btn.textContent = texto; }, 1600); }
}
async function baixarCartaImagem(btn) {
    const aviso = document.getElementById('carta-compartilhar-aviso');
    const texto = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Gerando imagem...'; }
    try {
        const r = await CartaPerfil.baixarImagem(perfilCartaDaFichaAtual());
        if (aviso) aviso.textContent = 'Imagem baixada: ' + r.nome;
    } catch (e) {
        if (aviso) aviso.textContent = 'Não deu para gerar a imagem agora. Tenta de novo.';
    }
    if (btn) { btn.disabled = false; btn.textContent = texto; }
}
function verCartaComoVisitante() {
    CartaPerfil.abrir(perfilCartaDaFichaAtual(), 'Visão de quem abriu o link · somente leitura');
}
async function abrirCartaPeloLink() {
    const codigo = new URLSearchParams(location.search).get('carta');
    if (!codigo) return false;
    if (!db) { CartaPerfil.abrirInvalida(); return true; }
    try {
        const doc = await db.collection('compartilhamentos').doc(codigo).get({ source: 'server' });
        const dados = doc.exists ? (doc.data() || {}) : null;
        if (!dados || dados.revogado || !dados.perfil) { CartaPerfil.abrirInvalida(); return true; }
        const perfil = (typeof dados.perfil === 'string') ? JSON.parse(dados.perfil) : dados.perfil;
        CartaPerfil.abrir(perfil, 'Carta compartilhada · somente leitura');
    } catch (e) {
        console.warn('Carta pelo link:', e);
        CartaPerfil.abrirInvalida();
    }
    return true;
}
window.perfilCartaDaFichaAtual = perfilCartaDaFichaAtual;
window.abrirCompartilhamentoCarta = abrirCompartilhamentoCarta;
window.gerarLinkCarta = gerarLinkCarta;
window.revogarCartaCompartilhada = revogarCartaCompartilhada;
window.atualizarCartaCompartilhadaNuvem = atualizarCartaCompartilhadaNuvem;
window.cartaEstaRevogadaLocal = cartaEstaRevogadaLocal;
window.copiarLinkCarta = copiarLinkCarta;
window.verCartaComoVisitante = verCartaComoVisitante;
window.baixarCartaImagem = baixarCartaImagem;
setTimeout(abrirCartaPeloLink, 800);
