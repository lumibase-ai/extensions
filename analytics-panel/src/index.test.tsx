import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import extension, { component, manifest } from './index';

describe('analytics-panel', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect(extension.options.map((o) => o.field)).toEqual(manifestJson.config.map((c) => c.key));
  });

  it('exports the component as default.component and as a named export', () => {
    expect(extension.component).toBe(component);
  });

  it('renders the configured title and provider', () => {
    const html = renderToString(<extension.component options={{ title: 'Traffic', provider: 'Umami' }} />);
    expect(html).toContain('Traffic');
    expect(html).toContain('Umami');
    expect(html).toContain('7-day trend');
  });

  it('falls back to defaults without options', () => {
    const html = renderToString(<extension.component />);
    expect(html).toContain('Analytics Overview');
    expect(html).toContain('Plausible');
  });
});
