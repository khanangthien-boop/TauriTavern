// @ts-check

// Keep the early restoration script in index.html in sync with these names.
const STORAGE_KEY = 'tauritavern:ui_layer';
const ENABLED_CLASS = 'tt-ui';
const READY_CLASS = 'tt-ui-ready';

/**
 * Resolves the UI layer state for this page load. The `ttui` query parameter is a non-persistent
 * override for development and troubleshooting; otherwise the stored preference wins and the
 * layer defaults to enabled.
 * @returns {boolean}
 */
export function readInitialUiLayerEnabled() {
    const override = new URLSearchParams(window.location.search).get('ttui');
    if (override === '0') return false;
    if (override === '1') return true;

    try {
        return window.localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
        return true;
    }
}

/** @param {boolean} enabled */
export function applyUiLayerClass(enabled) {
    document.documentElement.classList.toggle(ENABLED_CLASS, enabled);
    if (!enabled) {
        document.documentElement.classList.remove(READY_CLASS, 'tt-ui-sidebar-open');
    }
}

/** @param {boolean} enabled */
export function persistUiLayerPreference(enabled) {
    try {
        if (enabled) window.localStorage.removeItem(STORAGE_KEY);
        else window.localStorage.setItem(STORAGE_KEY, 'off');
    } catch (error) {
        console.warn('TauriTavern UI: Could not persist the interface preference:', error);
    }
}

/** @returns {boolean} */
export function isUiLayerApplied() {
    return document.documentElement.classList.contains(ENABLED_CLASS);
}

export function markUiLayerReady() {
    document.documentElement.classList.add(ENABLED_CLASS, READY_CLASS);
}

export function clearUiLayerReady() {
    document.documentElement.classList.remove(READY_CLASS, 'tt-ui-sidebar-open');
}
