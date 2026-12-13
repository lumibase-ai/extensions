import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import extension, { component, manifest } from './index';

describe('forms-module', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
  });

  it('exports the component as default.component and as a named export', () => {
    expect(extension.component).toBe(component);
  });

  it('renders the builder layout', () => {
    const html = renderToString(<extension.component />);
    expect(html).toContain('Form Builder');
    expect(html).toContain('Field palette');
    expect(html).toContain('Form canvas');
    expect(html).toContain('Inspector');
  });
});
