import { User } from 'kng2-core';
import { canCreateShop, isLogistic, isOperator } from './acl';

describe('Droits opérationnels', () => {
  it('lit les droits globaux de l’API, y compris un refus explicite', () => {
    const granted = new User({ acl: { operator: true, logistic: true } });
    expect(isOperator(granted)).toBeTrue();
    expect(isLogistic(granted, 'geneve')).toBeTrue();
    expect(granted.isAdmin()).toBeFalse();
    const denied = new User({ roles: ['operator', 'logistic'], acl: { operator: false, logistic: false } });
    expect(isOperator(denied)).toBeFalse();
    expect(isLogistic(denied, 'geneve')).toBeFalse();
  });

  it('conserve la hiérarchie pour les anciennes réponses sans acl', () => {
    for (const role of ['admin', 'operator', 'geneve::operator', '*::operator']) {
      const user = new User({ roles: [role] });
      expect(isOperator(user)).toBeTrue();
      expect(isLogistic(user, 'autre')).toBeTrue();
    }
    for (const role of ['logistic', 'manager', 'geneve::operator2', '::operator', 'a::b::operator']) {
      expect(isOperator(new User({ roles: [role] }))).toBeFalse();
    }
  });

  it('limite les rôles de marché au slug actif, même en présence des droits globaux', () => {
    for (const role of ['geneve::manager', 'geneve::logistic']) {
      const user = new User({ roles: [role], acl: { operator: false, logistic: false } });
      expect(isLogistic(user, 'geneve')).toBeTrue();
      expect(isLogistic(user, 'autre')).toBeFalse();
      expect(isLogistic(user, undefined)).toBeFalse();
      expect(isOperator(user)).toBeFalse();
    }
    expect(isLogistic(new User({ roles: ['logistic'] }), 'geneve')).toBeTrue();
    expect(isLogistic(new User({ roles: ['manager'] }), 'geneve')).toBeFalse();
    expect(isLogistic(new User({ roles: ['*::logistic', '*::manager'] }), 'geneve')).toBeFalse();
  });

  it('respecte la limite de création des boutiques même pour un opérateur', () => {
    const config = { shared: { shopsLimit: 0 } } as any;
    const shops = [{ status: true, urlpath: 'pain' }];
    expect(canCreateShop(new User({ roles: ['operator'], shops }), config)).toBeFalse();
    expect(canCreateShop(new User({ roles: ['admin'], shops }), config)).toBeTrue();
    config.shared.shopsLimit = 1;
    expect(canCreateShop(new User({ roles: ['operator'], shops }), config)).toBeTrue();
  });
});
