import type { Config, User } from 'kng2-core';

// User conserve les champs JSON de l’API, même dans les versions du core sans type acl.
type Actor = User & { acl?: { operator: boolean; logistic: boolean } };

export function isOperator(user: Actor): boolean {
  return user.isAdmin() || (user.acl?.operator ??
    user.roles.some(role => role === 'operator' || /^[^:]+::operator$/.test(role)));
}

export function isLogistic(user: Actor, hubSlug: string): boolean {
  return isOperator(user) || (user.acl?.logistic ?? user.hasRole('logistic')) ||
    (!!hubSlug && (user.hasRole(`${hubSlug}::logistic`) || user.hasRole(`${hubSlug}::manager`)));
}

export function isVendor(user: User, slug?: string): boolean {
  return user.shops.some(shop => shop?.status && shop.urlpath && (!slug || shop.urlpath === slug));
}

export function canCreateShop(user: User, config: Config): boolean {
  return user.isAdmin() || user.shops.length <= (config.shared['shopsLimit'] || 0);
}
