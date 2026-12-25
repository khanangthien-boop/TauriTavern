// @ts-check

/**
 * CSS-driven structural redesign of the upstream AI Response panel ("Control Deck").
 *
 * No upstream node is reparented, cloned or reordered in the DOM: handlers, extension
 * selectors (e.g. `#range_block_openai`, `#ai_response_configuration`) and inline display
 * toggles keep working unchanged. The adapter only adds marker classes, CSS row variables,
 * a `data-ttui-tab` attribute and its own hero/tabbar chrome. CSS then rearranges the
 * native children into a two-column form grid with reordered semantic groups and headers.
 *
 * Every class, variable, attribute and injected node is tracked and removed on disable.
 */
const SECTIONS = [
    { id: 'presets', label: 'Presets', icon: 'fa-solid fa-bookmark' },
    { id: 'output', label: 'Output', icon: 'fa-solid fa-bolt' },
    { id: 'sampling', label: 'Sampling', icon: 'fa-solid fa-gauge-high' },
    { id: 'advanced', label: 'Advanced', icon: 'fa-solid fa-sliders' },
];

const DEFAULT_TAB = 'presets';
const FALLBACK_TAB = 'sampling';

/** Containers whose native children are rearranged by CSS. */
const STAGE_IDS = [
    'pro-settings-block',
    'range_block_novel',
    'range_block_openai',
    'range_block_textgenerationwebui',
    'kobold_api-settings',
    'novel_api-settings',
    'textgenerationwebui_api-settings',
    'openai_settings',
];

/** Semantic groups control the visual order (not the DOM order) inside each stage. */
const GROUPS = [
    {
        key: 'core',
        label: '01 · Core sampling',
        ids: ['temp_openai', 'top_p_openai', 'top_k_openai', 'min_p_openai', 'top_a_openai',
            'temp_novel', 'top_p_novel', 'top_k_novel', 'min_p_novel', 'top_a_novel', 'typical_p_novel', 'top_p'],
    },
    {
        key: 'penalties',
        label: '02 · Penalties',
        ids: ['freq_pen_openai', 'pres_pen_openai', 'repetition_penalty_openai',
            'rep_pen_novel', 'rep_pen_size_novel', 'rep_pen_slope_novel',
            'rep_pen_freq_novel', 'rep_pen_presence_novel', 'phrase_rep_pen_novel'],
    },
    {
        key: 'limits',
        label: '03 · Limits & behavior',
        ids: ['oai_max_context_unlocked', 'openai_max_context', 'openai_max_tokens', 'n_openai',
            'openrouter_middleout', 'seed_openai', 'stream_openai', 'amount_gen', 'max_context'],
    },
    {
        key: 'shaping',
        label: '04 · Cutoff & shaping',
        ids: ['tail_free_sampling_novel', 'mirostat_tau_novel', 'mirostat_lr_novel',
            'math1_temp_novel', 'math1_quad_novel', 'math1_quad_entropy_scale_novel',
            'min_length_novel'],
    },
    {
        key: 'tools',
        label: '05 · Prompt tools',
        ids: ['nai_preamble_textarea', 'nai_banned_tokens', 'banned_tokens_novel',
            'novelai_logit_bias_new_entry', 'openai_logit_bias_preset'],
        selectors: ['.inline-drawer'],
    },
    {
        key: 'extra',
        label: '06 · Extensions & more',
        ids: [],
    },
];

const STAGE_MARKERS = ['ttui-ai-stage', 'ttui-ai-stage-on', 'ttui-ai-slot',
    'ttui-ai-group-start', 'ttui-ai-wide-item', 'ttui-ai-rule',
    ...GROUPS.map(group => `ttui-ai-grp-${group.key}`)];
const ROW_PROPERTIES = ['--ttui-row', '--ttui-head-row'];

/**
 * @param {string} tag
 * @param {string} className
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function createElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

/**
 * Direct child containers with exactly one label and one control can be dissolved by
 * `display: contents` so CSS places the label and control in two separate grid columns.
 * @param {Element} child
 * @returns {boolean}
 */
function isSlot(child) {
    if (!(child instanceof HTMLElement)) return false;
    if (child.tagName === 'HR' || child.matches('.inline-drawer, .tt-gp-bar')) return false;
    if (!child.querySelector('input, select, textarea')) return false;
    const elements = Array.from(child.children);
    if (elements.length !== 2) return false;
    return elements[0].matches('.range-block-title, small, .checkbox_label, label')
        && elements[1].matches('.range-block-range-and-counter, .wide100p, .flex-container, .toggle-description, .checkbox_label');
}

/**
 * @param {Element} child
 * @returns {number}
 */
function groupIndexFor(child) {
    const candidates = [child.id];
    const control = child.querySelector('input, select, textarea');
    if (control instanceof HTMLElement && control.id) candidates.push(control.id);
    for (const id of candidates) {
        for (let index = 0; index < GROUPS.length; index += 1) {
            if (GROUPS[index].ids.includes(id)) return index;
        }
    }
    for (let index = 0; index < GROUPS.length; index += 1) {
        for (const selector of GROUPS[index].selectors ?? []) {
            if (child.matches(selector) || child.querySelector(selector)) return index;
        }
    }
    return GROUPS.length - 1;
}

/**
 * @param {Element} child
 * @param {number} groupIndex
 * @returns {number}
 */
function controlOrderFor(child, groupIndex) {
    const ids = GROUPS[groupIndex].ids;
    const candidates = [child.id];
    const control = child.querySelector('input, select, textarea');
    if (control instanceof HTMLElement && control.id) candidates.push(control.id);
    for (const id of candidates) {
        const position = ids.indexOf(id);
        if (position >= 0) return position;
    }
    return ids.length;
}

/** @returns {() => void} restore function */
export function installAiResponseStructure() {
    const panel = document.getElementById('left-nav-panel');
    const scroll = panel?.querySelector('.scrollableInner');
    const source = document.getElementById('ai_response_configuration');

    if (!(panel instanceof HTMLElement) || !(scroll instanceof HTMLElement) || !(source instanceof HTMLElement)) {
        console.warn('TauriTavern UI: AI Response structure skipped; upstream panel markup not found.');
        return () => {};
    }

    if (scroll.querySelector('.ttui-ai-layout')) {
        return () => {};
    }

    const outputBlock = document.getElementById('common-gen-settings-block');

    /** @type {Set<Element>} */
    const classedNodes = new Set();
    /** @type {Set<HTMLElement>} */
    const styledNodes = new Set();
    /** @type {MutationObserver[]} */
    const observers = [];

    /** @param {Element} element @param {string} className */
    function markClass(element, className) {
        if (!element.classList.contains(className)) {
            element.classList.add(className);
            classedNodes.add(element);
        }
    }

    /** @param {HTMLElement} element @param {string} name @param {string} value */
    function markVar(element, name, value) {
        if (element.style.getPropertyValue(name) !== value) {
            element.style.setProperty(name, value);
            styledNodes.add(element);
        }
    }

    /**
     * Assign CSS grid rows by semantic group. This is a pure style/layout plan:
     * no upstream element is moved in the DOM.
     * @param {HTMLElement} stage
     */
    function layoutStage(stage) {
        /** @type {Array<{ child: HTMLElement, groupIndex: number, order: number }>} */
        const items = [];
        for (const child of Array.from(stage.children)) {
            if (!(child instanceof HTMLElement)) continue;
            if (child.classList.contains('ttui-ai-layout') || child.classList.contains('ttui-ai-chrome')) continue;
            if (child.tagName === 'HR') {
                markClass(child, 'ttui-ai-rule');
                continue;
            }
            const groupIndex = groupIndexFor(child);
            items.push({ child, groupIndex, order: controlOrderFor(child, groupIndex) });
        }
        items.sort((a, b) => a.groupIndex - b.groupIndex || a.order - b.order);

        let row = 1;
        for (let index = 0; index < items.length; index += 1) {
            const { child, groupIndex } = items[index];
            const slot = isSlot(child);
            markClass(child, slot ? 'ttui-ai-slot' : 'ttui-ai-wide-item');
            markClass(child, `ttui-ai-grp-${GROUPS[groupIndex].key}`);

            const isGroupStart = index === 0 || items[index - 1].groupIndex !== groupIndex;
            if (isGroupStart) {
                markClass(child, 'ttui-ai-group-start');
                markVar(child, '--ttui-head-row', String(row));
                row += 1;
            }
            markVar(child, '--ttui-row', String(row));
            row += 1;
        }
        stage.dataset.ttuiRows = String(row - 1);
    }

    // Add our own chrome next to (not inside) the native block container.
    const layout = createElement('div', 'ttui-ai-layout ttui-ai-chrome');
    const hero = createElement('header', 'ttui-ai-hero');
    const mark = createElement('span', 'ttui-ai-hero-mark');
    const markIcon = createElement('i', 'fa-solid fa-sliders');
    markIcon.setAttribute('aria-hidden', 'true');
    mark.append(markIcon);
    const copy = createElement('div', 'ttui-ai-hero-copy');
    copy.append(
        createElement('span', 'ttui-ai-hero-eyebrow', 'AI Response'),
        createElement('h2', 'ttui-ai-hero-title', 'Control Deck'),
    );
    const chip = createElement('span', 'ttui-ai-hero-chip');
    const chipDot = createElement('i', 'fa-solid fa-circle');
    chipDot.setAttribute('aria-hidden', 'true');
    chip.append(chipDot, document.createTextNode('Active'));
    hero.append(mark, copy, chip);

    const tabbar = createElement('div', 'ttui-ai-tabbar');
    tabbar.setAttribute('role', 'tablist');
    tabbar.setAttribute('aria-label', 'AI Response controls');
    layout.append(hero, tabbar);
    scroll.prepend(layout);

    /** @type {Map<string, HTMLElement>} */
    const tabButtons = new Map();
    for (const section of SECTIONS) {
        const button = createElement('button', 'ttui-ai-tab');
        button.type = 'button';
        button.id = `ttui-ai-tab-${section.id}`;
        button.dataset.ttuiTab = section.id;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', 'ai_response_configuration');
        button.setAttribute('aria-selected', 'false');
        const icon = createElement('i', section.icon);
        icon.setAttribute('aria-hidden', 'true');
        button.append(icon, createElement('span', '', section.label));
        button.addEventListener('click', () => {
            activateTab(section.id);
        });
        tabbar.append(button);
        tabButtons.set(section.id, button);
    }

    const outputButton = tabButtons.get('output') ?? null;
    const fallbackTab = tabButtons.has(FALLBACK_TAB) ? FALLBACK_TAB : /** @type {string} */ (tabButtons.keys().next().value);
    const initialTab = tabButtons.has(DEFAULT_TAB) ? DEFAULT_TAB : fallbackTab;
    let activeTab = initialTab;
    let outputHidden = false;

    function paintTabs() {
        source.dataset.ttuiTab = activeTab;
        for (const [id, button] of tabButtons) {
            const isActive = id === activeTab;
            button.setAttribute('aria-selected', String(isActive));
            button.tabIndex = isActive ? 0 : -1;
            button.classList.toggle('ttui-is-active', isActive);
        }
        layout.dataset.ttuiTab = activeTab;
    }

    /** @param {string} id @returns {boolean} */
    function activateTab(id) {
        if (!tabButtons.has(id)) return false;
        if (id === 'output' && outputHidden) return activateTab(fallbackTab);
        activeTab = id;
        paintTabs();
        return true;
    }

    function isOutputBlocked() {
        if (!(outputBlock instanceof HTMLElement)) return false;
        return outputBlock.hidden || outputBlock.style.display === 'none';
    }

    function syncOutputAvailability() {
        const nextHidden = isOutputBlocked();
        outputHidden = nextHidden;
        if (outputButton) {
            outputButton.hidden = nextHidden;
            outputButton.disabled = nextHidden;
            if (nextHidden) outputButton.setAttribute('aria-hidden', 'true');
            else outputButton.removeAttribute('aria-hidden');
        }
        if (nextHidden && activeTab === 'output') {
            activateTab(fallbackTab);
            return;
        }
        paintTabs();
    }

    /** @param {KeyboardEvent} event */
    function handleTabKeydown(event) {
        const navigationKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
        if (!navigationKeys.includes(event.key)) return;
        const available = [...tabButtons.entries()]
            .filter(([, button]) => !button.disabled && !button.hidden)
            .map(([id]) => id);
        if (available.length === 0) return;
        const currentIndex = Math.max(0, available.indexOf(activeTab));
        let nextIndex = currentIndex;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % available.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + available.length) % available.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = available.length - 1;
        event.preventDefault();
        const nextId = available[nextIndex];
        if (!nextId) return;
        activateTab(nextId);
        const nextButton = tabButtons.get(nextId);
        if (nextButton && document.activeElement !== nextButton) nextButton.focus();
    }
    tabbar.addEventListener('keydown', handleTabKeydown);

    /** @type {HTMLElement[]} */
    const stages = [];
    for (const id of STAGE_IDS) {
        const stage = document.getElementById(id);
        if (!(stage instanceof HTMLElement) || !source.contains(stage)) continue;
        markClass(stage, 'ttui-ai-stage');
        if (stage.style.display !== 'none') markClass(stage, 'ttui-ai-stage-on');
        layoutStage(stage);
        stages.push(stage);
    }

    paintTabs();
    syncOutputAvailability();

    if (typeof MutationObserver === 'function') {
        // Upstream toggles provider stages with inline `display`; track visibility in a class
        // so our `display: grid !important` never overrides an upstream `display: none`.
        for (const stage of stages) {
            const observer = new MutationObserver(() => {
                stage.classList.toggle('ttui-ai-stage-on', stage.style.display !== 'none');
                layoutStage(stage);
            });
            observer.observe(stage, { attributes: true, attributeFilter: ['style'], childList: true });
            observers.push(observer);
        }
        if (outputBlock instanceof HTMLElement) {
            const outputObserver = new MutationObserver(() => {
                syncOutputAvailability();
            });
            outputObserver.observe(outputBlock, { attributes: true, attributeFilter: ['style', 'hidden'] });
            observers.push(outputObserver);
        }
    }

    let restored = false;
    return () => {
        if (restored) return;
        restored = true;
        for (const observer of observers) observer.disconnect();
        observers.length = 0;

        for (const element of styledNodes) {
            for (const property of ROW_PROPERTIES) element.style.removeProperty(property);
        }
        styledNodes.clear();

        for (const element of classedNodes) {
            for (const className of STAGE_MARKERS) element.classList.remove(className);
            delete element.dataset.ttuiRows;
        }
        classedNodes.clear();

        delete source.dataset.ttuiTab;
        layout.remove();
    };
}
