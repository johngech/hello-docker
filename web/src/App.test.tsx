import { expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import App from './App';

test('shows the app heading', () => {
  const html = renderToString(<App />);

  expect(html).toContain('Express + React Full-Stack App');
});
