import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import extension, { component, manifest } from './index';

describe('lumibase-pageview-counter', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect(extension.options.map((o) => o.field)).toEqual(manifestJson.config.map((c) => c.key));
    expect(extension.options.map((o) => o.type)).toEqual(manifestJson.config.map((c) => c.type));
  });

  it('exports the component as default.component and as a named export', () => {
    expect(extension.component).toBe(component);
  });

  it('renders a loading state before stats arrive', () => {
    const html = renderToString(<extension.component options={{ title: 'Visits' }} />);
    expect(html).toContain('Visits');
    expect(html).toContain('Loading');
  });
});
