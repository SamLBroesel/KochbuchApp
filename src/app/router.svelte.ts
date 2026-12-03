import { parseRoute, type Route } from './routes';

class Router {
  current = $state<Route>(parseRoute(location.hash));

  constructor() {
    window.addEventListener('hashchange', () => {
      this.current = parseRoute(location.hash);
      window.scrollTo(0, 0);
    });
  }
}

export const router = new Router();
