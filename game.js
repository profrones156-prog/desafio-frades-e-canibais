/* =========================================================
   DESAFIO DA TRAVESSIA – FRADES E CANIBAIS
   Lógica Completa do Jogo, Validação, Solver BFS e Dicas
   ========================================================= */

(() => {
  'use strict';

  // -----------------------------
  // Definição dos personagens
  // -----------------------------
  const INITIAL_CHARACTERS = [
    { id: 'F1', type: 'frade', label: 'F1', name: 'Frade 1', img: 'assets/frade.png' },
    { id: 'F2', type: 'frade', label: 'F2', name: 'Frade 2', img: 'assets/frade.png' },
    { id: 'F3', type: 'frade', label: 'F3', name: 'Frade 3', img: 'assets/frade.png' },
    { id: 'C1', type: 'canibal', label: 'C1', name: 'Canibal 1', img: 'assets/canibal.png' },
    { id: 'C2', type: 'canibal', label: 'C2', name: 'Canibal 2', img: 'assets/canibal.png' },
    { id: 'C3', type: 'canibal', label: 'C3', name: 'Canibal 3', img: 'assets/canibal.png' },
  ];

  // Posições percentuais sobre a superfície plana verde de cada margem
  // (bank-zone cobre y: 24%..62% do cenário)
  const BANK_SLOTS = {
    left: {
      F1: { x: 20, y: 63 },
      F2: { x: 48, y: 58 },
      F3: { x: 76, y: 62 },
      C1: { x: 18, y: 95 },
      C2: { x: 46, y: 90 },
      C3: { x: 74, y: 93 },
    },
    right: {
      F1: { x: 24, y: 62 },
      F2: { x: 52, y: 58 },
      F3: { x: 80, y: 63 },
      C1: { x: 26, y: 93 },
      C2: { x: 54, y: 90 },
      C3: { x: 82, y: 95 },
    },
  };

  const MAX_CAPACITY = 2;
  const TOTAL_FRADES = 3;
  const TOTAL_CANIBAIS = 3;
  const OPTIMAL_CROSSINGS = 11;
  const REFLECTION_STORAGE_KEY = 'desafio-travessia-reflexao-v1';

  // -----------------------------
  // Estado global do jogo
  // -----------------------------
  let state = createInitialState();
  let timerInterval = null;
  let elapsedSeconds = 0;
  let timerStarted = false;
  let isAnimating = false;
  let soundEnabled = true;
  let currentHintLevel = 1;
  let audioCtx = null;
  let confettiAnimId = null;

  function createInitialState() {
    return {
      // localização de cada personagem: 'left' | 'right' | 'boat'
      locations: {
        F1: 'left',
        F2: 'left',
        F3: 'left',
        C1: 'left',
        C2: 'left',
        C3: 'left',
      },
      boat: [], // ids embarcados na ordem de embarque (máx 2)
      boatSide: 'left', // 'left' | 'right'
      crossings: 0,
      invalidMoves: 0,
      hintsUsed: 0,
      history: [], // pilha para desfazer jogadas
      moveLog: [], // histórico textual das travessias
      won: false,
    };
  }

  // -----------------------------
  // Referências de DOM
  // -----------------------------
  const els = {
    leftFrades: document.getElementById('left-frades'),
    leftCanibais: document.getElementById('left-canibais'),
    rightFrades: document.getElementById('right-frades'),
    rightCanibais: document.getElementById('right-canibais'),
    crossingsCount: document.getElementById('crossings-count'),
    invalidCount: document.getElementById('invalid-count'),
    timerDisplay: document.getElementById('timer-display'),

    statusBanner: document.getElementById('status-banner'),
    statusIcon: document.getElementById('status-icon'),
    statusText: document.getElementById('status-text'),
    raftBadge: document.getElementById('raft-badge'),

    bankLeft: document.getElementById('bank-left'),
    bankRight: document.getElementById('bank-right'),
    dangerLeft: document.getElementById('danger-left'),
    dangerRight: document.getElementById('danger-right'),

    raftWrapper: document.getElementById('raft-wrapper'),
    raftSeat0: document.getElementById('raft-seat-0'),
    raftSeat1: document.getElementById('raft-seat-1'),
    raftHintPill: document.getElementById('raft-hint-pill'),

    btnTransport: document.getElementById('btn-transport'),
    btnUndo: document.getElementById('btn-undo'),
    btnHint: document.getElementById('btn-hint'),
    btnRules: document.getElementById('btn-rules'),
    btnRestart: document.getElementById('btn-restart'),
    btnSound: document.getElementById('btn-sound'),
    soundIcon: document.getElementById('sound-icon'),

    moveHistory: document.getElementById('move-history'),
    historyCountTag: document.getElementById('history-count-tag'),

    modalRules: document.getElementById('modal-rules'),
    modalHint: document.getElementById('modal-hint'),
    modalAlert: document.getElementById('modal-alert'),
    modalVictory: document.getElementById('modal-victory'),

    hintTabs: Array.from(document.querySelectorAll('.hint-tab')),
    hintLevelLabel: document.getElementById('hint-level-label'),
    hintText: document.getElementById('hint-text'),
    hintExtraNote: document.getElementById('hint-extra-note'),
    btnNextHint: document.getElementById('btn-next-hint'),

    alertMessage: document.getElementById('alert-message'),
    alertVisualSummary: document.getElementById('alert-visual-summary'),

    vCrossings: document.getElementById('v-crossings'),
    vTime: document.getElementById('v-time'),
    vInvalid: document.getElementById('v-invalid'),
    victoryBadgeNote: document.getElementById('victory-badge-note'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnGoLearn: document.getElementById('btn-go-learn'),

    reflectionInput: document.getElementById('reflection-input'),
    reflectionSaved: document.getElementById('reflection-saved'),
    btnToggleGuide: document.getElementById('btn-toggle-guide'),
    reflectionGuide: document.getElementById('reflection-guide'),

    confettiCanvas: document.getElementById('confetti-canvas'),
  };

  // -----------------------------
  // Efeitos sonoros (Web Audio API)
  // -----------------------------
  function ensureAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08, delay = 0, freqEnd = null) {
    if (!soundEnabled) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  const sfx = {
    embark() {
      playTone(340, 0.09, 'triangle', 0.09, 0, 520);
    },
    disembark() {
      playTone(460, 0.09, 'triangle', 0.08, 0, 300);
    },
    cross() {
      playTone(190, 0.35, 'sine', 0.06, 0, 260);
      playTone(250, 0.35, 'sine', 0.04, 0.16, 170);
    },
    arrive() {
      playTone(523.25, 0.12, 'triangle', 0.07, 0);
      playTone(659.25, 0.16, 'triangle', 0.07, 0.08);
    },
    invalid() {
      playTone(220, 0.18, 'sawtooth', 0.055, 0, 155);
      playTone(165, 0.24, 'sawtooth', 0.055, 0.14, 120);
    },
    undo() {
      playTone(420, 0.1, 'sine', 0.07, 0, 290);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        playTone(n, i === notes.length - 1 ? 0.55 : 0.18, 'triangle', 0.09, i * 0.12);
      });
    },
  };

  // -----------------------------
  // Utilitários de contagem e regras
  // -----------------------------
  function getCharById(id) {
    return INITIAL_CHARACTERS.find((c) => c.id === id);
  }

  function countSidesIncludingBoat() {
    // Enquanto a jangada ainda não partiu, embarcados pertencem logicamente à margem atual
    let leftF = 0;
    let leftC = 0;
    let rightF = 0;
    let rightC = 0;

    for (const c of INITIAL_CHARACTERS) {
      let loc = state.locations[c.id];
      if (loc === 'boat') loc = state.boatSide;
      if (loc === 'left') {
        if (c.type === 'frade') leftF++;
        else leftC++;
      } else {
        if (c.type === 'frade') rightF++;
        else rightC++;
      }
    }
    return { leftF, leftC, rightF, rightC };
  }

  function isBankSafe(frades, canibais) {
    if (frades === 0) return true;
    return canibais <= frades;
  }

  function isStateSafe(leftF, leftC, rightF, rightC) {
    return isBankSafe(leftF, leftC) && isBankSafe(rightF, rightC);
  }

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function sideName(side) {
    return side === 'left' ? 'Margem Esquerda' : 'Margem Direita';
  }

  function describeComposition(frades, canibais) {
    const parts = [];
    if (frades > 0) parts.push(`${frades} ${frades === 1 ? 'frade' : 'frades'}`);
    if (canibais > 0) parts.push(`${canibais} ${canibais === 1 ? 'canibal' : 'canibais'}`);
    return parts.join(' e ');
  }

  // -----------------------------
  // Cronômetro
  // -----------------------------
  function startTimerIfNeeded() {
    if (timerStarted || state.won) return;
    timerStarted = true;
    timerInterval = setInterval(() => {
      elapsedSeconds += 1;
      els.timerDisplay.textContent = formatTime(elapsedSeconds);
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function resetTimer() {
    stopTimer();
    elapsedSeconds = 0;
    timerStarted = false;
    els.timerDisplay.textContent = '00:00';
  }

  // -----------------------------
  // Mensagem de status
  // -----------------------------
  function setStatus(kind, icon, htmlMessage) {
    els.statusBanner.className = `status-banner status-${kind}`;
    els.statusIcon.textContent = icon;
    els.statusText.innerHTML = htmlMessage;
  }

  // -----------------------------
  // Criação e renderização dos personagens
  // -----------------------------
  function buildCharacterButton(charObj, context) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `character-token type-${charObj.type}`;
    btn.dataset.charId = charObj.id;

    const isOnBoat = context === 'boat';
    const isSelectable = !isAnimating && !state.won && (isOnBoat || context === state.boatSide);

    if (isSelectable) {
      btn.classList.add('is-selectable');
    } else {
      btn.classList.add('is-locked');
    }

    const actionText = isOnBoat
      ? `Desembarcar ${charObj.name}`
      : isSelectable
        ? `Embarcar ${charObj.name} na jangada`
        : `${charObj.name} está na outra margem`;
    btn.setAttribute('aria-label', actionText);
    btn.title = actionText;

    if (!isOnBoat) {
      const slot = BANK_SLOTS[context][charObj.id];
      btn.style.left = `${slot.x}%`;
      btn.style.top = `${slot.y}%`;
    }

    const img = document.createElement('img');
    img.src = charObj.img;
    img.alt = charObj.name;
    img.className = 'char-img';
    img.draggable = false;

    const badge = document.createElement('span');
    badge.className = 'char-badge';
    badge.textContent = charObj.label;

    btn.appendChild(img);
    btn.appendChild(badge);

    btn.addEventListener('click', () => handleCharacterClick(charObj.id));
    return btn;
  }

  function render() {
    // Atualiza margens
    els.bankLeft.innerHTML = '';
    els.bankRight.innerHTML = '';
    els.raftSeat0.innerHTML = '';
    els.raftSeat1.innerHTML = '';

    for (const c of INITIAL_CHARACTERS) {
      const loc = state.locations[c.id];
      if (loc === 'left') {
        els.bankLeft.appendChild(buildCharacterButton(c, 'left'));
      } else if (loc === 'right') {
        els.bankRight.appendChild(buildCharacterButton(c, 'right'));
      }
    }

    state.boat.forEach((id, idx) => {
      const c = getCharById(id);
      const seat = idx === 0 ? els.raftSeat0 : els.raftSeat1;
      seat.appendChild(buildCharacterButton(c, 'boat'));
    });

    // Posição da jangada
    els.raftWrapper.classList.toggle('at-left', state.boatSide === 'left');
    els.raftWrapper.classList.toggle('at-right', state.boatSide === 'right');
    if (!isAnimating) {
      els.raftWrapper.classList.toggle('facing-left', state.boatSide === 'right');
    }

    // Painel de desempenho
    const counts = countSidesIncludingBoat();
    els.leftFrades.textContent = counts.leftF;
    els.leftCanibais.textContent = counts.leftC;
    els.rightFrades.textContent = counts.rightF;
    els.rightCanibais.textContent = counts.rightC;
    els.crossingsCount.textContent = state.crossings;
    els.invalidCount.textContent = state.invalidMoves;

    // Indicadores da jangada
    const boatCount = state.boat.length;
    els.raftBadge.textContent = `Jangada: ${boatCount}/${MAX_CAPACITY} (${sideName(state.boatSide)})`;
    els.raftHintPill.textContent = `${boatCount}/${MAX_CAPACITY}`;

    // Botões
    els.btnUndo.disabled = isAnimating || state.history.length === 0;
    els.btnTransport.disabled = isAnimating || state.won;
    els.btnTransport.classList.toggle('ready-pulse', !isAnimating && !state.won && boatCount >= 1);
    els.btnHint.disabled = state.won;

    // Histórico
    renderHistory();
  }

  function renderHistory() {
    els.historyCountTag.textContent =
      state.moveLog.length === 1 ? '1 movimento' : `${state.moveLog.length} movimentos`;

    if (state.moveLog.length === 0) {
      els.moveHistory.innerHTML =
        '<li class="history-empty">Nenhuma travessia realizada ainda. Embarque até 2 personagens e clique em <strong>TRANSPORTAR</strong>!</li>';
      return;
    }

    els.moveHistory.innerHTML = '';
    state.moveLog.forEach((entry) => {
      const li = document.createElement('li');
      li.className = `history-entry dir-${entry.toSide}`;

      const step = document.createElement('span');
      step.className = 'history-step';
      step.textContent = entry.step;

      const desc = document.createElement('span');
      const arrow = entry.toSide === 'right' ? '→ Direita' : '← Esquerda';
      desc.innerHTML = `<strong>${entry.passengersText}</strong> <span style="color:#43627a">${arrow}</span>`;

      const snap = document.createElement('span');
      snap.className = 'history-state';
      snap.textContent = `E: ${entry.leftF}F ${entry.leftC}C | D: ${entry.rightF}F ${entry.rightC}C`;

      li.appendChild(step);
      li.appendChild(desc);
      li.appendChild(snap);
      els.moveHistory.appendChild(li);
    });

    els.moveHistory.scrollTop = els.moveHistory.scrollHeight;
  }

  // -----------------------------
  // Interações: embarcar / desembarcar
  // -----------------------------
  function handleCharacterClick(charId) {
    if (isAnimating || state.won) return;
    startTimerIfNeeded();

    const charObj = getCharById(charId);
    const loc = state.locations[charId];

    // Se já está na jangada -> desembarca de volta para a margem atual
    if (loc === 'boat') {
      state.locations[charId] = state.boatSide;
      state.boat = state.boat.filter((id) => id !== charId);
      sfx.disembark();
      setStatus(
        'info',
        '↩️',
        `<strong>${charObj.name}</strong> voltou para a ${sideName(state.boatSide)}. Passageiros na jangada: <strong>${state.boat.length}/${MAX_CAPACITY}</strong>.`
      );
      render();
      return;
    }

    // Se está na margem oposta -> orienta o jogador
    if (loc !== state.boatSide) {
      sfx.invalid();
      setStatus(
        'warning',
        '🛶',
        `A jangada está na <strong>${sideName(state.boatSide)}</strong>. Selecione personagens dessa margem para embarcar.`
      );
      return;
    }

    // Capacidade máxima de 2 pessoas
    if (state.boat.length >= MAX_CAPACITY) {
      sfx.invalid();
      setStatus(
        'warning',
        '⚠️',
        `A jangada suporta no máximo <strong>2 passageiros</strong> por viagem! Clique em um personagem embarcado para desembarcar e trocar.`
      );
      shakeRaft();
      return;
    }

    // Embarca
    state.locations[charId] = 'boat';
    state.boat.push(charId);
    sfx.embark();
    setStatus(
      'info',
      '✅',
      `<strong>${charObj.name}</strong> embarcou na jangada (${state.boat.length}/${MAX_CAPACITY}). Quando estiver pronto, clique em <strong>TRANSPORTAR</strong>!`
    );
    render();
  }

  function shakeRaft() {
    els.raftWrapper.classList.remove('is-shaking');
    // Força reflow para reiniciar animação
    void els.raftWrapper.offsetWidth;
    els.raftWrapper.classList.add('is-shaking');
    setTimeout(() => els.raftWrapper.classList.remove('is-shaking'), 480);
  }

  function pulseDangerBank(leftUnsafe, rightUnsafe) {
    if (leftUnsafe) {
      els.dangerLeft.classList.remove('active');
      void els.dangerLeft.offsetWidth;
      els.dangerLeft.classList.add('active');
      setTimeout(() => els.dangerLeft.classList.remove('active'), 1500);
    }
    if (rightUnsafe) {
      els.dangerRight.classList.remove('active');
      void els.dangerRight.offsetWidth;
      els.dangerRight.classList.add('active');
      setTimeout(() => els.dangerRight.classList.remove('active'), 1500);
    }
  }

  // -----------------------------
  // Transporte e validação de regras
  // -----------------------------
  function handleTransport() {
    if (isAnimating || state.won) return;
    startTimerIfNeeded();

    // Regra: jangada não pode atravessar vazia
    if (state.boat.length === 0) {
      state.invalidMoves += 1;
      sfx.invalid();
      shakeRaft();
      const msg =
        'A jangada não pode atravessar vazia! Selecione 1 ou 2 personagens da margem atual antes de clicar em TRANSPORTAR.';
      setStatus('error', '⚠️', msg);
      showAlertModal('Jangada Vazia', msg, null);
      render();
      return;
    }

    // Regra: capacidade máxima (segurança extra)
    if (state.boat.length > MAX_CAPACITY) {
      state.invalidMoves += 1;
      sfx.invalid();
      shakeRaft();
      const msg = 'A jangada suporta no máximo dois passageiros por viagem.';
      setStatus('error', '⚠️', msg);
      showAlertModal('Excesso de Passageiros', msg, null);
      render();
      return;
    }

    // Simula a travessia e o desembarque automático na margem de destino
    const originSide = state.boatSide;
    const targetSide = originSide === 'left' ? 'right' : 'left';
    const nextLocations = { ...state.locations };
    state.boat.forEach((id) => {
      nextLocations[id] = targetSide;
    });

    let leftF = 0;
    let leftC = 0;
    let rightF = 0;
    let rightC = 0;
    for (const c of INITIAL_CHARACTERS) {
      if (nextLocations[c.id] === 'left') {
        if (c.type === 'frade') leftF++;
        else leftC++;
      } else {
        if (c.type === 'frade') rightF++;
        else rightC++;
      }
    }

    const leftSafe = isBankSafe(leftF, leftC);
    const rightSafe = isBankSafe(rightF, rightC);

    if (!leftSafe || !rightSafe) {
      state.invalidMoves += 1;
      sfx.invalid();
      shakeRaft();
      pulseDangerBank(!leftSafe, !rightSafe);

      const where =
        !leftSafe && !rightSafe
          ? 'nas duas margens'
          : !leftSafe
            ? 'na margem esquerda'
            : 'na margem direita';

      const explanation =
        `Ops! Os canibais ficaram em maior número que os frades (${where}). ` +
        `Essa movimentação não é permitida. Tente outra estratégia!`;

      setStatus('error', '🚨', explanation);
      showAlertModal('Movimentação Não Permitida', explanation, {
        leftF,
        leftC,
        rightF,
        rightC,
        leftUnsafe: !leftSafe,
        rightUnsafe: !rightSafe,
      });
      render();
      return;
    }

    // Salva snapshot para DESFAZER JOGADA (com passageiros já na margem de origem)
    const savedLocations = { ...state.locations };
    state.boat.forEach((id) => {
      savedLocations[id] = originSide;
    });
    state.history.push({
      locations: savedLocations,
      boatSide: originSide,
      crossings: state.crossings,
      moveLogLength: state.moveLog.length,
    });

    // Conta composição embarcada para o registro
    let boatF = 0;
    let boatC = 0;
    const passengerIds = [...state.boat];
    passengerIds.forEach((id) => {
      const c = getCharById(id);
      if (c.type === 'frade') boatF++;
      else boatC++;
    });

    // Inicia animação visual de travessia
    isAnimating = true;
    els.btnTransport.disabled = true;
    els.btnUndo.disabled = true;

    const goingRight = targetSide === 'right';
    els.raftWrapper.classList.remove('facing-left', 'going-left', 'going-right');
    els.raftWrapper.classList.add('is-crossing', goingRight ? 'going-right' : 'going-left');
    if (!goingRight) {
      els.raftWrapper.classList.add('facing-left');
    }

    // Move a jangada
    state.boatSide = targetSide;
    els.raftWrapper.classList.toggle('at-left', targetSide === 'left');
    els.raftWrapper.classList.toggle('at-right', targetSide === 'right');
    sfx.cross();

    setStatus(
      'info',
      '⛵',
      `Atravessando o rio com <strong>${describeComposition(boatF, boatC)}</strong> rumo à <strong>${sideName(targetSide)}</strong>...`
    );

    // Após a chegada, desembarque automático
    setTimeout(() => {
      els.raftWrapper.classList.remove('is-crossing', 'going-left', 'going-right');
      passengerIds.forEach((id) => {
        state.locations[id] = targetSide;
      });
      state.boat = [];
      state.crossings += 1;
      state.moveLog.push({
        step: state.crossings,
        toSide: targetSide,
        passengersText: describeComposition(boatF, boatC),
        leftF,
        leftC,
        rightF,
        rightC,
      });

      isAnimating = false;
      sfx.arrive();

      // Verifica condição de vitória
      if (leftF === 0 && leftC === 0 && rightF === TOTAL_FRADES && rightC === TOTAL_CANIBAIS) {
        state.won = true;
        stopTimer();
        sfx.victory();
        render();
        setStatus(
          'success',
          '🏆',
          `<strong>PARABÉNS! DESAFIO CONCLUÍDO!</strong> Todos os 3 frades e 3 canibais chegaram em segurança à Margem Direita!`
        );
        showVictoryModal();
        startConfetti();
        return;
      }

      setStatus(
        'success',
        '👍',
        `Desembarque concluído na <strong>${sideName(targetSide)}</strong>! Agora selecione 1 ou 2 personagens dessa margem para continuar.`
      );
      render();
    }, 1380);
  }

  // -----------------------------
  // Desfazer jogada e Reiniciar
  // -----------------------------
  function handleUndo() {
    if (isAnimating || state.history.length === 0) return;
    stopConfetti();
    const prev = state.history.pop();
    state.locations = { ...prev.locations };
    state.boat = [];
    state.boatSide = prev.boatSide;
    state.crossings = prev.crossings;
    state.moveLog = state.moveLog.slice(0, prev.moveLogLength);
    state.won = false;

    sfx.undo();
    setStatus(
      'info',
      '↩️',
      `Última travessia desfeita! A jangada retornou para a <strong>${sideName(state.boatSide)}</strong>.`
    );
    render();
  }

  function handleRestart() {
    if (isAnimating) return;
    stopConfetti();
    closeAllModals();
    state = createInitialState();
    resetTimer();
    setStatus(
      'info',
      '🧭',
      `Jogo reiniciado! Clique em 1 ou 2 personagens da <strong>Margem Esquerda</strong> para embarcar na jangada e depois clique em <strong>TRANSPORTAR</strong>.`
    );
    render();
  }

  // -----------------------------
  // Solver BFS + Sistema de Dicas (3 Níveis)
  // -----------------------------
  function solveFromCurrentState() {
    const counts = countSidesIncludingBoat();
    const startKey = `${counts.leftF},${counts.leftC},${state.boatSide}`;
    const goalKey = `0,0,right`;

    if (startKey === goalKey) return [];

    const moves = [
      { f: 2, c: 0 },
      { f: 0, c: 2 },
      { f: 1, c: 1 },
      { f: 1, c: 0 },
      { f: 0, c: 1 },
    ];

    const queue = [{ leftF: counts.leftF, leftC: counts.leftC, side: state.boatSide, path: [] }];
    const visited = new Set([startKey]);

    while (queue.length > 0) {
      const curr = queue.shift();
      for (const m of moves) {
        const dir = curr.side === 'left' ? -1 : 1;
        const nLeftF = curr.leftF + dir * m.f;
        const nLeftC = curr.leftC + dir * m.c;
        const nRightF = TOTAL_FRADES - nLeftF;
        const nRightC = TOTAL_CANIBAIS - nLeftC;

        if (nLeftF < 0 || nLeftC < 0 || nLeftF > TOTAL_FRADES || nLeftC > TOTAL_CANIBAIS) {
          continue;
        }
        if (!isStateSafe(nLeftF, nLeftC, nRightF, nRightC)) {
          continue;
        }

        const nextSide = curr.side === 'left' ? 'right' : 'left';
        const key = `${nLeftF},${nLeftC},${nextSide}`;
        if (visited.has(key)) continue;
        visited.add(key);

        const nextPath = [...curr.path, { f: m.f, c: m.c, from: curr.side, to: nextSide }];
        if (key === goalKey) {
          return nextPath;
        }
        queue.push({ leftF: nLeftF, leftC: nLeftC, side: nextSide, path: nextPath });
      }
    }
    return null;
  }

  function getHintData(level) {
    const counts = countSidesIncludingBoat();
    const path = solveFromCurrentState();
    const nextMove = path && path.length > 0 ? path[0] : null;
    const remaining = path ? path.length : 0;

    if (level === 1) {
      let general = '';
      if (state.crossings === 0) {
        general =
          'Comece pensando na volta: a jangada precisa retornar com pelo menos um passageiro. Lembre-se de que os canibais podem ficar sozinhos em uma margem sem frades!';
      } else if (counts.leftF + counts.leftC <= 2) {
        general =
          'Você está muito perto do final! Observe quantos personagens ainda restam na margem esquerda e garanta que o desembarque final mantenha equilíbrio nas duas margens.';
      } else {
        general =
          'Tente equilibrar as duas margens usando viagens estratégicas de ida e volta. Às vezes é preciso trazer alguém de volta (ou até uma dupla mista) para evitar que os canibais superem os frades.';
      }
      return {
        label: 'Nível 1 – Orientação Geral',
        text: general,
        note: 'Quer uma pista um pouco mais direta? Avance para o Nível 2!',
      };
    }

    if (level === 2) {
      if (!nextMove) {
        return {
          label: 'Nível 2 – Possibilidade de Movimentação',
          text: 'Reavalie a situação usando o botão Desfazer Jogada para tentar outro caminho.',
          note: '',
        };
      }
      const total = nextMove.f + nextMove.c;
      const destLabel = sideName(nextMove.to);
      let desc = '';
      if (total === 2 && nextMove.f === 1 && nextMove.c === 1) {
        desc = `Nesta etapa, uma boa possibilidade é levar uma dupla mista (personagens diferentes) até a ${destLabel}.`;
      } else if (total === 2) {
        desc = `Nesta etapa, há uma travessia segura levando dois personagens do mesmo grupo até a ${destLabel}.`;
      } else {
        desc = `Nesta etapa, considere fazer uma viagem com apenas um passageiro rumo à ${destLabel} para manter as margens seguras.`;
      }
      return {
        label: 'Nível 2 – Possibilidade de Movimentação',
        text: desc,
        note: 'Se ainda tiver dúvidas, o Nível 3 indica exatamente a composição da próxima jogada (sem mover os personagens).',
      };
    }

    // Nível 3
    if (!nextMove) {
      return {
        label: 'Nível 3 – Próxima Jogada Recomendada',
        text: 'Não foi encontrada uma rota a partir deste estado. Use Desfazer Jogada ou Reiniciar.',
        note: '',
      };
    }

    const compText = describeComposition(nextMove.f, nextMove.c);
    return {
      label: 'Nível 3 – Próxima Jogada Recomendada',
      text: `Embarque ${compText} na ${sideName(nextMove.from)} e clique em TRANSPORTAR para levá-los até a ${sideName(nextMove.to)}.`,
      note: `A partir daqui, o menor caminho possível até a vitória leva ${remaining} ${remaining === 1 ? 'travessia' : 'travessias'}. (Faça a jogada manualmente para praticar!)`,
    };
  }

  function renderHintLevel(level) {
    currentHintLevel = level;
    els.hintTabs.forEach((tab) => {
      const isActive = Number(tab.dataset.hintLevel) === level;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    const data = getHintData(level);
    els.hintLevelLabel.textContent = data.label;
    els.hintText.textContent = data.text;
    els.hintExtraNote.textContent = data.note;

    if (level < 3) {
      els.btnNextHint.hidden = false;
      els.btnNextHint.textContent = `Ver dica de Nível ${level + 1} →`;
    } else {
      els.btnNextHint.hidden = true;
    }
  }

  function openHintModal() {
    if (state.won) return;
    startTimerIfNeeded();
    state.hintsUsed += 1;
    renderHintLevel(1);
    openModal(els.modalHint);
  }

  // -----------------------------
  // Controle de Modais
  // -----------------------------
  function openModal(modalEl) {
    modalEl.hidden = false;
    const focusTarget = modalEl.querySelector('.btn-primary, .btn-hint, .modal-close');
    if (focusTarget) focusTarget.focus();
  }

  function closeModal(modalEl) {
    modalEl.hidden = true;
  }

  function closeAllModals() {
    [els.modalRules, els.modalHint, els.modalAlert, els.modalVictory].forEach((m) => {
      m.hidden = true;
    });
  }

  function showAlertModal(title, message, summary) {
    document.getElementById('alert-title').textContent = title;
    els.alertMessage.textContent = message;

    if (summary) {
      els.alertVisualSummary.hidden = false;
      els.alertVisualSummary.innerHTML = `
        <div class="alert-bank-box ${summary.leftUnsafe ? 'bad' : ''}">
          <strong>Margem Esquerda ${summary.leftUnsafe ? '⚠️' : '✅'}</strong>
          <span>${summary.leftF} ${summary.leftF === 1 ? 'frade' : 'frades'} e ${summary.leftC} ${summary.leftC === 1 ? 'canibal' : 'canibais'}</span>
        </div>
        <div class="alert-bank-box ${summary.rightUnsafe ? 'bad' : ''}">
          <strong>Margem Direita ${summary.rightUnsafe ? '⚠️' : '✅'}</strong>
          <span>${summary.rightF} ${summary.rightF === 1 ? 'frade' : 'frades'} e ${summary.rightC} ${summary.rightC === 1 ? 'canibal' : 'canibais'}</span>
        </div>
      `;
    } else {
      els.alertVisualSummary.hidden = true;
      els.alertVisualSummary.innerHTML = '';
    }

    openModal(els.modalAlert);
  }

  function showVictoryModal() {
    els.vCrossings.textContent = state.crossings;
    els.vTime.textContent = formatTime(elapsedSeconds);
    els.vInvalid.textContent = state.invalidMoves;

    if (state.crossings === OPTIMAL_CROSSINGS && state.invalidMoves === 0) {
      els.victoryBadgeNote.textContent = '🌟 Desempenho perfeito! Solução ótima em 11 travessias e zero erros!';
    } else if (state.crossings === OPTIMAL_CROSSINGS) {
      els.victoryBadgeNote.textContent = '🥇 Excelente! Você concluiu no número mínimo de 11 travessias!';
    } else {
      els.victoryBadgeNote.textContent = `👏 Ótimo trabalho! Desafio concluído! Será que você consegue em ${OPTIMAL_CROSSINGS} travessias?`;
    }

    openModal(els.modalVictory);
  }

  // -----------------------------
  // Animação de Confete na Vitória
  // -----------------------------
  function startConfetti() {
    stopConfetti();
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const colors = ['#f59f00', '#2f9e44', '#0b7dc4', '#e03131', '#ae3ec9', '#ffd43b'];
    const particles = Array.from({ length: 130 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      w: 7 + Math.random() * 7,
      h: 5 + Math.random() * 5,
      vx: -2.2 + Math.random() * 4.4,
      vy: 2.6 + Math.random() * 4.2,
      rot: Math.random() * Math.PI * 2,
      vrot: -0.12 + Math.random() * 0.24,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const startTime = performance.now();

    function frame(now) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const elapsed = now - startTime;

      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (elapsed < 4500 && p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      if (elapsed < 6500) {
        confettiAnimId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        confettiAnimId = null;
      }
    }

    confettiAnimId = requestAnimationFrame(frame);
  }

  function stopConfetti() {
    if (confettiAnimId) {
      cancelAnimationFrame(confettiAnimId);
      confettiAnimId = null;
    }
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  // -----------------------------
  // Reflexão Educacional (localStorage)
  // -----------------------------
  function initReflection() {
    try {
      const saved = localStorage.getItem(REFLECTION_STORAGE_KEY);
      if (saved) {
        els.reflectionInput.value = saved;
      }
    } catch {
      // Ignora caso localStorage não esteja disponível
    }

    let saveTimer = null;
    els.reflectionInput.addEventListener('input', () => {
      els.reflectionSaved.textContent = 'Salvando...';
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          localStorage.setItem(REFLECTION_STORAGE_KEY, els.reflectionInput.value);
          els.reflectionSaved.textContent = '✓ Resposta salva neste navegador';
        } catch {
          els.reflectionSaved.textContent = '';
        }
      }, 400);
    });

    els.btnToggleGuide.addEventListener('click', () => {
      const isHidden = els.reflectionGuide.hidden;
      els.reflectionGuide.hidden = !isHidden;
      els.btnToggleGuide.textContent = isHidden
        ? 'Ocultar pista de discussão'
        : 'Ver pista de discussão para turma';
    });
  }

  // -----------------------------
  // Event Listeners
  // -----------------------------
  function bindEvents() {
    els.btnTransport.addEventListener('click', handleTransport);
    els.btnUndo.addEventListener('click', handleUndo);
    els.btnHint.addEventListener('click', openHintModal);
    els.btnRules.addEventListener('click', () => openModal(els.modalRules));
    els.btnRestart.addEventListener('click', handleRestart);

    els.btnSound.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      els.btnSound.setAttribute('aria-pressed', String(soundEnabled));
      els.soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
    });

    // Dicas
    els.hintTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        renderHintLevel(Number(tab.dataset.hintLevel));
      });
    });

    els.btnNextHint.addEventListener('click', () => {
      if (currentHintLevel < 3) {
        renderHintLevel(currentHintLevel + 1);
      }
    });

    // Vitória
    els.btnPlayAgain.addEventListener('click', handleRestart);
    els.btnGoLearn.addEventListener('click', () => {
      closeModal(els.modalVictory);
      document.getElementById('aprenda-section').scrollIntoView({ behavior: 'smooth' });
    });

    // Fechar modais via botão X ou clique fora
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.closeModal;
        const target = document.getElementById(modalId);
        if (target) closeModal(target);
      });
    });

    [els.modalRules, els.modalHint, els.modalAlert, els.modalVictory].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    // Teclado (ESC fecha modais)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllModals();
      }
    });
  }

  // -----------------------------
  // Inicialização
  // -----------------------------
  bindEvents();
  initReflection();
  render();
})();
