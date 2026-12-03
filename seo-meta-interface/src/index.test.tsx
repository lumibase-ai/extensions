import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import Component from './component';
import extension, { manifest } from './index';

// React SSR separates adjacent text nodes with <!-- --> markers.
const render = (el: Parameters<typeof renderToString>[0]) => renderToString(el).replace(/<!-- -->/g, '');

describe('seo-meta-interface', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect(extension.types).toEqual(manifestJson.fieldTypes);
    expect(extension.options?.map((o) => o.field)).toEqual(manifestJson.config.map((c) => c.key));
  });

  it('is defined through the SDK defineInterface helper', () => {
    expect(extension.id).toBe('seo-meta');
    expect(extension.component).toBe(Component);
  });

  it('renders placeholders for an empty value', () => {
    const html = render(<Component field={null} value={null} onChange={() => {}} />);
    expect(html).toContain('Your SEO title appears here');
    expect(html).toContain('0 / 60');
  });

  it('counts characters against configured limits', () => {
    const html = render(
      <Component field={null} value={{ title: 'Hello', description: 'World' }} onChange={() => {}} options={{ titleLimit: 10, descLimit: 20 }} />,
    );
    expect(html).toContain('5 / 10');
    expect(html).toContain('5 / 20');
  });
});
