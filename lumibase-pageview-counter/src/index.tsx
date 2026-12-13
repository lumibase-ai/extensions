import Component from './component';

export const manifest = {
  id: 'lumibase/pageview-counter',
  name: 'Pageview Counter',
  version: '1.0.0',
  type: 'panel',
  icon: 'eye',
  description:
    'Official dashboard panel showing real pageviews and unique visitors from the built-in pageview module.',
  author: { name: 'LumiBase Team', email: 'hello@lumibase.dev' },
  requiredCapabilities: [] as string[],
  compatibleWith: '^0.6.0',
};

export default {
  id: 'lumibase-pageview-counter',
  name: 'Pageview Counter',
  component: Component,
  options: [
    { field: 'title', name: 'Panel title', type: 'string' },
    { field: 'rangeDays', name: 'Days to show', type: 'integer' },
  ],
};

export { default as component } from './component';
