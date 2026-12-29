import { EMPTY, of } from 'rxjs';
import { User } from 'kng2-core';
import { SubscriptionsPage } from './subscriptions.page';
import { SubscriptionsCreatePage } from './subscriptions-create.page';
import { SubscriptionsUpdatePage } from './subscriptions-update.page';

describe('Droits sur les abonnements', () => {
  const calendar = { i18n_weekdays: () => [], firstDeliveryDate: () => new Date() } as any;
  const contract = { id: 'sub_1', customer: '7', shipping: { name: 'Client' }, services: [{ id: 'shipping', fees: 5 }] };

  it('permet la pause et la reprise, mais pas le reset de facturation', async () => {
    const alert = { create: jasmine.createSpy().and.resolveTo({ present: () => Promise.resolve() }) };
    const page = new SubscriptionsPage(null, null, null, null, null, alert as any, calendar, null);
    page.user = new User({ roles: ['geneve::operator'] });
    await page.onPause(contract as any);
    await page.onResume(contract as any);
    expect(alert.create).toHaveBeenCalledTimes(2);
    alert.create.calls.reset();
    await page.onResetBillingCycleWithDate(contract as any);
    expect(alert.create).not.toHaveBeenCalled();
  });

  it('réserve la création avec recherche client à l’admin, même en accès direct', () => {
    const user = new User({ acl: { operator: true, logistic: true } });
    const loader = { getLatestCoreData: () => ({ user, config: { shared: {} } }) };
    const router = { navigate: jasmine.createSpy() };
    const page = new SubscriptionsCreatePage(null, router as any, null, null, null, null, null, calendar, loader as any);
    page.ngOnInit();
    expect(router.navigate).toHaveBeenCalledWith(['/subscriptions']);
    expect(page.isReady).toBeFalse();
    Object.assign(page, { selectedUser: {}, selectedAddress: {}, selectedHub: {}, selectedProduct: {} });
    expect(page.canCreate).toBeFalse();
    page.ngOnDestroy();
  });

  it('édite le contrat sans charger le compte client ni choisir son paiement', () => {
    const loader = { getLatestCoreData: () => ({ user: new User({ roles: ['operator'] }), config: { shared: {} } }) };
    const cart = {
      subscriptionGetOne: () => of({ ...contract, paymentAlias: 'invoice', payment: 'invoice' }),
      subscriptionUpdate: jasmine.createSpy().and.returnValue(EMPTY)
    };
    const users = { get: jasmine.createSpy().and.returnValue(EMPTY) };
    const route = { snapshot: { paramMap: { get: () => 'sub_1' }, queryParamMap: { get: () => '7' } } };
    const page = new SubscriptionsUpdatePage(route as any, null, cart as any, users as any, null, calendar, loader as any, null);
    page.ngOnInit();
    page.onSave();
    expect(users.get).not.toHaveBeenCalled();
    const [id, params] = cart.subscriptionUpdate.calls.mostRecent().args;
    expect(id).toBe('sub_1');
    expect(params.customer).toBe('7');
    expect('payment' in params).toBeFalse();
    expect('paymentAlias' in params).toBeFalse();
    page.ngOnDestroy();
  });

  it('refuse l’édition directe au vendeur sans droit opérateur', () => {
    const user = new User({ shops: [{ urlpath: 'pain', status: true }] });
    const loader = { getLatestCoreData: () => ({ user, config: { shared: {} } }) };
    const router = { navigate: jasmine.createSpy() };
    const page = new SubscriptionsUpdatePage(null, router as any, null, null, null, calendar, loader as any, null);
    page.ngOnInit();
    expect(router.navigate).toHaveBeenCalledWith(['/subscriptions']);
    expect(page.canSave).toBeFalse();
    page.ngOnDestroy();
  });
});
