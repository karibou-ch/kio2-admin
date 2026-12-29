import { User } from 'kng2-core';
import { of } from 'rxjs';
import { EngineService } from '../services/engine.service';
import { ProductsPage } from './products.page';

describe('Catalogue vendeur et opérateur', () => {
  const select = jasmine.createSpy().and.returnValue(of([]));

  function catalog(roles: string[]) {
    const engine = new EngineService(null, null, null, null);
    engine.currentUser = new User({ id: 5, roles, shops: [{ urlpath: 'pain', status: true }] });
    spyOn(engine, 'findVendors');
    return new ProductsPage(null, engine, { select } as any, null, null);
  }

  it('ne remplace ni la liste opérationnelle ni le vendeur choisi par la boutique détenue', () => {
    const page = catalog(['geneve::operator']);
    page.skus = ['123'];
    page.loadProducts({});
    expect(select.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ shopname: [], skus: ['123'], type: 'all' }));
    page.onSelectDefaultShop({ detail: { value: 'lait' } });
    page.onProductFilterChange('subscription');
    expect(select.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ shopname: ['lait'], attributes: 'subscription' }));
  });

  it('ne confère aucun droit catalogue supplémentaire au logisticien vendeur', () => {
    const page = catalog(['logistic']);
    page.loadProducts({ forceShops: ['lait'], discount: true });
    expect(select.calls.mostRecent().args[0].shopname).toEqual(['pain']);
  });
});
