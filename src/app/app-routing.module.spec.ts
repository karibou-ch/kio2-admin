import { Subject } from 'rxjs';
import { User } from 'kng2-core';
import { routes } from './app-routing.module';

describe('Accès direct au backoffice', () => {
  const adminPages = ['customers', 'crm', 'analytics', 'hubs', 'coupons', 'invoices'];

  function check(path: string, user: User) {
    const route = routes.find(entry => entry.path === path);
    const session = new Subject<any>();
    const router = { parseUrl: (url: string) => url };
    const guard = new route.canActivate[0]({ readyWithStore: () => session }, router);
    const results = [];
    guard.canActivate(route).subscribe(result => results.push(result));
    expect(results).toEqual([]);
    session.next([{ shared: { hub: { slug: 'geneve' } } }, user]);
    session.next([{}, new User({ id: 2, roles: ['admin'] })]);
    expect(results.length).toBe(1);
    return results[0];
  }

  it('refuse les liens directs administratifs, même avec les droits opérateur', () => {
    for (const path of adminPages) {
      for (const role of ['logistic', 'geneve::logistic', 'geneve::manager', 'operator', 'geneve::operator']) {
        expect(check(path, new User({ id: 1, roles: [role] }))).toBe('/shopper');
      }
      expect(check(path, new User({ id: 1, roles: ['admin'] }))).toBeTrue();
    }
  });

  it('distingue les abonnements des rapports vendeur pour les rôles cumulés', () => {
    const operator = new User({ id: 1, roles: ['autre::operator'] });
    const logistic = new User({ id: 1, roles: ['logistic'] });
    const vendor = new User({ id: 1, roles: ['logistic'], shops: [{ status: true, urlpath: 'pain' }] });
    for (const path of ['report', 'issues', 'subscriptions']) {
      expect(check(path, logistic)).toBe('/shopper');
      expect(check(path, vendor)).toBeTrue();
      expect(check(path, operator)).toBe(path === 'subscriptions' ? true : '/shopper');
    }
    expect(check('customers', vendor)).toBe('/shopper');
    expect(check('subscriptions', new User({ id: 1, shops: [{ status: false, urlpath: 'pain' }] }))).toBe('/home');
  });

  it('renvoie une session anonyme au login et respecte le marché de la tournée', () => {
    expect(check('crm', new User({ id: null }))).toBe('/login');
    expect(check('crm', new User({ id: 1, roles: ['ailleurs::logistic'] }))).toBe('/home');
  });
});
