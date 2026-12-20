import { mount } from './mount';

// Standalone mode: lets you open http://localhost:4001 without the shell.
const el = document.getElementById('root');
if (el) {
  mount(el, {
    basename: '/',
    user: { sub: 'dev', email: 'dev@local', name: 'Dev', role: 'user' },
    getToken: () => '',
    apiBase: '/api',
    navigate: () => {},
  });
}
