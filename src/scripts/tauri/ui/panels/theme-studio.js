// @ts-check

/**
 * Theme Studio: bridge takeover of the User Settings appearance column (#UI-Theme-Block).
 *
 * New markup and layout live in our own nodes. Every control writes through to the hidden
 * native control and mirrors its state back, so upstream handlers remain the single owner
 * of behaviour, persistence and extension-visible DOM. Removing the root and the
 * `ttui-bridge-source-hidden` class restores the original column untouched.
 */

const SOURCE_COLUMN_ID = 'UI-Theme-Block';
const PANEL_ID = 'user-settings-block';
const ROOT_ID = 'ttui-theme-studio';
const HIDDEN_SOURCE_CLASS = 'ttui-bridge-source-hidden';

const PRESET_ACTION_IDS = [
    'ui_preset_import_button',
    'ui_preset_export_button',
    'ui-preset-delete-button',
    'ui-preset-update-button',
    'ui-preset-save-button',
];
const THEME_BIND_IDS = ['theme_bind_character', 'theme_bind_chat'];
const OBSERVED_ATTRIBUTES = ['color', 'disabled', 'aria-pressed', 'aria-disabled', 'class'];

/** @param {string} tag @param {string} [className] @param {string} [text] */
function create(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

/** @param {Element | null | undefined} node */
function normalizedText(node) {
    return String(node?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Reduces hex, rgb() and rgba() colour strings to the #rrggbb value a native colour input accepts.
 * @param {string} value
 */
export function toHex6(value) {
    const input = String(value ?? '').trim().toLowerCase();
    const short = /^#([0-9a-f]{3})$/.exec(input);
    if (short) return `#${[...short[1]].map(channel => channel + channel).join('')}`;
    const hex = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(input);
    if (hex) return `#${hex[1]}`;
    const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(input);
    if (!rgb) return '';
    return `#${rgb.slice(1, 4).map(channel => {
        const byte = Math.max(0, Math.min(255, Math.round(Number(channel))));
        return byte.toString(16).padStart(2, '0');
    }).join('')}`;
}

/**
 * @typedef {{ sync: () => void }} StudioControl
 */

export function installThemeStudio() {
    const column = document.getElementById(SOURCE_COLUMN_ID);
    const container = document.getElementById('user-settings-block-content');
    if (!(column instanceof HTMLElement) || !(container instanceof HTMLElement)) return () => {};

    const root = create('div', 'ttui-theme-studio');
    root.id = ROOT_ID;
    root.dataset.ttuiBridge = 'theme-studio';

    /** @type {StudioControl[]} */
    const controls = [];
    let disposed = false;
    let scheduled = 0;

    // ----- shared controls -----------------------------------------------------------------

    /** @param {string} section @param {string} title */
    function createCard(section, title) {
        const card = create('section', 'ttui-studio-card');
        card.dataset.ttuiStudioSection = section;
        card.append(create('h4', 'ttui-studio-card-title', title));
        root.append(card);
        return card;
    }

    /**
     * @param {HTMLSelectElement} source
     * @param {string} [fallbackLabel]
     */
    function selectControl(source, fallbackLabel = '') {
        const row = create('div', 'ttui-studio-row ttui-studio-item');
        const label = create('span', 'ttui-studio-label');
        const holder = create('div', 'ttui-studio-control');
        row.append(label, holder);

        const labelSource = source.parentElement?.querySelector(':scope > span') ?? null;
        const getLabel = () => normalizedText(labelSource) || fallbackLabel || source.id;
        const getOptions = () => Array.from(source.options).map(option => ({
            value: option.value,
            text: normalizedText(option) || option.value,
        }));

        /** @type {HTMLButtonElement[]} */
        let buttons = [];
        /** @type {HTMLSelectElement | null} */
        let select = null;
        let segmented = false;
        let optionSignature = '';

        function apply(value) {
            if (source.value === value) return;
            source.value = value;
            source.dispatchEvent(new Event('input', { bubbles: true }));
            source.dispatchEvent(new Event('change', { bubbles: true }));
            syncSelf();
            scheduleSync();
        }

        function rebuild() {
            const options = getOptions();
            const signature = JSON.stringify(options);
            if (signature === optionSignature) return;
            optionSignature = signature;
            segmented = options.length <= 5;
            holder.replaceChildren();
            buttons = [];
            select = null;
            if (segmented) {
                const group = create('div', 'ttui-seg');
                group.setAttribute('role', 'radiogroup');
                group.setAttribute('aria-label', getLabel());
                for (const option of options) {
                    const button = /** @type {HTMLButtonElement} */ (create('button', 'ttui-seg-btn', option.text));
                    button.type = 'button';
                    button.setAttribute('role', 'radio');
                    button.dataset.value = option.value;
                    button.addEventListener('click', () => apply(option.value));
                    group.append(button);
                    buttons.push(button);
                }
                holder.append(group);
            } else {
                select = /** @type {HTMLSelectElement} */ (create('select', 'ttui-studio-select'));
                select.setAttribute('aria-label', getLabel());
                for (const option of options) {
                    const node = create('option', '', option.text);
                    node.setAttribute('value', option.value);
                    select.append(node);
                }
                select.addEventListener('change', () => {
                    if (select) apply(select.value);
                });
                holder.append(select);
            }
        }

        function syncSelf() {
            const text = getLabel();
            label.textContent = text;
            const options = getOptions();
            if (segmented) {
                for (const button of buttons) {
                    const active = button.dataset.value === source.value;
                    button.setAttribute('aria-checked', String(active));
                    button.classList.toggle('is-active', active);
                    button.disabled = source.disabled;
                }
            } else if (select) {
                if (select.value !== source.value) select.value = source.value;
                select.disabled = source.disabled;
            }
            row.dataset.ttuiFilterText = `${text} ${options.map(option => option.text).join(' ')}`.toLowerCase();
        }

        function sync() {
            rebuild();
            syncSelf();
        }

        controls.push({ sync });
        return { row, sync };
    }

    /**
     * @param {HTMLInputElement} source
     */
    function switchControl(source) {
        const nativeLabel = source.closest('label');
        const labelSource = nativeLabel?.querySelector('small') ?? nativeLabel;
        const tooltip = nativeLabel?.getAttribute('title') ?? '';

        const row = create('div', 'ttui-studio-item ttui-switch-row');
        const button = /** @type {HTMLButtonElement} */ (create('button', 'ttui-switch'));
        button.type = 'button';
        button.setAttribute('role', 'switch');
        const track = create('span', 'ttui-switch-track');
        track.append(create('span', 'ttui-switch-thumb'));
        const text = create('span', 'ttui-switch-text');
        button.append(track, text);
        if (tooltip) button.title = tooltip;
        row.append(button);

        button.addEventListener('click', () => {
            source.checked = !source.checked;
            source.dispatchEvent(new Event('input', { bubbles: true }));
            source.dispatchEvent(new Event('change', { bubbles: true }));
            syncSelf();
            scheduleSync();
        });

        function syncSelf() {
            const labelText = normalizedText(labelSource) || source.id;
            if (text.textContent !== labelText) text.textContent = labelText;
            button.setAttribute('aria-checked', String(source.checked));
            button.disabled = source.disabled;
            row.dataset.ttuiFilterText = `${labelText} ${tooltip}`.toLowerCase();
        }

        function sync() {
            syncSelf();
        }

        controls.push({ sync });
        return { row, sync };
    }

    /**
     * @param {HTMLInputElement} source
     */
    function rangeControl(source) {
        const box = source.parentElement;
        const labelSource = box?.querySelector('small span span') ?? null;
        const tooltip = box?.querySelector('small [title]')?.getAttribute('title') ?? '';

        const row = create('div', 'ttui-studio-range ttui-studio-item');
        const head = create('div', 'ttui-studio-range-head');
        const label = create('span', 'ttui-studio-label');
        const number = /** @type {HTMLInputElement} */ (create('input', 'ttui-studio-number'));
        number.type = 'number';
        number.inputMode = 'decimal';
        const slider = /** @type {HTMLInputElement} */ (create('input', 'ttui-studio-slider'));
        slider.type = 'range';
        head.append(label, number);
        row.append(head, slider);
        if (tooltip) row.title = tooltip;

        function writeThrough(value) {
            source.value = value;
            source.dispatchEvent(new Event('input', { bubbles: true }));
            syncSelf();
            scheduleSync();
        }

        /** Commits the numeric draft on change/Enter; live commits would clamp half-typed values. */
        function commitNumber() {
            if (number.value === '' || !Number.isFinite(number.valueAsNumber)) {
                syncSelf();
                return;
            }
            writeThrough(number.value);
        }

        slider.addEventListener('input', () => writeThrough(slider.value));
        number.addEventListener('change', commitNumber);
        number.addEventListener('keydown', event => {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            commitNumber();
        });

        function syncSelf() {
            const text = normalizedText(labelSource) || source.id;
            if (label.textContent !== text) label.textContent = text;
            for (const input of [slider, number]) {
                input.min = source.min;
                input.max = source.max;
                input.step = source.step;
                input.disabled = source.disabled;
            }
            if (slider.value !== source.value) slider.value = source.value;
            if (Number(number.value) !== Number(source.value)) number.value = source.value;
            row.dataset.ttuiFilterText = `${text} ${tooltip}`.toLowerCase();
        }

        function sync() {
            syncSelf();
        }

        controls.push({ sync });
        return { row, sync };
    }

    /**
     * @param {Element} source
     */
    function colorControl(source) {
        const labelSource = source.nextElementSibling;
        const row = /** @type {HTMLLabelElement} */ (create('label', 'ttui-studio-swatch ttui-studio-item'));
        const input = /** @type {HTMLInputElement} */ (create('input', 'ttui-studio-color'));
        input.type = 'color';
        const text = create('span', 'ttui-studio-swatch-label');
        row.append(input, text);

        function writeThrough() {
            source.setAttribute('color', input.value);
            scheduleSync();
        }
        input.addEventListener('input', writeThrough);
        input.addEventListener('change', writeThrough);

        function syncSelf() {
            const labelText = normalizedText(labelSource) || source.id;
            text.textContent = labelText;
            const hex = toHex6(source.getAttribute('color') ?? '');
            if (hex && input.value !== hex) input.value = hex;
            row.dataset.ttuiFilterText = labelText.toLowerCase();
        }

        function sync() {
            syncSelf();
        }

        controls.push({ sync });
        return { row, sync };
    }

    /**
     * @param {Element} source
     * @param {'icon' | 'pill'} variant
     */
    function buttonControl(source, variant) {
        const button = /** @type {HTMLButtonElement} */ (
            create('button', variant === 'icon' ? 'ttui-studio-icon-btn' : 'ttui-studio-pill')
        );
        button.type = 'button';
        const title = source.getAttribute('title') ?? '';
        const text = variant === 'pill' ? create('span', 'ttui-studio-pill-text') : null;
        if (variant === 'icon') {
            const icon = source.querySelector('i');
            button.append(create('i', icon?.className || 'fa-solid fa-circle'));
            if (title) {
                button.title = title;
                button.setAttribute('aria-label', title);
            }
        } else if (text) {
            button.append(text);
            if (title) button.title = title;
        }

        button.addEventListener('click', () => {
            if (source instanceof HTMLElement) source.click();
            scheduleSync();
        });

        function syncSelf() {
            if (text) {
                const labelText = normalizedText(source.querySelector('span')) || title;
                if (text.textContent !== labelText) text.textContent = labelText;
            }
            const disabled = source.matches('[disabled]') || source.getAttribute('aria-disabled') === 'true';
            button.disabled = disabled;
            if (variant === 'pill') {
                const pressed = source.getAttribute('aria-pressed') === 'true';
                button.setAttribute('aria-pressed', String(pressed));
                button.classList.toggle('is-active', pressed);
            }
        }

        function sync() {
            syncSelf();
        }

        controls.push({ sync });
        return { button, sync };
    }

    // ----- sections ------------------------------------------------------------------------

    const themeCard = createCard('theme', 'UI Theme');
    const themeSelect = document.getElementById('themes');
    if (themeSelect instanceof HTMLSelectElement) {
        const { row } = selectControl(themeSelect, 'Theme');
        row.classList.add('ttui-studio-row-stack');
        themeCard.append(row);
    }

    const themeTools = create('div', 'ttui-studio-theme-tools');
    for (const id of PRESET_ACTION_IDS) {
        const source = document.getElementById(id);
        if (!source) continue;
        themeTools.append(buttonControl(source, 'icon').button);
    }
    if (themeTools.childElementCount > 0) themeCard.append(themeTools);

    const bindRow = create('div', 'ttui-studio-bind');
    const bindPills = [];
    for (const id of THEME_BIND_IDS) {
        const source = document.getElementById(id);
        if (!source) continue;
        const { button } = buttonControl(source, 'pill');
        bindRow.append(button);
        bindPills.push(button);
    }
    if (bindPills.length > 0) {
        const bindLabel = create('span', 'ttui-studio-bind-label', 'Bind to');
        bindRow.prepend(bindLabel);
        themeCard.append(bindRow);
    }

    const displayHost = document.getElementById('AvatarAndChatDisplay')
        ?? column.querySelector('[name="AvatarAndChatDisplay"]');
    if (displayHost) {
        const displayCard = createCard('display', 'Display');
        for (const select of displayHost.querySelectorAll('select')) {
            if (select instanceof HTMLSelectElement) displayCard.append(selectControl(select).row);
        }
    }

    const colorHost = column.querySelector('[name="themeElements"]');
    if (colorHost) {
        const colorsCard = createCard('colors', 'Theme Colors');
        const grid = create('div', 'ttui-studio-colors');
        for (const picker of colorHost.querySelectorAll('toolcool-color-picker')) {
            grid.append(colorControl(picker).row);
        }
        colorsCard.append(grid);
    }

    const rangeHost = column.querySelector('[name="FontBlurChatWidthBlock"]');
    if (rangeHost) {
        const rangeCard = createCard('layout', 'Chat Layout');
        for (const input of rangeHost.querySelectorAll('input[type="range"]')) {
            if (input instanceof HTMLInputElement) rangeCard.append(rangeControl(input).row);
        }
    }

    const toggleHost = column.querySelector('[name="themeToggles"]');
    if (toggleHost) {
        const toggleCard = createCard('interface', 'Interface');
        const grid = create('div', 'ttui-studio-toggles');
        for (const input of toggleHost.querySelectorAll('input[type="checkbox"]')) {
            if (input instanceof HTMLInputElement) grid.append(switchControl(input).row);
        }
        toggleCard.append(grid);
    }

    // ----- wiring --------------------------------------------------------------------------

    container.prepend(root);
    column.classList.add(HIDDEN_SOURCE_CLASS);

    function syncAll() {
        if (disposed) return;
        for (const control of controls) control.sync();
    }

    function scheduleSync() {
        if (disposed || scheduled) return;
        scheduled = window.setTimeout(() => {
            scheduled = 0;
            syncAll();
        }, 0);
    }

    /** @param {string} rawQuery */
    function filterRows(rawQuery) {
        const query = String(rawQuery ?? '').trim().toLowerCase();
        for (const item of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.ttui-studio-item'))) {
            const text = item.getAttribute('data-ttui-filter-text') ?? '';
            item.hidden = Boolean(query) && !text.includes(query);
        }
        for (const card of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.ttui-studio-card'))) {
            const items = Array.from(card.querySelectorAll('.ttui-studio-item'));
            if (items.length === 0) continue;
            card.hidden = items.every(item => /** @type {HTMLElement} */ (item).hidden);
        }
    }

    const observer = new MutationObserver(() => scheduleSync());
    observer.observe(column, {
        attributes: true,
        attributeFilter: OBSERVED_ATTRIBUTES,
        childList: true,
        subtree: true,
    });

    const panel = document.getElementById(PANEL_ID);
    const panelObserver = panel
        ? new MutationObserver(() => {
            if (panel.classList.contains('openDrawer')) scheduleSync();
        })
        : null;
    panelObserver?.observe(/** @type {HTMLElement} */ (panel), { attributes: true, attributeFilter: ['class'] });

    const onNativeEvent = () => scheduleSync();
    column.addEventListener('input', onNativeEvent, true);
    column.addEventListener('change', onNativeEvent, true);

    const search = document.getElementById('settingsSearch');
    const onSearch = () => filterRows(
        search instanceof HTMLInputElement || search instanceof HTMLTextAreaElement ? search.value : '',
    );
    search?.addEventListener('input', onSearch);
    search?.addEventListener('change', onSearch);

    syncAll();

    return function destroyThemeStudio() {
        if (disposed) return;
        disposed = true;
        if (scheduled) window.clearTimeout(scheduled);
        observer.disconnect();
        panelObserver?.disconnect();
        column.removeEventListener('input', onNativeEvent, true);
        column.removeEventListener('change', onNativeEvent, true);
        search?.removeEventListener('input', onSearch);
        search?.removeEventListener('change', onSearch);
        root.remove();
        column.classList.remove(HIDDEN_SOURCE_CLASS);
    };
}
