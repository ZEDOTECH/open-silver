import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_FIELDS, BLOCK_TYPES } from '../../../packages/contracts/src/index';
import { blockRenderers } from '../../../packages/blocks/src/index';
import { blockProps } from '../src/domain';

test('every block type in contracts has a shared renderer, a Puck config entry and an API schema', async () => {
  // The admin config is loaded lazily: it is a browser module, but importable without rendering.
  const { editorConfig } = await import('../../admin/src/editor-config');
  const types = [...BLOCK_TYPES].sort();
  assert.deepEqual(Object.keys(blockRenderers).sort(), types);
  assert.deepEqual(Object.keys(editorConfig.components).sort(), types);
  assert.deepEqual(Object.keys(blockProps).sort(), types);
  for (const type of BLOCK_TYPES) {
    assert.equal(typeof blockRenderers[type], 'function', `${type} renderer`);
    const component = editorConfig.components[type];
    assert.equal(typeof component.render, 'function', `${type} Puck render`);
    assert.deepEqual(
      Object.keys(component.fields ?? {}).sort(),
      [...BLOCK_FIELDS[type], 'spacing', 'tone'].sort(),
      `${type} Puck fields`,
    );
  }
});
