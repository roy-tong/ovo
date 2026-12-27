/* OVO Lab — Interactive Logic & Instrumental Kinetic Engine v3 */
(() => {
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const english = document.documentElement.lang === 'en';

  /* ---------- 1. Evidence Docket Tabs (Hero) ---------- */
  const preview = document.querySelector('.task-preview');
  if (preview) {
    const buttons = preview.querySelectorAll('[data-select]');
    const panels = preview.querySelectorAll('[data-plate]');
    function selectExample(active, animate) {
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button === active)));
      panels.forEach((panel) => {
        const show = panel.dataset.plate === active.dataset.select;
        panel.hidden = !show;
        if (show && animate && !reducedMotion) {
          panel.classList.remove('is-switching');
          void panel.offsetWidth;
          panel.classList.add('is-switching');
        }
      });
    }
    buttons.forEach((button) => button.addEventListener('click', () => selectExample(button, true)));
    if (buttons.length) selectExample(buttons[0], false);
  }

  /* ---------- 2. Category / Channel Filters ---------- */
  const filters = document.querySelectorAll('[data-filter]');
  function applyFilter(value) {
    filters.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === value)));
    document.querySelectorAll('[data-item]').forEach((item) => {
      item.hidden = value !== 'all' && item.dataset.item !== value;
    });
  }
  filters.forEach((button) => button.addEventListener('click', () => applyFilter(button.dataset.filter)));
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target && target.hidden && target.dataset.item) {
      applyFilter('all');
      target.scrollIntoView();
    }
  });

  /* ---------- 3. Interactive Simulation Widgets (with Animated Bar) ---------- */
  document.querySelectorAll('.simulation').forEach((demo) => {
    const choices = demo.querySelectorAll('button');
    const output = demo.querySelector('output');
    const meterBar = demo.querySelector('.sim-meter-bar');
    function activateChoice(choice) {
      choices.forEach((button) => button.setAttribute('aria-pressed', String(button === choice)));
      if (output && choice.dataset.result) output.textContent = choice.dataset.result;
      if (meterBar && choice.dataset.meter) meterBar.style.width = `${choice.dataset.meter}%`;
    }
    choices.forEach((choice) => choice.addEventListener('click', () => activateChoice(choice)));
    const initial = demo.querySelector('button[aria-pressed="true"]') || choices[0];
    if (initial && meterBar && initial.dataset.meter) {
      meterBar.style.width = `${initial.dataset.meter}%`;
    }
  });

  /* ---------- 4. Work Order Builder ---------- */
  const delegation = document.querySelector('.delegation-builder');
  if (delegation) {
    const services = english ? {
      verovo: {
        name: 'Verovo',
        goal: 'Audit one supplier billing period and task proof bundles: map charges to actual tasks, run route-bench if tool selection is in scope, and return differences, missing evidence and disposition.',
        acceptance: 'Line-level reconciliation, delivery proof check, missing-item list and open items.'
      },
      adovo: {
        name: 'Adovo',
        goal: 'Audit paid tracking waste and landing-page match across CN & global channels, pair creative experiments with authorized organic/B2B outreach, and reconcile net new-customer profit or qualified pipeline.',
        acceptance: 'Tracking & stockout audit, paused-first campaign pack, post-send readback receipts, and verified NC-CAC / POAS / pipeline report.'
      },
      resovo: {
        name: 'Resovo',
        goal: 'Validate a consequential product or research question with primary user evidence, counterevidence and dependency-tracked claims, returning a reviewable decision brief or deck.',
        acceptance: 'Primary evidence ledger, counterevidence, invalidation links and a reviewable decision brief.'
      },
      askovo: {
        name: 'Resovo (Market Mode)',
        goal: 'Validate a product assumption that changes R&D investment with primary evidence, and return a reviewable decision basis.',
        acceptance: 'Primary evidence, counterevidence, coverage gaps and a product decision recommendation.'
      },
      growovo: {
        name: 'Adovo (Organic & B2B)',
        goal: 'Run a small B2B acquisition and follow-up batch, and deliver buyer-accepted qualified opportunities or attended meetings.',
        acceptance: 'Qualified opportunities, attended meetings, follow-up records and full cost.'
      }
    } : {
      verovo: {
        name: 'Verovo',
        goal: '核验一个供应商账期的 AI 支出与任务交付证据包：把费用对应到实际任务，必要时用 route-bench 复测工具路由，列出差异、待补证据和处置建议。',
        acceptance: '逐项费用复核表、交付证据核对结论、待补材料清单，以及仍未核清的事项。'
      },
      adovo: {
        name: 'Adovo',
        goal: '排查国内外投放账户的追踪损耗与承接页断层，联动实证痛点创意测试与授权社媒/B2B 触达跟进，按实收新客净利或合格商机对账。',
        acceptance: '止损与承接体检单、默认暂停测试计划包、外发独立回读回执，以及新客净利（NC-CAC / POAS）或合格商机账单。'
      },
      resovo: {
        name: 'Resovo',
        goal: '用一手用户反馈、反证与依赖追踪账本验证一项影响投入的商业决定或研究命题，交回可复审的决策简报或研究报告。',
        acceptance: '一手证据账本、反例清单、上下游依赖关联和产品/研究决策建议。'
      },
      askovo: {
        name: 'Resovo（商业用研模式）',
        goal: '用一手证据验证一项会影响研发投入的产品假设，并交回可复审的决定依据。',
        acceptance: '一手证据、反例、覆盖缺口和产品决定建议。'
      },
      growovo: {
        name: 'Adovo（社媒与 B2B 外联）',
        goal: '代 B2B 团队执行一小批获客与跟进，交付买家认可的合格商机或实际到会的会议。',
        acceptance: '合格商机、实际到会、跟进记录和完整成本。'
      }
    };
    const modes = english ? {
      immediate: ['One task', 'Deliver the result and open items after this defined task.'],
      target: ['Goal managed', 'Keep working within authorization, budget and deadline until the goal is met, resources run out, or the goal is shown to be infeasible.'],
      ongoing: ['Long-running', 'Carry an ongoing business responsibility and report results and owner decisions on the agreed cadence.']
    } : {
      immediate: ['即时任务', '完成本次明确业务后交付结果和未决事项。'],
      target: ['目标托管', '在授权、预算和期限内持续推进，达到目标、资源耗尽或确认不可行时交付诊断。'],
      ongoing: ['长期托管', '持续承担一项业务职责，按约定周期汇报结果和需要负责人决定的事项。']
    };
    const serviceButtons = delegation.querySelectorAll('[data-delegate-service]');
    const modeButtons = delegation.querySelectorAll('[data-delegate-mode]');
    const prompt = document.getElementById('delegate-prompt');
    const modeLabel = document.getElementById('delegate-mode-label');
    const hint = document.getElementById('delegate-hint');
    const copy = document.getElementById('delegate-copy');
    let service = 'verovo';
    let mode = 'immediate';
    function renderDelegation() {
      const selected = services[service];
      const selectedMode = modes[mode];
      const text = english ? `OVO business delegation
Product: ${selected.name}
Goal: ${selected.goal}
Mode: ${selectedMode[0]}. ${selectedMode[1]}
Success: ${selected.acceptance}
Constraints: Use existing authorized material first; resolve ordinary problems yourself; label unsupported conclusions as hypotheses; never invent demand, growth, savings or external adoption; escalate only material business decisions.` : `OVO 业务委托
产品：${selected.name}
目标：${selected.goal}
委托方式：${selectedMode[0]}。${selectedMode[1]}
成功标准：${selected.acceptance}
约束：先使用已有授权资料；普通问题自行解决；没有证据的判断标为假设；不虚构需求、增长、节省或外部采用；重大经营决定再请求确认。`;
      prompt.textContent = text;
      copy.dataset.copy = text;
      modeLabel.textContent = selectedMode[0];
      serviceButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.delegateService === service)));
      modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.delegateMode === mode)));
      hint.textContent = (english ? {
        verovo: 'For teams with recurring AI spend that need to audit one supplier billing period, verify task proof bundles, or benchmark tool routing.',
        adovo: 'For brands and B2B teams that want paid waste stopped first, paired with creative/landing fixes and authorized social or outbound outreach.',
        resovo: 'For consequential product decisions, long-horizon papers, or evidence briefs that need primary sources, counterevidence, and invalidation tracking.',
        askovo: 'For a consequential product decision that needs primary evidence and counterevidence.',
        growovo: 'For B2B teams with a sellable product but no full sales development function.'
      } : {
        verovo: '适合有持续 AI 支出、希望先核清一个供应商账期、复核交付证据包或验证工具路由的团队。',
        adovo: '适合有线上买量或获客预算、希望先止损并联动创意改页与社媒/B2B 触达的品牌与科技企业。',
        resovo: '适合需要一手买手证据、反证与依赖追踪的重大产品决定、长周期科研课题或深度行业报告。',
        askovo: '适合已经有一项有投入代价的产品决定、需要一手证据和反例的团队。',
        growovo: '适合已有可销售产品、缺少完整销售开发团队的 B2B 科技企业。'
      })[service];
    }
    serviceButtons.forEach((button) => button.addEventListener('click', () => {
      service = button.dataset.delegateService;
      renderDelegation();
    }));
    modeButtons.forEach((button) => button.addEventListener('click', () => {
      mode = button.dataset.delegateMode;
      renderDelegation();
    }));
    renderDelegation();
  }

  /* ---------- 5. Copy Helper + Auto Terminal Copy Buttons ---------- */
  async function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (error) { /* fallback */ }
    }
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.focus();
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (error) { copied = false; }
    area.remove();
    return copied;
  }

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const original = button.textContent;
      const copied = await copyText(button.dataset.copy);
      button.textContent = copied ? button.dataset.copied : button.dataset.failed;
      window.setTimeout(() => { button.textContent = original; }, 1800);
    });
  });

  document.querySelectorAll('.terminal').forEach((term) => {
    const code = term.querySelector('pre code');
    if (!code || term.querySelector('.term-copy-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'term-copy-btn';
    btn.textContent = english ? 'COPY' : '复制';
    btn.addEventListener('click', async () => {
      const ok = await copyText(code.textContent.trim());
      btn.textContent = ok ? (english ? 'COPIED ✓' : '已复制 ✓') : 'ERR';
      btn.classList.toggle('is-copied', ok);
      window.setTimeout(() => {
        btn.textContent = english ? 'COPY' : '复制';
        btn.classList.remove('is-copied');
      }, 1500);
    });
    term.appendChild(btn);
  });

  document.documentElement.classList.add('enhanced');
  if (reducedMotion) return;

  /* ---------- 6. Top Phosphor Scroll Progress Rail ---------- */
  const rail = document.createElement('div');
  rail.className = 'ovo-progress-rail';
  rail.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('div');
  fill.className = 'ovo-progress-fill';
  rail.appendChild(fill);
  document.body.appendChild(rail);

  let scrollTicking = false;
  function updateScrollBar() {
    scrollTicking = false;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / max));
    fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }
  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(updateScrollBar);
    }
  }, { passive: true });
  updateScrollBar();

  /* ---------- 7. Live 2D Optical Telemetry Canvas in Hero ---------- */
  const hero = document.querySelector('.hero');
  if (hero) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    hero.insertBefore(canvas, hero.firstChild);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
      let visible = true;
      const pointer = { x: -999, y: -999, active: false };
      const nodes = [];
      const NODE_COUNT = 34;

      function resize() {
        const rect = hero.getBoundingClientRect();
        w = Math.max(320, Math.floor(rect.width));
        h = Math.max(320, Math.floor(rect.height));
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!nodes.length) {
          for (let i = 0; i < NODE_COUNT; i++) {
            nodes.push({
              x: Math.random() * w,
              y: Math.random() * h,
              vx: (Math.random() - 0.5) * 0.28,
              vy: (Math.random() - 0.5) * 0.24,
              r: 1.2 + Math.random() * 1.4,
              accent: i % 5 === 0
            });
          }
        }
      }
      resize();
      window.addEventListener('resize', resize, { passive: true });

      const orbital = hero.querySelector('.hero-orbital');
      hero.addEventListener('pointermove', (e) => {
        const rect = hero.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        pointer.x = x;
        pointer.y = y;
        pointer.active = true;
        hero.style.setProperty('--mx', `${((x / rect.width) * 100).toFixed(1)}%`);
        hero.style.setProperty('--my', `${((y / rect.height) * 100).toFixed(1)}%`);
        if (orbital) {
          const dx = ((x / rect.width) - 0.5) * 14;
          const dy = ((y / rect.height) - 0.5) * 10;
          orbital.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${(dx * 0.45).toFixed(1)}deg)`;
        }
      }, { passive: true });
      hero.addEventListener('pointerleave', () => {
        pointer.active = false;
        if (orbital) orbital.style.transform = '';
      });

      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
          visible = entries[0].isIntersecting;
        }, { threshold: 0.02 }).observe(hero);
      }

      let t = 0;
      function draw() {
        requestAnimationFrame(draw);
        if (!visible) return;
        t += 0.008;
        ctx.clearRect(0, 0, w, h);

        // Orbiting telemetry arcs anchored near right top-mid
        const cx = w * 0.82;
        const cy = h * 0.24;
        ctx.save();
        ctx.strokeStyle = 'rgba(197,237,112,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 180, t, t + Math.PI * 0.65);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(239,113,75,0.07)';
        ctx.beginPath();
        ctx.arc(cx, cy, 245, -t * 0.7, -t * 0.7 + Math.PI * 0.45);
        ctx.stroke();
        ctx.restore();

        // Update & link coordinate nodes
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > w) n.vx *= -1;
          if (n.y < 0 || n.y > h) n.vy *= -1;

          for (let j = i + 1; j < nodes.length; j++) {
            const m = nodes[j];
            const dx = n.x - m.x;
            const dy = n.y - m.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 17500) {
              const alpha = (1 - Math.sqrt(d2) / 132) * 0.14;
              ctx.strokeStyle = `rgba(197,237,112,${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.75;
              ctx.beginPath();
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(m.x, m.y);
              ctx.stroke();
            }
          }

          if (pointer.active) {
            const pdx = n.x - pointer.x;
            const pdy = n.y - pointer.y;
            const pd = Math.hypot(pdx, pdy);
            if (pd < 190) {
              const alpha = (1 - pd / 190) * 0.34;
              ctx.strokeStyle = `rgba(197,237,112,${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(pointer.x, pointer.y);
              ctx.stroke();
            }
          }

          ctx.fillStyle = n.accent ? 'rgba(197,237,112,0.58)' : 'rgba(137,145,139,0.34)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      requestAnimationFrame(draw);
    }
  }

  /* ---------- 8. 3D Specular Tilt on Hero Evidence Docket ---------- */
  const sheets = document.querySelector('.sheets');
  if (sheets) {
    sheets.addEventListener('pointermove', (e) => {
      const rect = sheets.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * 6.5;
      const ry = (px - 0.5) * 7.5;
      sheets.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
      sheets.querySelectorAll('.sheet').forEach((s) => {
        s.style.setProperty('--cx', `${(px * 100).toFixed(1)}%`);
        s.style.setProperty('--cy', `${(py * 100).toFixed(1)}%`);
      });
    }, { passive: true });
    sheets.addEventListener('pointerleave', () => {
      sheets.style.transform = '';
    });
  }

  /* ---------- 9. Pointer-Tracked Radial Beam on Cards ---------- */
  const beamCards = document.querySelectorAll('.research-card,.eng-card,.folio-panel,.incubation-card,.founder-card');
  beamCards.forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--cx', `${(e.clientX - r.left).toFixed(1)}px`);
      card.style.setProperty('--cy', `${(e.clientY - r.top).toFixed(1)}px`);
    }, { passive: true });
  });

  /* ---------- 10. Subtle Magnetic Pull on Primary Buttons ---------- */
  document.querySelectorAll('.btn-phosphor,.btn-signal,.pill').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const dx = ((e.clientX - r.left) / r.width - 0.5) * 8;
      const dy = ((e.clientY - r.top) / r.height - 0.5) * 6;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }, { passive: true });
    btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
  });

  /* ---------- 11. Progressive Staggered Scroll Reveals & Odometer ---------- */
  document.documentElement.classList.add('k-ready');
  const revealSelectors = '.evidence-node,.research-card,.eng-card,.row,.steps li,.incubation-card,.product,.case,.quick,.essay,.journal-row,.founder-card,.research-boundary';
  const revealTargets = Array.from(document.querySelectorAll(revealSelectors));
  revealTargets.forEach((el) => {
    el.classList.add('k-reveal');
    const parent = el.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter((c) => c.matches && c.matches(revealSelectors));
      const idx = siblings.indexOf(el);
      if (idx >= 0) el.style.setProperty('--k-delay', `${Math.min(idx * 65, 340)}ms`);
    }
  });

  function animateCounter(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    const target = parseFloat(el.dataset.count);
    if (Number.isNaN(target)) return;
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const prefix = el.dataset.prefix || '';
    const suffix = el.dataset.suffix || '';
    const formatComma = el.dataset.comma !== 'false';
    const duration = 950;
    const start = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      const current = target * eased;
      const formatted = formatComma
        ? current.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        : current.toFixed(decimals);
      el.textContent = `${prefix}${formatted}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  if ('IntersectionObserver' in window) {
    const revObs = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in', 'entered');
        revObs.unobserve(entry.target);
      }
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    revealTargets.forEach((el) => revObs.observe(el));

    const cntObs = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        animateCounter(entry.target);
        cntObs.unobserve(entry.target);
      }
    }, { threshold: 0.2 });
    document.querySelectorAll('[data-count]').forEach((el) => cntObs.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add('is-in', 'entered'));
  }
})();
