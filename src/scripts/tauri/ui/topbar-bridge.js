// @ts-check

const BUILTIN_DRAWER_IDS = new Set([
    'ai-config-button',
    'sys-settings-button',
    'advanced-formatting-button',
    'WI-SP-button',
    'user-settings-button',
    'backgrounds-button',
    'extensions-settings-button',
    'persona-management-button',
    'rightNavHolder',
]);

const FALLBACK_ICON = 'fa-solid fa-puzzle-piece';
const HIDDEN_SOURCE_CLASS = 'ttui-native-hidden';
const MARKER_SELECTOR = '[data-ttui-topbar-action]';
const TOPBAR_ROOT_SELECTOR = '#top-bar, #top-settings-holder';

/** @param {string} value */
function normalizeText(value) {
    return String(value ?? '').replace(/\s+/g, ' ').trim();
}

/** @param {Element} icon */
function readFontAwesomeClasses(icon) {
    return Array.from(icon.classList).filter(name => name.startsWith('fa')).join(' ');
}

/** @param {Element} element */
function findFontAwesomeIcon(element) {
    const ownClasses = readFontAwesomeClasses(element);
    if (ownClasses) return ownClasses;
    const icon = element.querySelector('i[class*="fa-"], [class*="fa-"]');
    if (!(icon instanceof HTMLElement)) return '';
    return readFontAwesomeClasses(icon);
}

/** @param {Element} element */
function readLabel(element) {
    return normalizeText(element.getAttribute('data-ttui-topbar-label'))
        || normalizeText(element.getAttribute('title'))
        || normalizeText(element.getAttribute('aria-label'))
        || normalizeText(element.textContent);
}

/** @param {Element} element */
function describeSource(element, fallbackId) {
    const icon = normalizeText(element.getAttribute('data-ttui-topbar-icon'))
        || findFontAwesomeIcon(element)
        || FALLBACK_ICON;
    // Native drawer toggles often carry the tooltip/title on the nested .drawer-icon, not on the toggle itself.
    const nested = element.querySelector('[data-ttui-topbar-label], [title], [aria-label]');
    const label = readLabel(element)
        || (nested ? readLabel(nested) : '')
        || fallbackId;
    return { label, icon };
}

/** @param {Element} element */
function isDisabledSource(element) {
    if (!(element instanceof HTMLElement)) return true;
    if (element.hidden) return true;
    if (element.getAttribute('aria-disabled') === 'true') return true;
    if (element.matches('button:disabled, input:disabled, select:disabled, textarea:disabled')) return true;
    if (element.getAttribute('data-ttui-topbar-disabled') === 'true') return true;
    return false;
}

/**
 * @typedef {object} TopbarRegistration
 * @property {string} id
 * @property {string} label
 * @property {string} [icon]
 * @property {() => void} [onClick]
 * @property {string} [sourceSelector]
 */

/**
 * @param {TopbarRegistration} definition
 * @returns {{ id: string, label: string, icon: string, onClick?: () => void, sourceSelector?: string }}
 */
export function normalizeTopbarRegistration(definition) {
    if (!definition || typeof definition.id !== 'string' || !definition.id.trim()) {
        throw new TypeError('TauriTavern UI topbar.register requires a non-empty string id');
    }
    if (typeof definition.label !== 'string' || !definition.label.trim()) {
        throw new TypeError('TauriTavern UI topbar.register requires a non-empty string label');
    }
    if (typeof definition.onClick !== 'function' && typeof definition.sourceSelector !== 'string') {
        throw new TypeError('TauriTavern UI topbar.register requires onClick or sourceSelector');
    }
    return {
        id: definition.id.trim(),
        label: definition.label.trim(),
        icon: normalizeText(definition.icon) || FALLBACK_ICON,
        onClick: definition.onClick,
        sourceSelector: definition.sourceSelector,
    };
}

/**
 * Mirrors extension-owned launcher buttons into the shell app bar. The original control stays in
 * the native DOM; clicks on the mirror call `source.click()`, so extension handlers remain the
 * single owner of the action.
 * @param {HTMLElement} container
 */
export function installTopbarBridge(container) {
    /** @type {Map<string, { id: string, label: string, icon: string, onClick?: () => void, sourceSelector?: string, source?: HTMLElement }>} */
    const registrations = new Map();
    /** @type {Map<string, HTMLElement>} */
    const mirroredButtons = new Map();
    /** @type {Set<HTMLElement>} */
    const hiddenSources = new Set();
    let frame = 0;
    let disposed = false;

    function scheduleRefresh() {
        if (disposed || frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            refresh();
        });
    }

    /** @param {HTMLElement} source */
    function hideSource(source) {
        if (hiddenSources.has(source)) return;
        source.classList.add(HIDDEN_SOURCE_CLASS);
        hiddenSources.add(source);
    }

    function restoreHiddenSources(nextSources) {
        for (const source of hiddenSources) {
            if (nextSources.has(source)) continue;
            source.classList.remove(HIDDEN_SOURCE_CLASS);
            hiddenSources.delete(source);
        }
    }

    /**
     * Collects explicit markers, native extension controls and registered API actions.
     * @returns {Array<{ key: string, id: string, label: string, icon: string, source?: HTMLElement, registration?: { id: string, label: string, icon: string, onClick?: () => void, sourceSelector?: string } }>}
     */
    function collectActions() {
        const actions = [];
        const seenSources = new Set();
        const seenIds = new Set();

        for (const registration of registrations.values()) {
            if (registration.sourceSelector) {
                const source = document.querySelector(registration.sourceSelector);
                if (!(source instanceof HTMLElement) || isDisabledSource(source)) continue;
                const visible = source.getClientRects().length > 0;
                if (!visible) continue;
                actions.push({
                    key: `api:${registration.id}`,
                    id: registration.id,
                    label: registration.label,
                    icon: registration.icon || FALLBACK_ICON,
                    source,
                    registration,
                });
                seenSources.add(source);
                seenIds.add(registration.id);
                continue;
            }

            actions.push({
                key: `api:${registration.id}`,
                id: registration.id,
                label: registration.label,
                icon: registration.icon || FALLBACK_ICON,
                registration,
            });
            seenIds.add(registration.id);
        }

        for (const element of document.querySelectorAll(MARKER_SELECTOR)) {
            if (!(element instanceof HTMLElement)) continue;
            if (element.closest('#ttui-appbar, #ttui-sidebar')) continue;
            if (isDisabledSource(element)) continue;
            const id = normalizeText(element.getAttribute('data-ttui-topbar-action'));
            if (!id || seenIds.has(id)) continue;
            const { label, icon } = describeSource(element, id);
            actions.push({ key: `marker:${id}`, id, label, icon, source: element });
            seenSources.add(element);
            seenIds.add(id);
        }

        // Extension-owned drawers added to the native top bar holder. Built-in drawers are the
        // shell's own navigation entries and are never mirrored as extension shortcuts.
        const holder = document.getElementById('top-settings-holder');
        if (holder) {
            for (const child of Array.from(holder.children)) {
                if (!(child instanceof HTMLElement)) continue;
                if (BUILTIN_DRAWER_IDS.has(child.id)) continue;
                const source = child.matches('.drawer')
                    ? child.querySelector(':scope > .drawer-toggle, :scope > .drawer-icon, :scope > button')
                    : child.matches('button, a, [role="button"], .drawer-icon, .menu_button')
                        ? child
                        : child.querySelector(':scope > button, :scope > a, :scope > [role="button"], :scope > .drawer-toggle, :scope > .drawer-icon');
                if (!(source instanceof HTMLElement) || seenSources.has(source)) continue;
                if (source.closest('.drawer-content')) continue;
                if (isDisabledSource(source)) continue;
                const fallbackId = child.id || `extension-${actions.length + 1}`;
                const id = source.id || fallbackId;
                if (seenIds.has(id)) continue;
                const { label, icon } = describeSource(source, id);
                seenSources.add(source);
                actions.push({ key: `native:${id}`, id, label, icon, source });
                seenIds.add(id);
            }
        }

        const topBar = document.getElementById('top-bar');
        if (topBar) {
            for (const source of topBar.querySelectorAll('button, a, [role="button"], .drawer-icon, .menu_button')) {
                if (!(source instanceof HTMLElement) || seenSources.has(source)) continue;
                if (source.closest('.drawer-content, #ttui-appbar')) continue;
                if (isDisabledSource(source)) continue;
                const fallbackId = source.id || `topbar-${actions.length + 1}`;
                const id = source.id || fallbackId;
                if (seenIds.has(id)) continue;
                const { label, icon } = describeSource(source, id);
                seenSources.add(source);
                actions.push({ key: `native:${id}`, id, label, icon, source });
                seenIds.add(id);
            }
        }

        return actions;
    }

    /** @param {ReturnType<typeof collectActions>[number]} action */
    function createMirrorButton(action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ttui-topbar-action';
        button.dataset.ttuiTopbarId = action.id;
        button.title = action.label;
        button.setAttribute('aria-label', action.label);
        const icon = document.createElement('i');
        icon.className = action.icon;
        icon.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.className = 'ttui-sr-only';
        label.textContent = action.label;
        button.append(icon, label);
        button.addEventListener('click', () => {
            const current = resolvedActions.get(action.key);
            if (!current) return;
            if (current.registration) {
                if (current.registration.onClick) {
                    current.registration.onClick();
                    return;
                }
                if (current.registration.sourceSelector) {
                    const source = document.querySelector(current.registration.sourceSelector);
                    if (source instanceof HTMLElement && !isDisabledSource(source)) source.click();
                }
                return;
            }
            if (current.source?.isConnected && !isDisabledSource(current.source)) {
                current.source.click();
            }
        });
        return button;
    }

    /** @type {Map<string, ReturnType<typeof collectActions>[number]>} */
    const resolvedActions = new Map();

    function refresh() {
        if (disposed) return;
        const actions = collectActions();
        resolvedActions.clear();
        for (const action of actions) resolvedActions.set(action.key, action);

        const nextKeys = new Set(actions.map(action => action.key));
        for (const [key, button] of mirroredButtons) {
            if (nextKeys.has(key)) continue;
            button.remove();
            mirroredButtons.delete(key);
        }

        for (const action of actions) {
            let button = mirroredButtons.get(action.key);
            if (!button) {
                button = createMirrorButton(action);
                mirroredButtons.set(action.key, button);
                container.append(button);
            }
            if (button.title !== action.label) {
                button.title = action.label;
                button.setAttribute('aria-label', action.label);
                const label = button.querySelector('.ttui-sr-only');
                if (label) label.textContent = action.label;
            }
            const icon = button.querySelector('i');
            if (icon && icon.className !== action.icon) icon.className = action.icon;
        }

        // Keep DOM order aligned with discovery order so the app bar stays deterministic.
        for (const action of actions) {
            const button = mirroredButtons.get(action.key);
            if (button) container.append(button);
        }

        const autoHidden = new Set();
        for (const action of actions) {
            if (!action.source) continue;
            if (action.key.startsWith('native:')) autoHidden.add(action.source);
        }
        for (const source of autoHidden) hideSource(source);
        restoreHiddenSources(autoHidden);

        const hasActions = actions.length > 0;
        if (container.hidden === hasActions) container.hidden = !hasActions;
    }

    /** @param {MutationRecord} record */
    function isRelevantMutation(record) {
        if (record.type === 'attributes') {
            const target = record.target;
            if (!(target instanceof HTMLElement)) return false;
            if (target.matches(MARKER_SELECTOR)) return true;
            if (target.matches('#top-bar, #top-settings-holder')) return true;
            return target.parentElement?.matches('#top-bar, #top-settings-holder') ?? false;
        }
        if (record.type !== 'childList') return false;
        const target = record.target;
        if (target instanceof HTMLElement && target.closest(TOPBAR_ROOT_SELECTOR)) return true;
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.matches(MARKER_SELECTOR) || node.querySelector(MARKER_SELECTOR)) return true;
            if (node.matches(TOPBAR_ROOT_SELECTOR) || node.querySelector(TOPBAR_ROOT_SELECTOR)) return true;
        }
        return false;
    }

    const observer = new MutationObserver(records => {
        if (records.some(isRelevantMutation)) scheduleRefresh();
    });
    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'hidden',
            'disabled',
            'aria-disabled',
            'data-ttui-topbar-action',
            'data-ttui-topbar-label',
            'data-ttui-topbar-icon',
            'data-ttui-topbar-disabled',
            'title',
            'aria-label',
        ],
    });

    /**
     * Registers a side-effect-free shortcut for extension authors without a native top-bar button.
     * @param {TopbarRegistration} definition
     * @returns {() => void}
     */
    function register(definition) {
        const normalized = normalizeTopbarRegistration(definition);
        registrations.set(normalized.id, normalized);
        refresh();
        return () => {
            if (registrations.get(normalized.id) !== normalized) return;
            registrations.delete(normalized.id);
            refresh();
        };
    }

    function destroy() {
        disposed = true;
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        observer.disconnect();
        for (const source of hiddenSources) source.classList.remove(HIDDEN_SOURCE_CLASS);
        hiddenSources.clear();
        for (const button of mirroredButtons.values()) button.remove();
        mirroredButtons.clear();
        resolvedActions.clear();
        registrations.clear();
        container.hidden = true;
    }

    refresh();

    return { refresh, register, destroy };
}
