const preview = document.querySelector('.task-preview');
if (preview) {
  const buttons = preview.querySelectorAll('[data-select]');
  const panels = preview.querySelectorAll('[data-plate]');
  function selectExample(active) {
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button === active)));
    panels.forEach((panel) => { panel.hidden = panel.dataset.plate !== active.dataset.select; });
  }
  buttons.forEach((button) => button.addEventListener('click', () => selectExample(button)));
  selectExample(buttons[0]);
}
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
if ('IntersectionObserver' in window && matchMedia('(prefers-reduced-motion:no-preference)').matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('entered');
      observer.unobserve(entry.target);
    }
  });
  document.querySelectorAll('.product,.case,.quick,.essay').forEach((item) => observer.observe(item));
}
document.documentElement.classList.add('enhanced');
document.querySelectorAll('.simulation').forEach((demo) => {
  const choices = demo.querySelectorAll('button');
  const output = demo.querySelector('output');
  choices.forEach((choice) => choice.addEventListener('click', () => {
    choices.forEach((button) => button.setAttribute('aria-pressed', String(button === choice)));
    output.textContent = choice.dataset.result;
  }));
});

const delegation = document.querySelector('.delegation-builder');
if (delegation) {
  const english = document.documentElement.lang === 'en';
  const services = english ? {
    askovo: {
      name: 'Askovo',
      goal: 'Validate a product assumption that changes R&D investment with primary evidence, and return a reviewable decision basis.',
      acceptance: 'Primary evidence, counterevidence, coverage gaps and a product decision recommendation.'
    },
    growovo: {
      name: 'Growovo',
      goal: 'Run a small B2B acquisition and follow-up batch, and deliver buyer-accepted qualified opportunities or attended meetings.',
      acceptance: 'Qualified opportunities, attended meetings, follow-up records and full cost.'
    },
    verovo: {
      name: 'Verovo',
      goal: 'Audit one supplier billing period: map charges to actual tasks and return differences, missing evidence and disposition.',
      acceptance: 'Line-level reconciliation, difference evidence, missing-item list and open items.'
    }
  } : {
    askovo: {
      name: 'Askovo',
      goal: '用一手证据验证一项会影响研发投入的产品假设，并交回可复审的决定依据。',
      acceptance: '一手证据、反例、覆盖缺口和产品决定建议。'
    },
    growovo: {
      name: 'Growovo',
      goal: '代 B2B 团队执行一小批获客与跟进，交付买家认可的合格商机或实际到会的会议。',
      acceptance: '合格商机、实际到会、跟进记录和完整成本。'
    },
    verovo: {
      name: 'Verovo',
      goal: '核验一个供应商账期的 AI 支出：把费用对应到实际任务，列出差异、待补证据和处置建议。',
      acceptance: '逐项复核表、差异证据、待补材料清单，以及仍未核清的事项。'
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
    serviceButtons.forEach((button) => button.setAttribute(
      'aria-pressed', String(button.dataset.delegateService === service)));
    modeButtons.forEach((button) => button.setAttribute(
      'aria-pressed', String(button.dataset.delegateMode === mode)));
    hint.textContent = (english ? {
      askovo: 'For a consequential product decision that needs primary evidence and counterevidence.',
      growovo: 'For B2B teams with a sellable product but no full sales development function.',
      verovo: 'For teams with recurring AI spend that need to audit one supplier billing period first.'
    } : {
      askovo: '适合已经有一项有投入代价的产品决定、需要一手证据和反例的团队。',
      growovo: '适合已有可销售产品、缺少完整销售开发团队的 B2B 科技企业。',
      verovo: '适合有持续 AI 支出、希望先核清一个供应商账期的团队。'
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

async function copyText(value) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (error) {
      // Fall through to the selection-based copy path.
    }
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
  try {
    copied = document.execCommand('copy');
  } catch (error) {
    copied = false;
  }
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
