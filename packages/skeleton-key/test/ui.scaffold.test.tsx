import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';

it('scaffold: jsdom environment and JSX compile', () => {
  expect(typeof document).toBe('object');
  expect(renderToString(<p>ok</p>)).toContain('ok');
  expect(createElement('i').type).toBe('i');
});
