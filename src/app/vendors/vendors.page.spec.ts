import { User, Shop } from 'kng2-core';
import { EMPTY, of } from 'rxjs';
import { VendorsPage } from './vendors.page';
import { VendorDetailsPage } from '../vendor-details/vendor-details.page';

describe('Gestion des boutiques', () => {
  const shops = [new Shop({ urlpath: 'pain' }), new Shop({ urlpath: 'lait' })];
  const user = new User({ roles: ['geneve::operator'], shops: [shops[0]] });
  const config = { shared: { user: { location: { list: [] }, region: { list: [] } } } };
  const loader = { getLatestCoreData: () => ({ user, shops, config }) } as any;

  it('donne à l’opérateur propriétaire la liste complète', () => {
    const page = new VendorsPage(null, { shop$: EMPTY } as any, null, loader);
    page.ngOnInit();
    expect(page.shops.map(shop => shop.urlpath)).toContain('lait');
  });

  it('réserve les données bancaires à sa propre boutique', () => {
    const route = { snapshot: { params: { shop: 'lait' } } } as any;
    const service = { get: () => of(new Shop({ urlpath: 'lait' })) } as any;
    const utils = { getGeoCode: () => EMPTY } as any;
    const page = new VendorDetailsPage(null, route, null, service, null, null, utils, loader);
    expect(page.isOperator).toBeTrue();
    expect(page.canManageAccount).toBeFalse();
    page.shop = user.shops[0];
    expect(page.canManageAccount).toBeTrue();
  });
});
