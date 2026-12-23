// @ts-check

/**
 * @typedef {object} PaletteAction
 * @property {string} id
 * @property {string} label
 * @property {string} icon
 * @property {string} [hint]
 * @property {string} [keywords]
 * @property {() => void} run
 */

/**
 * @param {{ getActions: () => PaletteAction[] }} options
 */
export function createCommandPalette({ getActions }) {
    const root = document.createElement('div');
    root.id = 'ttui-palette';
    root.className = 'ttui-palette';
    root.hidden = true;

    const backdrop = document.createElement('div');
    backdrop.className = 'ttui-palette-backdrop';
    backdrop.addEventListener('click', () => close());

    const panel = document.createElement('div');
    panel.className = 'ttui-palette-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Command palette');

    const search = document.createElement('div');
    search.className = 'ttui-palette-search';
    const searchIcon = document.createElement('i');
    searchIcon.className = 'fa-solid fa-magnifying-glass';
    searchIcon.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.id = 'ttui-palette-input';
    input.type = 'text';
    input.placeholder = 'Search commands…';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'ttui-palette-list');
    input.setAttribute('aria-autocomplete', 'list');
    const escHint = document.createElement('kbd');
    escHint.textContent = 'Esc';
    search.append(searchIcon, input, escHint);

    const list = document.createElement('ul');
    list.id = 'ttui-palette-list';
    list.className = 'ttui-palette-list';
    list.setAttribute('role', 'listbox');

    const empty = document.createElement('div');
    empty.className = 'ttui-palette-empty';
    empty.textContent = 'No matching commands';
    empty.hidden = true;

    panel.append(search, list, empty);
    root.append(backdrop, panel);

    /** @type {PaletteAction[]} */
    let currentMatches = [];
    let activeIndex = 0;
    let previousFocus = null;

    function isOpen() {
        return !root.hidden;
    }

    function setActive(index) {
        if (currentMatches.length === 0) {
            activeIndex = 0;
            input.removeAttribute('aria-activedescendant');
            return;
        }
        activeIndex = (index + currentMatches.length) % currentMatches.length;
        const items = list.querySelectorAll('[data-ttui-palette-index]');
        items.forEach((item, itemIndex) => {
            const active = itemIndex === activeIndex;
            item.classList.toggle('is-active', active);
            item.setAttribute('aria-selected', String(active));
            if (active) {
                input.setAttribute('aria-activedescendant', item.id);
                item.scrollIntoView({ block: 'nearest' });
            }
        });
    }

    function render() {
        const query = input.value.trim().toLowerCase();
        const tokens = query ? query.split(/\s+/u) : [];
        const actions = getActions();
        currentMatches = actions.filter(action => {
            if (tokens.length === 0) return true;
            const haystack = `${action.label} ${action.hint ?? ''} ${action.keywords ?? ''}`.toLowerCase();
            return tokens.every(token => haystack.includes(token));
        });

        const fragment = document.createDocumentFragment();
        currentMatches.forEach((action, index) => {
            const item = document.createElement('li');
            item.setAttribute('role', 'presentation');
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ttui-palette-item';
            button.id = `ttui-palette-item-${index}`;
            button.dataset.ttuiPaletteIndex = String(index);
            button.setAttribute('role', 'option');
            button.setAttribute('aria-selected', 'false');

            const iconWrap = document.createElement('span');
            iconWrap.className = 'ttui-palette-item-icon';
            const icon = document.createElement('i');
            icon.className = action.icon;
            icon.setAttribute('aria-hidden', 'true');
            iconWrap.append(icon);

            const label = document.createElement('span');
            label.className = 'ttui-palette-item-label';
            label.textContent = action.label;

            button.append(iconWrap, label);
            if (action.hint) {
                const hint = document.createElement('span');
                hint.className = 'ttui-palette-item-hint';
                hint.textContent = action.hint;
                button.append(hint);
            }

            item.append(button);
            fragment.append(item);
        });

        list.replaceChildren(fragment);
        empty.hidden = currentMatches.length > 0;
        input.setAttribute('aria-expanded', String(currentMatches.length > 0));
        setActive(0);
    }

    function runAt(index) {
        const action = currentMatches[index];
        if (!action) return;
        close();
        action.run();
    }

    input.addEventListener('input', render);
    input.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActive(activeIndex + 1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(activeIndex - 1);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            runAt(activeIndex);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            close();
        } else if (event.key === 'Tab') {
            event.preventDefault();
        }
    });

    list.addEventListener('click', event => {
        const target = event.target instanceof Element
            ? event.target.closest('[data-ttui-palette-index]')
            : null;
        if (!(target instanceof HTMLElement)) return;
        const index = Number.parseInt(target.dataset.ttuiPaletteIndex ?? '', 10);
        if (Number.isFinite(index)) runAt(index);
    });

    function open() {
        if (isOpen()) return;
        previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        root.hidden = false;
        input.value = '';
        render();
        input.focus();
    }

    function close() {
        if (!isOpen()) return;
        root.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        if (previousFocus?.isConnected) {
            previousFocus.focus({ preventScroll: true });
        }
        previousFocus = null;
    }

    function destroy() {
        close();
        root.remove();
    }

    document.body.append(root);

    return { open, close, isOpen, refresh: render, destroy };
}
