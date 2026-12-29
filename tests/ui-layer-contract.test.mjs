import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeTopbarRegistration } from '../src/scripts/tauri/ui/topbar-bridge.js';
import { toHex6 } from '../src/scripts/tauri/ui/panels/theme-studio.js';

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

test('Theme Studio bridge normalizes native colour strings for <input type="color">', () => {
    assert.equal(toHex6('rgba(255, 128, 0, 0.5)'), '#ff8000');
    assert.equal(toHex6('rgb(0, 0, 255)'), '#0000ff');
    assert.equal(toHex6('#abc'), '#aabbcc');
    assert.equal(toHex6('#123456'), '#123456');
    assert.equal(toHex6('#12345678'), '#123456');
    assert.equal(toHex6('not-a-colour'), '');
    assert.equal(toHex6(''), '');
});
