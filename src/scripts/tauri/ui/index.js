// @ts-check

import {
    applyUiLayerClass,
    isUiLayerApplied,
    markUiLayerReady,
    clearUiLayerReady,
    persistUiLayerPreference,
    readInitialUiLayerEnabled,
} from './state.js';
import {
    NAV_ITEMS,
    activatePanel,
    clickElementById,
    closeAllPanels,
    subscribeActiveNav,
} from './navigation.js';
import { createShell } from './shell.js';
import { createCommandPalette } from './command-palette.js';
import { installTopbarBridge, normalizeTopbarRegistration } from './topbar-bridge.js';
import { installAiResponseStructure } from './panels/ai-response.js';
import { installThemeStudio } from './panels/theme-studio.js';

const SETTINGS_BUTTON_ID = 'tauritavern_settings_button';

/** @type {null | { shell: ReturnType<typeof createShell>, palette: ReturnType<typeof createCommandPalette>, topbar: ReturnType<typeof installTopbarBridge>, unsubscribeNav: () => void, keydownHandler: (event: KeyboardEvent) => void, restorePanels: () => void, destroyBridges: () => void }} */
let mounted = null;
/** @type {Map<string, { definition: ReturnType<typeof normalizeTopbarRegistration>, unregisterBridge: (() => void) | null }>} */
const pendingTopbarRegistrations = new Map();
let installedApi = null;

function toggleSidebar() {
    const open = document.documentElement.classList.contains('tt-ui-sidebar-open');
    mounted?.shell.setSidebarOpen(!open);
}

function closeSidebarIfOpen() {
    if (document.documentElement.classList.contains('tt-ui-sidebar-open')) {
        mounted?.shell.setSidebarOpen(false);
    }
}

function openTauriTavernSettings() {
    if (clickElementById(SETTINGS_BUTTON_ID)) return;
    console.error('TauriTavern UI: TauriTavern Settings button (#tauritavern_settings_button) is missing.');
}

/** @param {string} id */
function navigate(id) {
    closeSidebarIfOpen();
    if (id === 'chat') {
        closeAllPanels();
        mounted?.shell.setActive('chat');
        return;
    }
    const item = NAV_ITEMS.find(entry => entry.id === id);
    if (!item?.panelId) return;
    if (!activatePanel(item.panelId)) {
        console.warn(`TauriTavern UI: Panel "${item.panelId}" for navigation entry "${id}" is missing.`);
    }
}

/** @returns {Array<{ id: string, label: string, icon: string, hint?: string, keywords?: string, run: () => void }>} */
function buildPaletteActions() {
    return [
        ...NAV_ITEMS.map(item => ({
            id: `nav:${item.id}`,
            label: item.id === 'chat' ? 'Go to Chat' : `Open ${item.label}`,
            icon: item.icon,
            hint: 'Navigate',
            keywords: `go open panel drawer ${item.label}`,
            run: () => navigate(item.id),
        })),
        {
            id: 'chat:focus-input',
            label: 'Focus message input',
            icon: 'fa-solid fa-keyboard',
            hint: 'Chat',
            keywords: 'composer type send textarea',
            run: () => {
                const input = document.getElementById('send_textarea');
                if (input instanceof HTMLElement) input.focus({ preventScroll: true });
            },
        },
        {
            id: 'interface:toggle-sidebar',
            label: 'Toggle navigation sidebar',
            icon: 'fa-solid fa-bars',
            hint: 'Interface',
            keywords: 'menu navigation drawer',
            run: toggleSidebar,
        },
        {
            id: 'interface:tauri-settings',
            label: 'Open Eternal Tavern Settings',
            icon: 'fa-solid fa-gears',
            hint: 'Settings',
            keywords: 'preferences configuration',
            run: openTauriTavernSettings,
        },
        {
            id: 'interface:classic',
            label: 'Switch to classic interface',
            icon: 'fa-solid fa-rotate-left',
            hint: 'Interface',
            keywords: 'disable ui layer restore original theme',
            run: () => setUiLayerEnabled(false),
        },
        {
            id: 'system:reload',
            label: 'Reload interface',
            icon: 'fa-solid fa-arrows-rotate',
            hint: 'System',
            keywords: 'refresh restart page',
            run: () => window.location.reload(),
        },
    ];
}

function mount() {
    if (mounted) return;
    applyUiLayerClass(true);

    const shell = createShell({
        onNavigate: navigate,
        onOpenPalette: () => mounted?.palette.open(),
        onToggleSidebar: toggleSidebar,
        onToggleClassic: () => setUiLayerEnabled(false),
        onOpenTauriSettings: openTauriTavernSettings,
    });
    const { sidebar, appbar, scrim } = {
        sidebar: shell.elements[0],
        appbar: shell.elements[1],
        scrim: shell.elements[2],
    };
    if (!sidebar || !appbar || !scrim) throw new Error('TauriTavern UI: shell elements are incomplete');
    document.body.append(sidebar, appbar, scrim);

    const palette = createCommandPalette({ getActions: buildPaletteActions });
    const topbar = installTopbarBridge(shell.topbarContainer);
    for (const entry of pendingTopbarRegistrations.values()) {
        entry.unregisterBridge = topbar.register(entry.definition);
    }
    const unsubscribeNav = subscribeActiveNav(activeId => shell.setActive(activeId));

    /** @param {KeyboardEvent} event */
    const keydownHandler = event => {
        if (event.isComposing || event.defaultPrevented) return;
        const key = event.key.toLowerCase();
        if ((event.ctrlKey || event.metaKey) && !event.altKey && key === 'k') {
            event.preventDefault();
            event.stopPropagation();
            palette.open();
            return;
        }
        if (event.key === 'Escape') {
            if (palette.isOpen()) {
                event.preventDefault();
                event.stopPropagation();
                palette.close();
                return;
            }
            if (document.documentElement.classList.contains('tt-ui-sidebar-open')) {
                event.preventDefault();
                event.stopPropagation();
                shell.setSidebarOpen(false);
            }
        }
    };
    document.addEventListener('keydown', keydownHandler, true);
    const restorePanels = installAiResponseStructure();
    const destroyThemeStudio = installThemeStudio();

    mounted = {
        shell,
        palette,
        topbar,
        unsubscribeNav,
        keydownHandler,
        restorePanels,
        destroyBridges: destroyThemeStudio,
    };
    markUiLayerReady();
}

function unmount() {
    if (!mounted) return;
    const current = mounted;
    mounted = null;
    for (const entry of pendingTopbarRegistrations.values()) {
        entry.unregisterBridge = null;
    }
    current.destroyBridges();
    current.restorePanels();
    current.topbar.destroy();
    current.unsubscribeNav();
    current.palette.destroy();
    current.shell.destroy();
    document.removeEventListener('keydown', current.keydownHandler, true);
    clearUiLayerReady();
}

/** @param {boolean} enabled */
function setUiLayerEnabled(enabled) {
    const next = Boolean(enabled);
    persistUiLayerPreference(next);
    applyUiLayerClass(next);
    if (next) mount();
    else unmount();
    return isUiLayerApplied();
}

/** @param {Parameters<typeof normalizeTopbarRegistration>[0]} definition */
function registerTopbarShortcut(definition) {
    const normalized = normalizeTopbarRegistration(definition);
    const existing = pendingTopbarRegistrations.get(normalized.id);
    existing?.unregisterBridge?.();
    const entry = {
        definition: normalized,
        unregisterBridge: mounted ? mounted.topbar.register(normalized) : null,
    };
    pendingTopbarRegistrations.set(normalized.id, entry);
    return () => {
        if (pendingTopbarRegistrations.get(normalized.id) !== entry) return;
        entry.unregisterBridge?.();
        pendingTopbarRegistrations.delete(normalized.id);
    };
}

export function installTauriTavernUi() {
    if (installedApi) return installedApi;

    const initial = readInitialUiLayerEnabled();
    applyUiLayerClass(initial);
    if (initial) mount();

    const uiApi = {
        isEnabled: () => isUiLayerApplied(),
        setEnabled: setUiLayerEnabled,
        topbar: {
            register: registerTopbarShortcut,
            refresh: () => mounted?.topbar.refresh(),
        },
    };

    const hostAbi = window.__TAURITAVERN__;
    if (hostAbi && typeof hostAbi === 'object') {
        hostAbi.ui = uiApi;
    } else {
        console.error('TauriTavern UI: Host ABI is unavailable; the UI layer stays mounted but is not exposed.');
    }

    installedApi = uiApi;
    return uiApi;
}
