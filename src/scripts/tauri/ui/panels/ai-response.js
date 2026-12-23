// @ts-check

/**
 * Structural rearrangement of the upstream AI Response panel.
 *
 * Native block elements are moved (never cloned or recreated) into new section cards inside the
 * same .scrollableInner, so every id, class, event listener, inline style and .drawer-content
 * ancestor is preserved. Original parents and sibling positions are recorded and restored when
 * the UI layer is disabled. Extension-injected nodes are never targeted.
 */
const SECTIONS = [
    { id: 'presets', label: 'Presets', icon: 'fa-solid fa-bookmark', blocks: ['respective-presets-block'] },
    { id: 'generation', label: 'Generation', icon: 'fa-solid fa-wand-magic-sparkles', blocks: ['common-gen-settings-block'] },
    { id: 'sampling', label: 'Sampling', icon: 'fa-solid fa-gauge-high', blocks: ['respective-ranges-and-temps', 'advanced-ai-config-block'] },
];

/**
 * @param {string} tag
 * @param {string} className
 * @param {string} [text]
 */
function createElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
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

    /** @type {Array<{ node: HTMLElement, parent: Node, next: Node | null }>} */
    const relocated = [];
    const layout = createElement('div', 'ttui-ai-layout');
    const jump = createElement('nav', 'ttui-ai-jump');
    jump.setAttribute('aria-label', 'AI Response sections');
    /** @type {HTMLElement[]} */
    const cards = [];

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

        const card = createElement('section', 'ttui-panel-card');
        card.id = `ttui-ai-${section.id}`;
        card.dataset.ttuiSection = section.id;

        const head = createElement('header', 'ttui-panel-card-head');
        const icon = document.createElement('i');
        icon.className = section.icon;
        icon.setAttribute('aria-hidden', 'true');
        head.append(icon, createElement('span', '', section.label));

        const body = createElement('div', 'ttui-panel-card-body');
        for (const block of blocks) {
            relocated.push({ node: block, parent: block.parentNode, next: block.nextSibling });
            body.append(block);
        }

        card.append(head, body);
        layout.append(card);
        cards.push(card);

        const jumpItem = createElement('button', 'ttui-ai-jump-item', section.label);
        jumpItem.type = 'button';
        jumpItem.title = `Jump to ${section.label}`;
        jumpItem.addEventListener('click', () => {
            card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        jump.append(jumpItem);
    }

    if (cards.length === 0) return () => {};

    scroll.prepend(layout);
    if (jump.childElementCount > 1) scroll.prepend(jump);

    let restored = false;
    return () => {
        if (restored) return;
        restored = true;
        for (let index = relocated.length - 1; index >= 0; index -= 1) {
            const entry = relocated[index];
            if (entry.next && entry.next.parentNode === entry.parent) {
                entry.parent.insertBefore(entry.node, entry.next);
            } else {
                entry.parent.append(entry.node);
            }
        }
        layout.remove();
        jump.remove();
    };
}
