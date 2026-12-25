/* Grimório como livro — navegação por capítulos.
   Envolve mudarAbaPrincipal sem mudar regras: atualiza cabeçalho/fólio
   da página direita e anima a virada de página. */
(function () {
  var CAPITULOS = {
    atributos:  { num: 'I',   titulo: 'Perícias & Atributos', curto: 'Atributos',  pagina: 3 },
    batalha:    { num: 'II',  titulo: 'Combate',              curto: 'Combate',    pagina: 5 },
    habilidades:{ num: 'III', titulo: 'Habilidades',          curto: 'Habilidades', pagina: 7 },
    inventario: { num: 'IV',  titulo: 'Inventário',           curto: 'Inventário', pagina: 9 },
    radar:      { num: 'V',   titulo: 'Info & Espelho',       curto: 'Personagem', pagina: 11 }
  };
  var atual = 'atributos';
  var original = window.mudarAbaPrincipal;

  function aplicarCabecalho(aba) {
    var c = CAPITULOS[aba];
    if (!c) return;
    var k = document.getElementById('chapter-kicker');
    var t = document.getElementById('chapter-title');
    var f = document.getElementById('chapter-folio');
    var ft = document.getElementById('chapter-foot-title');
    var ff = document.getElementById('chapter-foot-folio');
    if (k) k.textContent = 'Capítulo ' + c.num;
    if (t) t.textContent = c.titulo;
    if (f) f.textContent = 'p. ' + c.pagina;
    if (ft) ft.textContent = c.titulo;
    if (ff) ff.textContent = String(c.pagina);
    var dir = document.querySelector('.page-right');
    if (dir) dir.style.setProperty('--cap-num', '"' + c.num + '"');
    document.querySelectorAll('.book-marcadores .tab-principal-btn').forEach(function (b) {
      var ativo = b.getAttribute('data-capitulo') === aba;
      b.classList.toggle('active', ativo);
      if (ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // Celular: capítulo atual na barra enxuta + destaque no índice.
    var rotulo = document.getElementById('mobile-chapter-label');
    var folio = document.getElementById('mobile-chapter-folio');
    if (rotulo) rotulo.textContent = 'Cap. ' + c.num + ' — ' + (c.curto || c.titulo);
    if (folio) folio.textContent = 'p. ' + c.pagina;
    document.querySelectorAll('.indice-item').forEach(function (b) {
      var ativo = b.getAttribute('data-capitulo') === aba;
      b.classList.toggle('active', ativo);
      if (ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  /* ---------- celular: botão de lista + gaveta-índice ---------- */
  var btnLista = document.getElementById('btn-lista-capitulos');
  var indice = document.getElementById('indice-capitulos');
  var fundoIndice = document.getElementById('indice-capitulos-backdrop');
  var btnFecharIndice = document.getElementById('btn-fechar-indice');
  var indiceAberto = false;
  var fechandoIndice = null;
  var mqCelular = window.matchMedia('(max-width: 820px)');
  var mqSemMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');

  function abrirIndice() {
    if (!indice || indiceAberto) return;
    indiceAberto = true;
    clearTimeout(fechandoIndice);
    var menu = document.getElementById('menu-dropdown');
    if (menu) menu.classList.remove('show');
    indice.hidden = false;
    if (fundoIndice) fundoIndice.hidden = false;
    document.body.classList.add('indice-aberto');
    if (btnLista) {
      btnLista.setAttribute('aria-expanded', 'true');
      btnLista.setAttribute('aria-label', 'Fechar lista de capítulos');
    }
    requestAnimationFrame(function () {
      indice.classList.add('aberto');
      if (fundoIndice) fundoIndice.classList.add('aberto');
      var atualItem = indice.querySelector('.indice-item.active') || btnFecharIndice;
      if (atualItem) setTimeout(function () { atualItem.focus({ preventScroll: true }); }, 30);
    });
  }

  function fecharIndice(devolverFoco) {
    if (!indice || !indiceAberto) return;
    indiceAberto = false;
    indice.classList.remove('aberto');
    if (fundoIndice) fundoIndice.classList.remove('aberto');
    document.body.classList.remove('indice-aberto');
    if (btnLista) {
      btnLista.setAttribute('aria-expanded', 'false');
      btnLista.setAttribute('aria-label', 'Abrir lista de capítulos');
      if (devolverFoco) btnLista.focus({ preventScroll: true });
    }
    var espera = mqSemMovimento.matches ? 0 : 230;
    fechandoIndice = setTimeout(function () {
      if (!indiceAberto) {
        indice.hidden = true;
        if (fundoIndice) fundoIndice.hidden = true;
      }
    }, espera);
  }

  if (btnLista) {
    btnLista.addEventListener('click', function () {
      if (indiceAberto) fecharIndice(false); else abrirIndice();
    });
  }
  if (btnFecharIndice) {
    btnFecharIndice.addEventListener('click', function () { fecharIndice(true); });
  }
  if (fundoIndice) {
    fundoIndice.addEventListener('click', function () { fecharIndice(true); });
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && indiceAberto) fecharIndice(true);
  });
  if (mqCelular.addEventListener) {
    mqCelular.addEventListener('change', function (ev) {
      if (!ev.matches) fecharIndice(false); // voltou ao desktop: marcadores laterais
    });
  }
  document.querySelectorAll('.indice-item').forEach(function (item) {
    item.addEventListener('click', function () {
      var aba = item.getAttribute('data-capitulo');
      fecharIndice(false);
      window.mudarAbaPrincipal(aba);
      var pagina = document.querySelector('.page-right');
      if (pagina) {
        setTimeout(function () {
          pagina.scrollIntoView({
            behavior: mqSemMovimento.matches ? 'auto' : 'smooth',
            block: 'start'
          });
        }, mqSemMovimento.matches ? 0 : 60);
      }
    });
  });

  window.mudarAbaPrincipal = function (aba) {
    if (!CAPITULOS[aba]) { if (original) original(aba); return; }
    var trocou = aba !== atual;
    atual = aba;
    if (original) original(aba);           // troca a view (função original da ficha)
    aplicarCabecalho(aba);
    var area = document.getElementById('main-content-area');
    var scroll = document.getElementById('chapter-scroll');
    if (scroll) scroll.scrollTop = 0;
    if (area && trocou) {
      area.classList.remove('virando');
      void area.offsetWidth;               // reinicia a animação
      area.classList.add('virando');
    }
    try {
      var url = new URL(window.location.href);
      url.searchParams.set('capitulo', aba);
      window.history.replaceState(null, '', url);
    } catch (e) { /* file:// sem history: ignora */ }
  };

  // Capítulo inicial por ?capitulo=batalha etc. (link direto / captura)
  var inicial = null;
  try { inicial = new URLSearchParams(window.location.search).get('capitulo'); } catch (e) {}
  if (!inicial && window.GrimorioPreferencias) inicial = GrimorioPreferencias.get().capituloFicha;
  if (inicial && CAPITULOS[inicial] && inicial !== 'atributos') {
    window.mudarAbaPrincipal(inicial);
  } else {
    aplicarCabecalho('atributos');
  }
})();

/* ============================================================
   ESPELHO DO PERSONAGEM (Capítulo V) — substitui o gráfico
   solto por um resumo útil, calculado dos dados reais da ficha:
   forma (radar), defesas derivadas com bônus, nível/treino e
   recursos. SVG próprio, sem depender de CDN.
   ============================================================ */
(function () {
  var ATRIBUTOS = [
    { nome: 'Forca',        rotulo: 'Força',        abrev: 'FOR' },
    { nome: 'Destreza',     rotulo: 'Destreza',     abrev: 'DES' },
    { nome: 'Agilidade',    rotulo: 'Agilidade',    abrev: 'AGI' },
    { nome: 'Resistencia',  rotulo: 'Resistência',  abrev: 'RES' },
    { nome: 'Espírito',     rotulo: 'Espírito',     abrev: 'ESP' },
    { nome: 'Carisma',      rotulo: 'Carisma',      abrev: 'CAR' },
    { nome: 'Inteligencia', rotulo: 'Inteligência', abrev: 'INT' }
  ];
  var DEFESAS = [
    { rotulo: 'Defesa Física',   base: 'Resistencia',  baseRotulo: 'Resistência' },
    { rotulo: 'Defesa Mágica',   base: 'Espírito',     baseRotulo: 'Espírito' },
    { rotulo: 'Defesa Psíquica', base: 'Inteligencia', baseRotulo: 'Inteligência' }
  ];

  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function valorAttr(nome) {
    var row = document.querySelector('.atributo-row[data-nome="' + nome + '"]');
    if (!row) return 0;
    return parseInt(row.querySelector('.atributo-input').value, 10) || 0;
  }
  function usoAttr(nome) {
    var row = document.querySelector('.atributo-row[data-nome="' + nome + '"]');
    if (!row) return 0;
    return parseInt(row.querySelector('.treino-contador').textContent, 10) || 0;
  }
  function statusAtual(rotulo) {
    var grupos = document.querySelectorAll('.battle-group');
    for (var i = 0; i < grupos.length; i++) {
      var label = grupos[i].querySelector('label');
      if (label && label.textContent.trim() === rotulo) {
        return parseInt(grupos[i].querySelector('.batalha-input').value, 10) || 0;
      }
    }
    return 0;
  }
  function texto(id) {
    var el = document.getElementById(id);
    return el ? el.textContent.trim() : '';
  }
  function numero(id) { return parseInt(texto(id), 10) || 0; }

  function radarSvg(valores) {
    var cx = 160, cy = 150, raio = 104;
    var maximo = Math.max.apply(null, valores.concat([10]));
    maximo = Math.ceil(maximo / 5) * 5;
    function ponto(i, fracao) {
      var ang = -Math.PI / 2 + i * (2 * Math.PI / valores.length);
      return [cx + Math.cos(ang) * raio * fracao, cy + Math.sin(ang) * raio * fracao];
    }
    function poligono(fracoes) {
      return fracoes.map(function (f, i) {
        var p = ponto(i, f);
        return p[0].toFixed(1) + ',' + p[1].toFixed(1);
      }).join(' ');
    }
    var aneis = [0.25, 0.5, 0.75, 1].map(function (f) {
      return '<polygon points="' + poligono(valores.map(function () { return f; })) +
        '" fill="none" stroke="rgba(255,179,71,.18)" stroke-width="1"/>';
    }).join('');
    var eixos = valores.map(function (_, i) {
      var p = ponto(i, 1);
      return '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) +
        '" y2="' + p[1].toFixed(1) + '" stroke="rgba(255,179,71,.22)"/>';
    }).join('');
    var forma = poligono(valores.map(function (v) { return Math.min(1, v / maximo); }));
    var pontos = valores.map(function (v, i) {
      var p = ponto(i, Math.min(1, v / maximo));
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) +
        '" r="4" fill="#ffb347" stroke="#0a0a0a" stroke-width="1.5"/>';
    }).join('');
    var rotulos = ATRIBUTOS.map(function (a, i) {
      var p = ponto(i, 1.18);
      return '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 5).toFixed(1) +
        '" text-anchor="middle" class="espelho-radar-rotulo">' + a.abrev +
        ' <tspan class="espelho-radar-valor">' + valores[i] + '</tspan></text>';
    }).join('');
    return '<svg viewBox="0 0 320 300" role="img" aria-label="Radar dos sete atributos">' +
      aneis + eixos +
      '<polygon points="' + forma + '" fill="rgba(255,122,26,.30)" stroke="#ff7a1a" stroke-width="2.5" stroke-linejoin="round"/>' +
      pontos + rotulos + '</svg>';
  }

  function barraRecurso(rotulo, atual, maximo, classe, extra) {
    var total = Math.max(maximo, atual + (extra || 0), 1);
    var pct = Math.min(100, Math.max(0, atual / total * 100));
    var pctExtra = extra ? Math.min(100 - pct, extra / total * 100) : 0;
    return '<div class="espelho-recurso">' +
      '<div class="espelho-recurso-topo"><span>' + rotulo + '</span><strong>' + atual +
      ' / ' + maximo + (extra ? ' <em>+' + extra + ' Sobrevida</em>' : '') + '</strong></div>' +
      '<div class="espelho-barra"><i class="' + classe + '" style="width:' + pct.toFixed(1) + '%"></i>' +
      (extra ? '<i class="espelho-barra-sobrevida" style="width:' + pctExtra.toFixed(1) + '%"></i>' : '') +
      '</div></div>';
  }

  function atualizarEspelho() {
    var alvo = document.getElementById('espelho-conteudo');
    if (!alvo) return;
    var valores = ATRIBUTOS.map(function (a) { return valorAttr(a.nome); });
    var soma = valores.reduce(function (t, v) { return t + v; }, 0);
    var maior = Math.max.apply(null, valores), menor = Math.min.apply(null, valores);
    var fortes = ATRIBUTOS.filter(function (_, i) { return valores[i] === maior; })
      .map(function (a) { return a.rotulo; }).join(' e ');
    var fracos = ATRIBUTOS.filter(function (_, i) { return valores[i] === menor; })
      .map(function (a) { return a.rotulo; }).join(' e ');

    var nomeEl = document.getElementById('nome-personagem-input');
    var nomeInfo = document.getElementById('info-nome-display');
    if (nomeInfo && nomeEl) nomeInfo.textContent = nomeEl.value || '—';

    var defesas = DEFESAS.map(function (d) {
      var base = valorAttr(d.base);
      var total = statusAtual(d.rotulo);
      var bonus = total - base;
      var detalhe = d.baseRotulo + ' ' + base +
        (bonus > 0 ? ' + ' + bonus + ' de bônus' :
         bonus < 0 ? ' − ' + Math.abs(bonus) + ' de penalidade' : ' · sem bônus');
      return '<div class="espelho-defesa"><span>' + d.rotulo + '</span>' +
        '<strong>' + total + '</strong><small>' + esc(detalhe) + '</small></div>';
    }).join('');

    var treinos = ATRIBUTOS.map(function (a, i) {
      var valor = valores[i], uso = usoAttr(a.nome);
      var inspirado = valor > 0 && uso >= valor;
      var faltam = Math.max(0, valor - uso);
      var pct = valor > 0 ? Math.min(100, uso / valor * 100) : 0;
      return { a: a, valor: valor, uso: uso, inspirado: inspirado, faltam: faltam, pct: pct };
    });
    var perto = treinos.filter(function (t) { return !t.inspirado; })
      .sort(function (x, y) { return x.faltam - y.faltam; })[0];
    var inspirados = treinos.filter(function (t) { return t.inspirado; });
    var destaqueTreino = inspirados.length
      ? '<p class="espelho-alerta">Inspirado: <strong>' +
        inspirados.map(function (t) { return t.a.rotulo; }).join(', ') +
        '</strong> — pronto para subir no Capítulo I.</p>'
      : (perto ? '<p class="espelho-alerta">Mais perto de inspirar: <strong>' + perto.a.rotulo +
          '</strong> — faltam ' + perto.faltam + ' uso(s).</p>' : '');
    var listaTreino = treinos.map(function (t) {
      return '<div class="espelho-treino' + (t.inspirado ? ' inspirado' : '') + '">' +
        '<span>' + t.a.rotulo + '</span>' +
        '<div class="espelho-treino-barra"><i style="width:' + t.pct.toFixed(0) + '%"></i></div>' +
        '<strong>' + (t.inspirado ? 'INSPIRADO' : t.uso + '/' + t.valor) + '</strong></div>';
    }).join('');

    var rec = window.recursosAtuais || {};
    var recursos =
      barraRecurso('Vida (HP)', rec.hp || 0, numero('hp-max'), 'fill-hp', rec.sobrevida || 0) +
      barraRecurso('Stamina (ST)', rec.st || 0, numero('st-max'), 'fill-st', 0) +
      barraRecurso('Mana (MP)', rec.mp || 0, numero('mp-max'), 'fill-mp', 0) +
      barraRecurso('Psy (PSI)', rec.psi || 0, numero('psi-max'), 'fill-psi', 0);

    var fraseForma = maior === menor
      ? '<p>Atributos equilibrados: <strong>todos em ' + maior + '</strong>.</p>'
      : '<p>Ponto forte: <strong>' + esc(fortes) + ' (' + maior + ')</strong> · ' +
        'ponto a cuidar: <strong>' + esc(fracos) + ' (' + menor + ')</strong>.</p>';
    alvo.innerHTML =
      '<article class="espelho-card espelho-forma"><h3>Forma do personagem</h3>' +
        radarSvg(valores) + fraseForma + '</article>' +
      '<article class="espelho-card"><h3>Defesas</h3><div class="espelho-defesas">' +
        defesas + '</div>' +
        '<p class="espelho-nota">Atributo base + bônus de skills e itens equipados, ' +
        'do mesmo cálculo da página de Combate.</p></article>' +
      '<article class="espelho-card"><h3>Nível &amp; treino</h3>' +
        '<p class="espelho-nivel">Nível <strong>' + esc(texto('nivel-display') || '0') +
        '</strong> · ' + soma + ' pontos em atributos</p>' + destaqueTreino + listaTreino +
        '</article>' +
      '<article class="espelho-card"><h3>Fôlego agora</h3>' + recursos +
        '<p class="espelho-nota">Sobrevida é o escudo dourado sobre o HP: ' +
        'o número real continua acima do máximo.</p></article>';
  }

  // O gráfico antigo (Chart.js) sai de cena: quem atualiza é o Espelho.
  window.atualizarGrafico = atualizarEspelho;
  window.atualizarEspelho = atualizarEspelho;

  var agendado = null;
  function agendar() {
    clearTimeout(agendado);
    agendado = setTimeout(atualizarEspelho, 40);
  }
  document.addEventListener('input', agendar, true);
  document.addEventListener('change', agendar, true);
  document.addEventListener('click', agendar, true);
  window.addEventListener('DOMContentLoaded', function () { setTimeout(atualizarEspelho, 60); });
  setTimeout(atualizarEspelho, 120);
})();


/* ============================================================
   HABILIDADES FIXADAS — a lista completa mora no Capítulo III;
   as fixadas (alfinete) aparecem compactas no Combate.
   ============================================================ */
(function () {
  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5l6 6-2.2.7-3.4 3.4.6 4.4-2 2-3.2-5.6-5.1 5.1-1.4-1.4 5.1-5.1-5.6-3.2 2-2 4.4.6 3.4-3.4.7-2.2z"/></svg>';

  function sincronizarBotoes() {
    document.querySelectorAll('.skill-item').forEach(function (item) {
      var fixada = item.dataset.fixada === '1';
      item.classList.toggle('fixada', fixada);
      var btn = item.querySelector('.btn-fixar-skill');
      if (btn) {
        btn.classList.toggle('ativo', fixada);
        btn.setAttribute('aria-pressed', fixada ? 'true' : 'false');
        btn.title = fixada ? 'Desafixar do Combate' : 'Fixar no Combate';
        btn.setAttribute('aria-label', btn.title);
      }
    });
  }

  function atualizarFixadas() {
    var lista = document.getElementById('habilidades-fixadas-lista');
    if (!lista) return;
    sincronizarBotoes();
    var itens = Array.prototype.slice.call(document.querySelectorAll('.skill-item'));
    itens.sort(function(a,b){ var oa=parseFloat(a.dataset.ordemFavorita), ob=parseFloat(b.dataset.ordemFavorita); if(!Number.isFinite(oa))oa=1000+(parseFloat(a.dataset.ordem)||0); if(!Number.isFinite(ob))ob=1000+(parseFloat(b.dataset.ordem)||0); return oa-ob; });
    var fixadas = itens.map(function (item, i) { return { item: item, i: i, id: item.dataset.skillId || '' }; })
      .filter(function (x) { return x.item.dataset.fixada === '1'; });
    if (!fixadas.length) {
      lista.innerHTML = '<div class="fixadas-vazio"><p>Nenhuma habilidade fixada ainda.</p>' +
        '<button type="button" class="fixadas-ir-btn" onclick="mudarAbaPrincipal(\'habilidades\')">' +
        'Escolher no Capítulo III</button></div>';
      return;
    }
    lista.innerHTML = fixadas.map(function (x) {
      var item = x.item;
      var nome = (item.querySelector('.skill-nome') || {}).value || 'Habilidade';
      var desc = (item.querySelector('.skill-descricao') || {}).value || '';
      var descricaoHabilidade = (item.querySelector('.skill-descricao-habilidade') || {}).value || '';
      var funcoes = [];
      try { funcoes = JSON.parse(item.dataset.funcoes || '[]'); } catch (e) {}
      var icones = window.iconeFuncaoSkillHtml ? window.iconeFuncaoSkillHtml(funcoes) : '';
      var raridade = item.dataset.raridade || 'Comum';
      var tipo = item.dataset.tipo === 'P' ? 'Passiva' : 'Ativa';
      var custo = parseFloat(item.dataset.custo) || 0;
      return '<article class="fixada-card">' +
        '<div class="fixada-topo"><strong>' + esc(nome) + '</strong>' + icones +
        '<button type="button" class="btn-fixar-skill ativo" onclick="desafixarSkillPorId(\'' + esc(x.id) + '\')" ' +
        'aria-pressed="true" title="Desafixar do Combate" aria-label="Desafixar ' + esc(nome) + ' do Combate">' + PIN + '</button></div>' +
        '<div class="fixada-meta"><span class="fixada-raridade">' + esc(raridade) + '</span>' +
        '<span>' + tipo + ' · ' + esc(item.dataset.recurso || '') + '</span>' +
        '<span class="fixada-custo">Custo ' + custo.toFixed(1) + '</span></div>' +
        (desc ? '<p>' + esc(desc) + '</p>' : '') +
        (descricaoHabilidade ? '<p class="fixada-descricao">“' + esc(descricaoHabilidade) + '”</p>' : '') +
        '<button type="button" class="fixada-abrir-btn" onclick="abrirSkillNoCapitulo(\'' + esc(x.id) + '\')">Abrir no Capítulo III</button>' +
        '</article>';
    }).join('');
  }
  window.atualizarHabilidadesFixadas = atualizarFixadas;

  window.alternarFixarSkill = function (btn) {
    var item = btn.closest('.skill-item');
    if (!item) return;
    item.dataset.fixada = item.dataset.fixada === '1' ? '' : '1';
    atualizarFixadas();
    if (window.salvarAutomaticamente) salvarAutomaticamente();
  };
  window.desafixarSkillPorId = function (id) {
    var item = document.querySelector('.skill-item[data-skill-id="' + id + '"]');
    if (!item) return;
    item.dataset.fixada = '';
    atualizarFixadas();
    if (window.salvarAutomaticamente) salvarAutomaticamente();
  };
  window.abrirSkillNoCapitulo = function (id) {
    var item = document.querySelector('.skill-item[data-skill-id="' + id + '"]');
    if (!item) return;
    if (window.mudarAbaSkills) mudarAbaSkills(item.dataset.recurso || 'ST');
    if (window.mudarSubAba) mudarSubAba(item.dataset.tipo || 'A');
    mudarAbaPrincipal('habilidades');
    item.classList.remove('collapsed');
    item.classList.add('skill-destaque');
    setTimeout(function () { item.classList.remove('skill-destaque'); }, 2600);
    setTimeout(function () { item.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
  };

  var agendado = null;
  function agendar() { clearTimeout(agendado); agendado = setTimeout(atualizarFixadas, 60); }
  document.addEventListener('input', agendar, true);
  document.addEventListener('change', agendar, true);
  document.addEventListener('click', agendar, true);
  window.addEventListener('DOMContentLoaded', function () { setTimeout(atualizarFixadas, 80); });
  setTimeout(atualizarFixadas, 160);
  setTimeout(atualizarFixadas, 700);
})();
