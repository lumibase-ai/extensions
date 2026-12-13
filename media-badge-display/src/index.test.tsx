import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import extension, { component, manifest } from './index';

describe('media-badge-display', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect(extension.types).toEqual(manifestJson.fieldTypes);
    expect(extension.options.map((o) => o.field)).toEqual(manifestJson.config.map((c) => c.key));
  });

  it('exports the component as default.component and as a named export', () => {
    expect(extension.component).toBe(component);
  });

  it('shows a placeholder for an empty value', () => {
    expect(renderToString(<extension.component value={null} />)).toContain('No media');
  });

  it('shows format and optimization status', () => {
    const html = renderToString(
      <extension.component value={{ format: 'webp', optimized: true, originalKb: 200, optimizedKb: 50 }} />,
    );
    expect(html).toContain('WEBP');
    expect(html).toContain('Optimized');
  });

  it('marks unoptimized media', () => {
    const html = renderToString(<extension.component value={{ format: 'png', optimized: false }} />);
    expect(html).toContain('Not optimized');
  });
});
