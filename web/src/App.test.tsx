import { expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import App from './App';

test('shows the app heading', () => {
  const html = renderToString(<App />);

  // Fails on purpose, to show a red workflow run.
  // To make it pass, expect "Express + React Full-Stack App".
  expect(html).toContain('This heading does not exist');
});
