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
      goal: 'Decide whether a product direction is worth pursuing and return an executable product plan.',
      acceptance: 'Real demand, counterevidence, product boundaries and next development actions.'
    },
    growovo: {
      name: 'Growovo',
      goal: 'Find real users and grow adoption while reducing the owner’s daily operating work.',
      acceptance: 'Record real interactions, first use, retention and decisions that need the owner.'
    },
    verovo: {
      name: 'Verovo',
      goal: 'Know what the agents cost and deliver: audit AI spend and improve return on investment.',
      acceptance: 'Deliver confirmed charges, billing differences, optimization experiments and open items.'
    }
  } : {
    askovo: {
      name: 'Askovo',
      goal: '判断一个产品方向是否值得投入，并给出可执行的产品方案。',
      acceptance: '得到真实需求、反例、产品边界和下一步研发建议。'
    },
    growovo: {
      name: 'Growovo',
      goal: '找到真正的用户、推动产品增长，并减少负责人每天指挥运营的时间。',
      acceptance: '记录真实互动、首次使用、留存和需要负责人决定的事项。'
    },
    verovo: {
      name: 'Verovo',
      goal: '知道 Agent 花了多少钱、又交付了什么：核验费用异常并改善投入产出。',
      acceptance: '交付已确认费用、账单差异、优化实验和仍未核清的事项。'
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
  let service = 'askovo';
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
      askovo: 'For a clear product question that needs real research judgment and an executable plan.',
      growovo: 'For teams that need continuous acquisition, user follow-up or less daily operating work.',
      verovo: 'For teams using several AI tools that need to verify charges and improve return on investment.'
    } : {
      askovo: '适合已经有一个明确产品问题、希望拿回研究判断和可执行方案的场景。',
      growovo: '适合需要持续获客、跟进用户或减少日常运营劳动的产品团队。',
      verovo: '适合同时使用多个 AI 工具、希望核清费用并改善投入产出的团队。'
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
