// @ts-check

import { NAV_ITEMS, getNavItem } from './navigation.js';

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

/** @param {string} iconClass */
function createIcon(iconClass) {
    const icon = document.createElement('i');
    icon.className = iconClass;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
}

/**
 * @typedef {object} ShellCallbacks
 * @property {(id: string) => void} onNavigate
 * @property {() => void} onOpenPalette
 * @property {() => void} onToggleSidebar
 * @property {() => void} onToggleClassic
 * @property {() => void} onOpenTauriSettings
 */

/** @param {ShellCallbacks} callbacks */
export function createShell(callbacks) {
    const sidebar = createElement('aside', 'ttui-sidebar');
    sidebar.id = 'ttui-sidebar';
    sidebar.setAttribute('aria-label', 'Eternal Tavern navigation');

    const brand = createElement('div', 'ttui-brand');
    const brandMark = createElement('span', 'ttui-brand-mark');
    brandMark.setAttribute('aria-hidden', 'true');
    const brandLogo = document.createElement('img');
    brandLogo.src = 'img/logo.png';
    brandLogo.alt = '';
    brandLogo.draggable = false;
    brandMark.append(brandLogo);
    const brandText = createElement('span', 'ttui-brand-text');
    brandText.append(
        createElement('span', 'ttui-brand-name', 'Eternal Tavern'),
        createElement('span', 'ttui-brand-sub', 'Workspace'),
    );
    brand.append(brandMark, brandText);

    const nav = createElement('nav', 'ttui-nav');
    nav.setAttribute('aria-label', 'Eternal Tavern sections');

    /** @type {Map<string, HTMLButtonElement>} */
    const navButtons = new Map();
    let currentGroup = '';
    for (const item of NAV_ITEMS) {
        if (item.group !== currentGroup) {
            currentGroup = item.group;
            nav.append(createElement('div', 'ttui-nav-section', currentGroup));
        }
        const button = createElement('button', 'ttui-nav-item');
        button.type = 'button';
        button.dataset.ttuiNav = item.id;
        button.title = item.label;
        const iconWrap = createElement('span', 'ttui-nav-icon');
        iconWrap.append(createIcon(item.icon));
        button.append(iconWrap, createElement('span', 'ttui-nav-label', item.label));
        button.addEventListener('click', () => callbacks.onNavigate(item.id));
        navButtons.set(item.id, button);
        nav.append(button);
    }

    const footer = createElement('div', 'ttui-sidebar-footer');

    const settingsButton = createElement('button', 'ttui-nav-item');
    settingsButton.type = 'button';
    settingsButton.dataset.ttuiAction = 'tauri-settings';
    settingsButton.title = 'Open Eternal Tavern settings';
    const settingsIcon = createElement('span', 'ttui-nav-icon');
    settingsIcon.append(createIcon('fa-solid fa-gears'));
    settingsButton.append(settingsIcon, createElement('span', 'ttui-nav-label', 'Eternal Tavern Settings'));
    settingsButton.addEventListener('click', () => callbacks.onOpenTauriSettings());

    const paletteButton = createElement('button', 'ttui-nav-item');
    paletteButton.type = 'button';
    paletteButton.dataset.ttuiAction = 'palette';
    paletteButton.title = 'Search commands (Ctrl+K)';
    const paletteIcon = createElement('span', 'ttui-nav-icon');
    paletteIcon.append(createIcon('fa-solid fa-magnifying-glass'));
    paletteButton.append(paletteIcon, createElement('span', 'ttui-nav-label', 'Command Palette'));
    paletteButton.addEventListener('click', () => callbacks.onOpenPalette());

    const classicButton = createElement('button', 'ttui-nav-item');
    classicButton.type = 'button';
    classicButton.dataset.ttuiAction = 'classic';
    classicButton.title = 'Switch back to the classic interface';
    const classicIcon = createElement('span', 'ttui-nav-icon');
    classicIcon.append(createIcon('fa-solid fa-rotate-left'));
    classicButton.append(classicIcon, createElement('span', 'ttui-nav-label', 'Classic Interface'));
    classicButton.addEventListener('click', () => callbacks.onToggleClassic());

    footer.append(settingsButton, paletteButton, classicButton);
    sidebar.append(brand, nav, footer);

    const appbar = createElement('header', 'ttui-appbar');
    appbar.id = 'ttui-appbar';

    const menuButton = createElement('button', 'ttui-icon-button ttui-menu-button');
    menuButton.type = 'button';
    menuButton.id = 'ttui-menu-button';
    menuButton.setAttribute('aria-label', 'Toggle navigation');
    menuButton.setAttribute('aria-controls', 'ttui-sidebar');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.append(createIcon('fa-solid fa-bars'));
    menuButton.addEventListener('click', () => callbacks.onToggleSidebar());

    const title = createElement('span', 'ttui-appbar-title', 'Chat');
    title.id = 'ttui-appbar-title';

    const status = createElement('span', 'ttui-appbar-status');
    status.id = 'ttui-appbar-status';
    const statusDot = createElement('span', 'ttui-status-dot');
    statusDot.setAttribute('aria-hidden', 'true');
    const statusLabel = createElement('span', 'ttui-status-label', 'Workspace');
    status.append(statusDot, statusLabel);

    const spacer = createElement('span', 'ttui-appbar-spacer');
    spacer.setAttribute('aria-hidden', 'true');

    const topbarContainer = createElement('div', 'ttui-topbar-actions');
    topbarContainer.id = 'ttui-topbar-actions';
    topbarContainer.setAttribute('aria-label', 'Extension shortcuts');
    topbarContainer.hidden = true;

    const paletteTrigger = createElement('button', 'ttui-palette-button');
    paletteTrigger.type = 'button';
    paletteTrigger.title = 'Search commands (Ctrl+K)';
    paletteTrigger.setAttribute('aria-label', 'Open command palette');
    const paletteTriggerLabel = createElement('span', 'ttui-palette-button-label', 'Search');
    const paletteTriggerKbd = document.createElement('kbd');
    paletteTriggerKbd.textContent = 'Ctrl K';
    paletteTrigger.append(createIcon('fa-solid fa-magnifying-glass'), paletteTriggerLabel, paletteTriggerKbd);
    paletteTrigger.addEventListener('click', () => callbacks.onOpenPalette());

    appbar.append(menuButton, title, status, spacer, topbarContainer, paletteTrigger);

    const scrim = createElement('div', 'ttui-scrim');
    scrim.id = 'ttui-scrim';
    scrim.addEventListener('click', () => callbacks.onToggleSidebar());

    /** @param {string | null} activeId */
    function setActive(activeId) {
        const resolved = activeId && getNavItem(activeId) ? activeId : 'chat';
        for (const [id, button] of navButtons) {
            const active = id === resolved;
            button.classList.toggle('is-active', active);
            if (active) button.setAttribute('aria-current', 'page');
            else button.removeAttribute('aria-current');
        }
        const item = getNavItem(resolved);
        title.textContent = item?.label ?? 'Chat';
        statusLabel.textContent = item?.group ?? 'Workspace';
        const panelOpen = resolved !== 'chat';
        document.documentElement.classList.toggle('tt-ui-panel-open', panelOpen);
        if (panelOpen) document.documentElement.dataset.ttuiPanel = resolved;
        else delete document.documentElement.dataset.ttuiPanel;
    }

    /** @param {boolean} open */
    function setSidebarOpen(open) {
        document.documentElement.classList.toggle('tt-ui-sidebar-open', open);
        menuButton.setAttribute('aria-expanded', String(open));
    }

    function destroy() {
        sidebar.remove();
        appbar.remove();
        scrim.remove();
        document.documentElement.classList.remove('tt-ui-sidebar-open', 'tt-ui-panel-open');
        delete document.documentElement.dataset.ttuiPanel;
    }

    return {
        elements: [sidebar, appbar, scrim],
        topbarContainer,
        setActive,
        setSidebarOpen,
        destroy,
    };
}
