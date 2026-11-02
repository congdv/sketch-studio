import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProject } from '../src/store/projects.ts';

test('a new project starts with one empty scene and a unique id', () => {
  const project = newProject('Untitled');
  assert.deepEqual(project.scenes, [{ caption: 'First scene', elements: [] }]);
  assert.notEqual(project.id, newProject('Untitled').id);
});
