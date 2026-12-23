import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeTopbarRegistration } from '../src/scripts/tauri/ui/topbar-bridge.js';

test('UI topbar registration trims metadata and defaults the icon', () => {
    const onClick = () => {};
    assert.deepEqual(normalizeTopbarRegistration({
        id: '  example:open  ',
        label: '  Open Example  ',
        onClick,
    }), {
        id: 'example:open',
        label: 'Open Example',
        icon: 'fa-solid fa-puzzle-piece',
        onClick,
        sourceSelector: undefined,
    });
});

test('UI topbar registration rejects incomplete definitions', () => {
    assert.throws(() => normalizeTopbarRegistration({ id: '', label: 'Open', onClick: () => {} }), TypeError);
    assert.throws(() => normalizeTopbarRegistration({ id: 'example:open', label: ' ', onClick: () => {} }), TypeError);
    assert.throws(() => normalizeTopbarRegistration({ id: 'example:open', label: 'Open' }), TypeError);
});
