import { of } from 'rxjs';
import { User } from 'kng2-core';
import { EngineService } from './engine.service';

describe('EngineService', () => {
  const orders = jasmine.createSpyObj('OrderService', ['findAllOrders', 'findOrdersByShop']);
  let engine: EngineService;

  beforeEach(() => {
    orders.findAllOrders.calls.reset();
    orders.findOrdersByShop.calls.reset();
    orders.findAllOrders.and.returnValue(of([]));
    orders.findOrdersByShop.and.returnValue(of([]));
    const route = { snapshot: { queryParamMap: { get: () => null } } };
    engine = new EngineService(orders, route as any, null, null);
    engine.currentConfig = { shared: { hub: { slug: 'geneve' } } } as any;
  });

  it('charge les opérations même pour un propriétaire de boutique', () => {
    for (const role of ['admin', 'operator', 'geneve::operator', 'logistic', 'geneve::manager', 'geneve::logistic']) {
      engine.currentUser = new User({ roles: [role], shops: [{ status: true, urlpath: 'pain' }] });
      engine.findAllOrders();
      expect(orders.findAllOrders).toHaveBeenCalled();
      expect(orders.findOrdersByShop).not.toHaveBeenCalled();
      orders.findAllOrders.calls.reset();
    }
  });

  it('conserve les boutiques du vendeur sans droit opérationnel sur ce marché', () => {
    engine.currentUser = new User({ roles: ['autre::manager'], shops: [{ status: true, urlpath: 'pain' }] });
    engine.findAllOrders();
    expect(orders.findOrdersByShop).toHaveBeenCalledWith(null, jasmine.objectContaining({ payment: 'authorized' }));
    expect(orders.findAllOrders).not.toHaveBeenCalled();
  });

  it('ne charge aucune liste privée pour un compte sans rôle ni boutique active', () => {
    engine.currentUser = new User({ shops: [{ status: false, urlpath: 'pain' }] });
    engine.findAllOrders();
    expect(orders.findOrdersByShop).not.toHaveBeenCalled();
    expect(orders.findAllOrders).not.toHaveBeenCalled();
  });
});
