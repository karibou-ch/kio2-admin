import { User } from 'kng2-core';
import { Subject, of } from 'rxjs';
import { EngineService } from '../services/engine.service';
import { OrdersItemsPage } from './orders-items.page';
import { OrdersCustomerPage } from './orders.page';
import { OrdersCollectPage } from './orders-collect.page';
import { ShopperPage } from '../shopper/shopper.page';

describe('Commandes multi-rôles', () => {
  const engine = new EngineService(null, null, null, null);
  const order$ = new Subject<any>();
  let page: OrdersCustomerPage;
  let modal: OrdersItemsPage;
  let api: any;
  let order: any;

  beforeEach(() => {
    engine.currentConfig = { shared: { hub: { slug: 'geneve' } } } as any;
    engine.currentUser = new User({ roles: ['geneve::operator'], shops: [{ status: true, urlpath: 'pain' }] });
    order = {
      oid: 42, payment: { status: 'authorized' }, fulfillments: { status: 'fulfilled' },
      items: ['pain', 'lait'].map(vendor => ({ vendor, sku: 12, title: vendor, fulfillment: {} }))
    };
    api = { order$, updateItem: jasmine.createSpy().and.returnValue(of(order)), capture: jasmine.createSpy() };
    page = new OrdersCustomerPage(engine, null, null, null, null, null, null, null, api, null, null, null);
    page.user = engine.currentUser;
    modal = new OrdersItemsPage(null, engine, api, null, null, null, null, null, null);
    spyOn(modal, 'doToast');
  });

  it('ne tronque ni la réponse publiée ni la commande après validation', () => {
    spyOn(engine, 'findAllOrders');
    page.orders = [order];
    page.ngAfterViewInit();
    try {
      order$.next(order);
      expect(page.orders[0].items.length).toBe(2);
      modal.ngOnInit();
      expect(modal.vendor).toBe('');
      modal.doValidate(order, order.items[0]);
      expect(order.items.length).toBe(2);
    } finally {
      page.ngOnDestroy();
    }
  });

  it('conserve la sélection explicite de collecte sans modifier la réponse API', () => {
    modal.vendor = 'lait';
    const local = { ...order, items: [order.items[1]] };
    modal.doValidateAll(local);
    expect(api.updateItem.calls.mostRecent().args[1].map(item => item.vendor)).toEqual(['lait']);
    expect(modal.sortedItem(local).map(item => item.vendor)).toEqual(['lait']);
    expect(order.items.length).toBe(2);
  });

  it('ne délègue ni la capture, ni le remboursement, ni le changement de vendeur', () => {
    expect(page.isOrderCapturable(order)).toBeFalse();
    page.orderCapture(order);
    expect(api.capture).not.toHaveBeenCalled();
    modal.doRefund(order, order.items[0]);
    modal.doRefundHUB(order);
    modal.openVendorForm(order, order.items[0]);
    expect(modal.isVendorFormOpen(order, order.items[0])).toBeFalse();
  });

  it('ne confond pas lecture logistique et préparation vendeur', () => {
    modal.user = engine.currentUser = new User({ roles: ['logistic'], shops: [{ status: true, urlpath: 'pain' }] });
    modal.doValidate(order, order.items[1]);
    modal.doValidateAll(order);
    expect(api.updateItem).not.toHaveBeenCalled();
    modal.doValidate(order, order.items[0]);
    expect(api.updateItem).toHaveBeenCalled();
  });

  it('ne charge pas la collecte ou les tournées pour un rôle d’un autre marché', () => {
    engine.currentUser = new User({ roles: ['autre::manager'] });
    const router = jasmine.createSpyObj('Router', ['navigate']);
    const hubs = { list: jasmine.createSpy().and.returnValue(of([])) };
    const collect = new OrdersCollectPage(engine, null, hubs as any, api, null, null, router, null, null);
    const shopper = new ShopperPage(null, engine, null, api, null, null, router, null, null);
    collect.ngOnInit();
    shopper.ngOnInit();
    expect(hubs.list).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('ne confère pas les envois vendeur à un opérateur sans boutique active', async () => {
    page.user = engine.currentUser = new User({ roles: ['operator'] });
    api.informShopToOrders = jasmine.createSpy();
    await page.emailVendors();
    expect(api.informShopToOrders).not.toHaveBeenCalled();
  });
});
