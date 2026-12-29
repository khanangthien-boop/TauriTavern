// @ts-check

import {
    isTopLevelDrawerOpen,
    setTopLevelDrawerOpen,
    subscribeDrawerState,
} from '../../drawers.js';

/**
 * Sidebar entries. Each panel-backed entry addresses the existing upstream drawer content id;
 * the shell never moves or replaces those nodes, it only clicks their original toggles.
 */
export const NAV_ITEMS = [
    { id: 'chat', label: 'Chat', icon: 'fa-solid fa-comments', group: 'Workspace', panelId: null },
    { id: 'characters', label: 'Characters', icon: 'fa-solid fa-users', group: 'Workspace', panelId: 'right-nav-panel' },
    { id: 'lorebooks', label: 'Lorebooks', icon: 'fa-solid fa-book-open', group: 'Workspace', panelId: 'WorldInfo' },
    { id: 'personas', label: 'Personas', icon: 'fa-solid fa-id-badge', group: 'Workspace', panelId: 'PersonaManagement' },
    { id: 'backgrounds', label: 'Backgrounds', icon: 'fa-solid fa-image', group: 'Configure', panelId: 'Backgrounds' },
    { id: 'extensions', label: 'Extensions', icon: 'fa-solid fa-puzzle-piece', group: 'Configure', panelId: 'rm_extensions_block' },
    { id: 'api', label: 'API Connections', icon: 'fa-solid fa-plug', group: 'Configure', panelId: 'rm_api_block' },
    { id: 'ai-config', label: 'AI Response', icon: 'fa-solid fa-sliders', group: 'Configure', panelId: 'left-nav-panel' },
    { id: 'formatting', label: 'Formatting', icon: 'fa-solid fa-font', group: 'Configure', panelId: 'AdvancedFormatting' },
    { id: 'user-settings', label: 'User Settings', icon: 'fa-solid fa-user-gear', group: 'Configure', panelId: 'user-settings-block' },
];

export const NAV_ITEM_BY_ID = new Map(NAV_ITEMS.map(item => [item.id, item]));

/** @param {string} id */
export function getNavItem(id) {
    return NAV_ITEM_BY_ID.get(id) ?? null;
}

/** @param {string} panelId */
export function getPanel(panelId) {
    return document.getElementById(panelId);
}

/**
 * @param {HTMLElement} panel
 * @returns {HTMLElement | null}
 */
export function getPanelToggle(panel) {
    const drawer = panel.closest('.drawer');
    const toggle = drawer?.querySelector(':scope > .drawer-toggle');
    return toggle instanceof HTMLElement ? toggle : null;
}

/**
 * Opens or closes a sidebar panel through its original toggle so upstream click handlers
 * (drawer exclusivity, right-nav refresh, pinned drawers) keep running.
 * @param {string} panelId
 * @returns {boolean}
 */
export function activatePanel(panelId) {
    const panel = getPanel(panelId);
    if (!(panel instanceof HTMLElement)) return false;

    const toggle = getPanelToggle(panel);
    if (toggle) {
        toggle.click();
        return true;
    }

    const open = !isTopLevelDrawerOpen(panel);
    if (open) {
        for (const openPanel of getOpenPanels()) {
            if (openPanel !== panel && !openPanel.classList.contains('pinnedOpen')) {
                setTopLevelDrawerOpen(openPanel, false);
            }
        }
    }
    setTopLevelDrawerOpen(panel, open);
    return true;
}

/** @returns {HTMLElement[]} */
function getOpenPanels() {
    return Array.from(document.querySelectorAll('.drawer-content.openDrawer'))
        .filter(panel => panel instanceof HTMLElement);
}

/** Closes every open top-level drawer through the same upstream toggles. */
export function closeAllPanels() {
    for (const panel of getOpenPanels()) {
        const toggle = getPanelToggle(panel);
        if (toggle) toggle.click();
        else setTopLevelDrawerOpen(panel, false);
    }
}

/** Last panel opened from the sidebar; pinned drawers can stay open beside a newer panel. */
let lastOpenedNavId = '';

/** @returns {string} */
export function getActiveNavId() {
    if (lastOpenedNavId) {
        const item = NAV_ITEM_BY_ID.get(lastOpenedNavId);
        const panel = item?.panelId ? getPanel(item.panelId) : null;
        if (item?.panelId && panel instanceof HTMLElement && isTopLevelDrawerOpen(panel)) {
            return item.id;
        }
        lastOpenedNavId = '';
    }
    for (const item of NAV_ITEMS) {
        if (!item.panelId) continue;
        const panel = getPanel(item.panelId);
        if (panel instanceof HTMLElement && isTopLevelDrawerOpen(panel)) {
            return item.id;
        }
    }
    return 'chat';
}

/**
 * @param {(activeId: string) => void} listener
 * @returns {() => void}
 */
export function subscribeActiveNav(listener) {
    /** @type {Array<() => void>} */
    const unsubscribers = [];
    for (const item of NAV_ITEMS) {
        if (!item.panelId) continue;
        const panel = getPanel(item.panelId);
        if (!(panel instanceof HTMLElement)) continue;
        unsubscribers.push(subscribeDrawerState(panel, () => {
            if (isTopLevelDrawerOpen(panel)) lastOpenedNavId = item.id;
            else if (lastOpenedNavId === item.id) lastOpenedNavId = '';
            listener(getActiveNavId());
        }));
    }
    listener(getActiveNavId());
    return () => {
        lastOpenedNavId = '';
        for (const unsubscribe of unsubscribers) unsubscribe();
    };
}

/**
 * Clicks an existing upstream or TauriTavern control by id. Returns false when it is absent,
 * so callers can surface a clear failure instead of silently doing nothing.
 * @param {string} id
 * @returns {boolean}
 */
export function clickElementById(id) {
    const element = document.getElementById(id);
    if (!(element instanceof HTMLElement)) return false;
    element.click();
    return true;
}
