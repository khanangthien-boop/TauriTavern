// @ts-check

/**
 * Structural redesign of the upstream AI Response panel as a tabbed "Control Deck".
 *
 * The four native blocks stay the same nodes (never cloned or recreated) and are moved into
 * real tab panels inside the same `.scrollableInner`: Presets, Output, Sampling and Advanced.
 * Only the active tab's panel is visible; the Output tab hides itself and falls back to
 * Sampling while upstream hides `#common-gen-settings-block` (e.g. for OpenAI).
 *
 * Provider containers that upstream toggles with inline `display` are never restyled as
 * grids themselves (inline display would conflict). Instead their children are wrapped in
 * a `.ttui-ai-grid` inside the provider container, so hiding the provider still hides the
 * grid. Existing untoggled containers (e.g. `#pro-settings-block`) simply receive the
 * `.ttui-ai-grid` class. Every moved node and class is recorded and restored on disable.
 */
const SECTIONS = [
    { id: 'presets', label: 'Presets', icon: 'fa-solid fa-bookmark', blocks: ['respective-presets-block'] },
    { id: 'output', label: 'Output', icon: 'fa-solid fa-bolt', blocks: ['common-gen-settings-block'] },
    { id: 'sampling', label: 'Sampling', icon: 'fa-solid fa-gauge-high', blocks: ['respective-ranges-and-temps'] },
    { id: 'advanced', label: 'Advanced', icon: 'fa-solid fa-sliders', blocks: ['advanced-ai-config-block'] },
];

const DEFAULT_TAB = 'presets';
const FALLBACK_TAB = 'sampling';

/** Provider containers upstream shows/hides with inline `display`. */
const WRAPPED_PROVIDERS = [
    'range_block_novel',
    'range_block_openai',
    'range_block_textgenerationwebui',
    'kobold_api-settings',
    'novel_api-settings',
    'textgenerationwebui_api-settings',
    'openai_settings',
];

const WIDE_SELECTOR = 'textarea, select, input[type="text"], .text_pole, .menu_button, .prompt_order, .logit_bias_list, .inline-drawer, #completion_prompt_manager';
const MARKER_CLASSES = ['ttui-ai-wide', 'ttui-ai-tile', 'ttui-ai-slider-tile', 'ttui-ai-rule', 'ttui-ai-grid'];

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
 * @param {Element} child
 * @returns {boolean}
 */
function isWideChild(child) {
    if (child.classList.contains('ttui-ai-grid')) return true;
    // A range block that only wraps a numeric text_pole (e.g. max tokens, seed) fits a tile.
    if (child.classList.contains('range-block')
        && child.querySelector('input[type="number"].text_pole')
        && !child.querySelector('select, textarea, input[type="text"], input[type="search"], .menu_button, .prompt_order, .logit_bias_list, .inline-drawer, #completion_prompt_manager')) {
        return false;
    }
    if (child.matches(WIDE_SELECTOR)) return true;
    if (child.querySelector(WIDE_SELECTOR)) return true;
    if (child.tagName === 'HR') return true;
    if (child.tagName !== 'DIV' && child.tagName !== 'SECTION' && child.tagName !== 'ARTICLE') return true;
    if (child.querySelectorAll('input[type="range"]').length >= 3) return true;
    return false;
}

/**
 * @param {HTMLElement} panel
 * @returns {HTMLElement[]}
 */
function findExistingHosts(panel) {
    /** @type {HTMLElement[]} */
    const hosts = [];
    const proSettings = panel.querySelector('#pro-settings-block');
    if (proSettings instanceof HTMLElement) hosts.push(proSettings);

    for (const [containerId, hostClass] of [
        ['kobold_api-settings', 'gap10h5v'],
        ['textgenerationwebui_api-settings', 'gap10h5v'],
    ]) {
        const container = panel.querySelector(`#${containerId}`);
        if (!(container instanceof HTMLElement)) continue;
        for (const child of Array.from(container.children)) {
            if (child instanceof HTMLElement && child.classList.contains(hostClass) && child.classList.contains('flex-container')) {
                hosts.push(child);
            }
        }
    }

    const openaiSettings = panel.querySelector('#openai_settings');
    if (openaiSettings instanceof HTMLElement) {
        for (const child of Array.from(openaiSettings.children)) {
            if (!(child instanceof HTMLElement)) continue;
            if (child.tagName !== 'DIV') continue;
            if (child.classList.contains('range-block') || child.classList.contains('inline-drawer')) continue;
            hosts.push(child);
            break;
        }
    }
    return hosts;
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

    // Resolve every native node while it is still attached to the document (moved blocks
    // live in a detached layout until it is prepended to the scroll container).
    const existingHosts = findExistingHosts(panel);
    /** @type {HTMLElement[]} */
    const providers = [];
    for (const id of WRAPPED_PROVIDERS) {
        const provider = document.getElementById(id);
        if (provider instanceof HTMLElement && source.contains(provider)) providers.push(provider);
    }
    const outputBlock = document.getElementById('common-gen-settings-block');

    /** @type {Array<{ node: HTMLElement, parent: Node, next: Node | null }>} */
    const relocated = [];
    /** @type {Set<Element>} */
    const classedNodes = new Set();

    /** @param {Element} element @param {string} className */
    function markClass(element, className) {
        if (!element.classList.contains(className)) {
            element.classList.add(className);
            classedNodes.add(element);
        }
    }

    const layout = createElement('div', 'ttui-ai-layout');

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

    /** @type {Map<string, HTMLElement>} */
    const tabButtons = new Map();
    /** @type {Map<string, HTMLElement>} */
    const tabPanels = new Map();

    for (const section of SECTIONS) {
        /** @type {HTMLElement[]} */
        const blocks = [];
        for (const id of section.blocks) {
            const block = document.getElementById(id);
            if (block instanceof HTMLElement && block.parentElement === source) {
                blocks.push(block);
            }
        }
        if (blocks.length === 0) continue;

        const tabPanel = createElement('section', 'ttui-ai-tabpanel');
        tabPanel.id = `ttui-ai-panel-${section.id}`;
        tabPanel.dataset.ttuiTab = section.id;
        tabPanel.setAttribute('role', 'tabpanel');
        tabPanel.setAttribute('aria-labelledby', `ttui-ai-tab-${section.id}`);
        tabPanel.tabIndex = 0;

        for (const block of blocks) {
            const parent = block.parentNode;
            if (!parent) continue;
            relocated.push({ node: block, parent, next: block.nextSibling });
            tabPanel.append(block);
        }
        layout.append(tabPanel);
        tabPanels.set(section.id, tabPanel);

        const button = createElement('button', 'ttui-ai-tab');
        button.type = 'button';
        button.id = `ttui-ai-tab-${section.id}`;
        button.dataset.ttuiTab = section.id;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', tabPanel.id);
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

    if (tabButtons.size === 0) {
        return () => {};
    }

    // Existing untoggled containers become grids in place (class only, no wrapper).
    for (const host of existingHosts) markClass(host, 'ttui-ai-grid');

    // Provider containers keep their inline display toggles; wrap their children inside.
    /** @type {Array<{ wrapper: HTMLElement, records: Array<{ node: Node, parent: Node, next: Node | null }> }>} */
    const wraps = [];
    for (const provider of providers) {
        if (provider.childNodes.length === 0) continue;
        const nodes = Array.from(provider.childNodes);
        /** @type {Array<{ node: Node, parent: Node, next: Node | null }>} */
        const records = nodes.map(node => ({ node, parent: provider, next: node.nextSibling }));
        const wrapper = createElement('div', 'ttui-ai-grid');
        for (const node of nodes) wrapper.append(node);
        provider.append(wrapper);
        wraps.push({ wrapper, records });
    }

    // Classify direct children of each grid host as full-width or compact tile.
    const gridHosts = [...existingHosts, ...wraps.map(entry => entry.wrapper)];
    for (const host of gridHosts) {
        for (const child of Array.from(host.children)) {
            if (child.tagName === 'HR') {
                markClass(child, 'ttui-ai-rule');
                continue;
            }
            if (isWideChild(child)) {
                markClass(child, 'ttui-ai-wide');
            } else {
                markClass(child, 'ttui-ai-tile');
                // Slider tiles with only label/slider/value children get the label-over-value
                // grid layout (other tiles keep their upstream flex arrangement).
                if (child.classList.contains('flex-container')
                    && child.querySelector(':scope > .neo-range-slider')
                    && Array.from(child.children).every(grandchild =>
                        grandchild.matches('small, input.neo-range-slider, input.neo-range-input, div.wide100p'))) {
                    markClass(child, 'ttui-ai-slider-tile');
                }
            }
        }
    }

    const outputButton = tabButtons.get('output') ?? null;
    const fallbackTab = tabButtons.has(FALLBACK_TAB) ? FALLBACK_TAB : /** @type {string} */ (tabButtons.keys().next().value);
    const initialTab = tabButtons.has(DEFAULT_TAB) ? DEFAULT_TAB : fallbackTab;

    let activeTab = initialTab;
    let outputHidden = false;

    function paintTabs() {
        for (const [id, tabPanel] of tabPanels) {
            const isActive = id === activeTab;
            tabPanel.hidden = !isActive;
            tabPanel.classList.toggle('ttui-is-active', isActive);
        }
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

    paintTabs();
    syncOutputAvailability();

    /** @type {MutationObserver | null} */
    let outputObserver = null;
    if (typeof MutationObserver === 'function' && outputBlock instanceof HTMLElement) {
        outputObserver = new MutationObserver(() => {
            syncOutputAvailability();
        });
        outputObserver.observe(outputBlock, { attributes: true, attributeFilter: ['style', 'hidden'] });
    }

    scroll.prepend(layout);

    let restored = false;
    return () => {
        if (restored) return;
        restored = true;
        outputObserver?.disconnect();
        outputObserver = null;

        for (let index = wraps.length - 1; index >= 0; index -= 1) {
            const { wrapper, records } = wraps[index];
            for (let recordIndex = records.length - 1; recordIndex >= 0; recordIndex -= 1) {
                const entry = records[recordIndex];
                if (entry.next && entry.next.parentNode === entry.parent) {
                    entry.parent.insertBefore(entry.node, entry.next);
                } else {
                    entry.parent.appendChild(entry.node);
                }
            }
            wrapper.remove();
        }

        for (const element of classedNodes) {
            for (const className of MARKER_CLASSES) element.classList.remove(className);
        }
        classedNodes.clear();

        for (let index = relocated.length - 1; index >= 0; index -= 1) {
            const entry = relocated[index];
            if (entry.next && entry.next.parentNode === entry.parent) {
                entry.parent.insertBefore(entry.node, entry.next);
            } else {
                entry.parent.appendChild(entry.node);
            }
        }
        layout.remove();
    };
}
