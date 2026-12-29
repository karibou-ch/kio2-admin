/* eslint-disable @angular-eslint/component-selector */
import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { EngineService, OrderStatus, OrdersCtx } from '../services/engine.service';
import { User, UserService, LoaderService, OrderService, Order, OrderItem, EnumCancelReason, CalendarService } from 'kng2-core';
import { ToastController, PopoverController, ModalController, LoadingController, IonItemSliding } from '@ionic/angular';
import { OrdersItemsPage, OrdersByItemsPage } from './orders-items.page';
import { OrderNotes, OrderNotesResult } from '../order-notes/order-notes.page';
import { Router, ActivatedRoute } from '@angular/router';
import { forkJoin, interval, Observable } from 'rxjs';

export class OrderByItem {
  oid: number;
  email: string;
  customer: any;
  rank: number;
  payment: {
    status: string;
  };
  index: string;
  item: OrderItem;
}

export class PlanningByItem {
  status: string;
  item: string;
  sku: number;
  quantity: number;
}

@Component({
  selector: 'app-orders',
  templateUrl: './orders.page.html',
  styleUrls: ['./orders.page.scss'],
})
export class OrdersCustomerPage implements OnInit, OnDestroy {


  planning = [];
  currentPlanning;

  maxErrors:number;
  format: string;
  formatWeek: string;
  user: User = new User();
  shipping: Date;
  orders: Order[];
  cache: any;
  hasAudio: any;
  isReady: boolean;
  complementsLength: number;
  orderAvg: number;
  orderTotal: number;
  orderBaseAmount = 0;
  displayByItems: boolean;
  hubs: any;
  items: {
    [sku: number]: (OrderByItem[]|any);
  };

  pickerShippingDate: Date;
  searchFilter: string;
  interval$;
  moveOrderOid: number;
  moveOrderWhen: string;
  isMovingOrder = false;

  currentDates: Date[];
  openItems: {
    [when: number]: (PlanningByItem[]|any);
  };

  shippingComplement: {[key: string]: number};

  statusColor = {
    open:{background:"greenyellow",text:"black"},
    closed:{background:"#777",text:"white"}
  }


  constructor(
    public $engine: EngineService,
    public $modal: ModalController,
    public $toast: ToastController,
    public $loader: LoaderService,
    public $loading: LoadingController,
    public $popup: PopoverController,
    public $route: ActivatedRoute,
    public $router: Router,
    public $order: OrderService,
    public $userService: UserService,
    public $cdr: ChangeDetectorRef,
    private $calendar: CalendarService
  ) {
    this.orders = [];
    this.cache = {};
    this.items = {};
    this.hasAudio = {};
    this.currentDates = [];
    this.openItems = {};
    this.shippingComplement = {};
    this.complementsLength = 0;
    this.moveOrderOid = null;
    this.moveOrderWhen = '';

  }

  set pickerShippingString(date: string){
    this.pickerShippingDate = new Date(date);
    this.pickerShippingDate.setHours(0,0,0,0);
  }

  get pickerShippingString(){
    return this.pickerShippingDate.toYYYYMMDD('-');
  }

  get highlightedOrders() {
    const highlighted = this.$engine.availableOrders.map(order => {
      const status = order.closed?'closed':'open'
      return {
        date: order.shipping.when.toYYYYMMDD('-'),
        textColor: this.statusColor[status].text,
        backgroundColor: this.statusColor[status].background,
      }
    });
    // console.log(highlighted[0],this.$engine.availableOrders[0].shipping.when)
    return highlighted;
  }



  get ordersCount() {
    return this.orders.filter(order => !order.shipping.parent).length;
  }

  //
  // get orders by HUB
  get sortedOrders() {
    let orders = [];
    if (!this.searchFilter) {
      orders = this.orders.filter(order => (!this.currentPlanning || this.currentPlanning === order.shipping.priority));
    } else  {
      orders = this.orders.filter(order => {
        const filter = order.oid + ' ' + order.customer.email + ' ' + order.rank + ' ' + order.customer.displayName;
        const planning = (!this.currentPlanning || this.currentPlanning === order.shipping.priority);
        return planning && filter.toLocaleLowerCase().indexOf(this.searchFilter.toLocaleLowerCase()) > -1;
      });
    }
    this.complementsLength = orders.filter(order => order.shipping.parent).length;
    return orders.sort(this.sortOrdersByRankAndComplement.bind(this));
  }


  ngOnDestroy() {
    if (this.interval$) {
      this.interval$.unsubscribe();
    }
  }

  ngOnInit() {

    this.maxErrors = this.$engine.currentConfig.shared.issue.verification;
    this.format = this.$engine.defaultFormat;
    this.formatWeek = this.$engine.defaultWeek;
    this.hubs = {undefined: { prefix: ''}};
    this.user = this.$engine.currentUser;

    //
    // use correct date
    this.initDate();

  }

  ngAfterViewInit(){
    //
    // pooling data every 10 minutes
    this.interval$ = interval(60000 * 10).subscribe(() => {
      this.$engine.findAllOrders();
    });
    this.$engine.status$.subscribe(this.onEngineStatus.bind(this));
    this.$engine.selectedOrders$.subscribe(this.onInitOrders.bind(this));

    this.$engine.findAllOrders();

    //
    // update orders state
    const vendors = this.user.shops.map(shop => shop.urlpath);
    const isAdmin = this.user.isAdmin();
    this.$order.order$.subscribe(order => {
      const idx = this.orders.findIndex(o => o.oid === order.oid);
      if ( idx > -1) {
        //
        // FIXME(acl) : après mise à jour, ce filtre réduit aussi la vue opérateur
        // à ses boutiques. Conserver les lignes de la réponse dès que l’API
        // applique le même contexte de lecture qu’au chargement (VENT-O-PRESENT).
        order.items = order.items.filter(item => isAdmin || (vendors.indexOf(item.vendor) > -1));
        this.orders[idx] = order;
      }
    });


  }


  doRefresh(refresher) {
    // this.events.publish('refresh');
    // setTimeout(() => {
    //   refresher.complete();
    // }, 1000);
    window.location.reload();
  }

  doTogglePlanning(plan) {
    if (this.currentPlanning === plan) {
      return this.currentPlanning = undefined;
    }
    this.currentPlanning = plan;
  }

  async emailVendors() {
    // inform all shops: 'shops'||false
    // ✅ MIGRATION: Utiliser timezone Hub au lieu de hardcoded UTC
    const hub = this.$engine.currentConfig.shared.hub;
    const shippingHub = this.$calendar.toHubTime(this.shipping, hub);

    // Heure d'envoi des emails (8h timezone Hub)
    shippingHub.setHours(8, 0, 0, 0);

    const loading = await this.$loading.create({
      cssClass: '',
      message: 'Please wait...'
    });
    await loading.present();

    this.$order.informShopToOrders('shops', shippingHub).subscribe(
      async (result) => {
        await loading.dismiss().catch(() => undefined);
        this.onDone('Mail envoyé à '+ Object.keys(result).length +' destinataire(s)');
      },
      async err => {
        await loading.dismiss().catch(() => undefined);
        this.onDone(err.error);
      }
    );
  }

  emailCustomers() {

  }

  //
  // group by items,
  // - sku, title,
  // - progress/length (validated customers)
  // - status (not)
  //
  getOrderByItems() {
    const keys = Object.keys(this.items);
    return keys.map(sku => this.items[sku])
          .filter(item => !this.cache.searchFilter || item.title.toLocaleLowerCase().indexOf(this.cache.searchFilter) > -1)
          .sort((a, b) => b.quantity - a.quantity);
  }

  sortedItem(order: Order) {
    return order.items.sort((a, b) => {
        const catCmp = a.category.localeCompare(b.category);
        if (catCmp !== 0) {
          return catCmp;
        }
        return a.vendor.localeCompare(b.vendor);
    });
  }

  getOrdersComplement(order) {
    return this.shippingComplement[order.oid] || 0;
  }

  getOrdersCountByDate(when: Date) {
    // ✅ CORRECTION: Utiliser toYYYYMMDD comme clé (cohérent avec mapItemsPlanning)
    const dayKey = when.toYYYYMMDD('-');
    return this.openItems[dayKey]?.count || 0;
  }

  getOrdersByDate(when: Date) {
    // ✅ CORRECTION: Utiliser toYYYYMMDD comme clé
    const dayKey = when.toYYYYMMDD('-');
    return this.openItems[dayKey] || [];
  }

  //
  // FIXME use localOrders
  getOrdersLength() {

  }

  getUniqueOrders(){
    return (this.orders).filter(order => !order.shipping.parent);
  }

  private getOrderHubId(order: Order) {
    const hub = order && order.hub;
    return hub && (hub['_id'] || hub['id'] || hub);
  }

  private indexHub(hub) {
    if (!hub || !hub.id || this.hubs[hub.id]) {
      return;
    }
    this.hubs[hub.id] = hub;
    this.hubs[hub.id].prefix = hub.name[0].toUpperCase();
  }

  getOrderRank(order: Order) {
    const hub = this.hubs[this.getOrderHubId(order)];
    const prefix = hub?.prefix || '';
    return prefix + order.rank;
  }

  /**
   * ✅ MIGRATION: Déléguer initDate vers EngineService migré
   * Plus besoin de logique custom, EngineService utilise CalendarService
   */
  initDate() {
    const queryWhen = new Date(+this.$route.snapshot.queryParams['when']);

    // ✅ Si pas de date en query param, utiliser la date par défaut de engine.service
    if (isNaN(queryWhen.getTime())) {
      this.$engine.initDate(); // Initialise avec CalendarService
      this.pickerShippingDate = this.$engine.currentShippingDate;
      return;
    }

    // ✅ Si date en query param, l'utiliser sans muter currentShippingDate
    this.pickerShippingDate = queryWhen;
    this.$engine.currentShippingDate = queryWhen;
  }

  /**
   * Calcule le temps restant (en heures) avant la limite de facturation
   * La limite est de 7 jours (168h) depuis la création de la commande
   * @param order - La commande
   * @returns Nombre d'heures restantes (négatif si dépassé)
   */
  getOrderTimeLimit(order: Order): number {
    const BILLING_LIMIT_HOURS = 7 * 24; // 168 heures = 7 jours
    const now = (order.shipping.when).getTime();
    const created = new Date(order.created);
    const elapsedMs = now - created.getTime();
    const elapsedHours = elapsedMs / (1000 * 60 * 60);
    const remainingHours = BILLING_LIMIT_HOURS - elapsedHours;
    return Math.round(remainingHours);
  }

  isAudio(order){
    return !!this.hasAudio[order.oid];
  }

  isDeposit(order) {
    // undefined test is for Bretzel
    return order.shipping.deposit || (order.shipping.deposit == undefined);
  }

  isOrderCapturable(order: Order) {
    // admin test should be outside
    // console.log('isOrderCapturable',order.payment.status,order.fulfillments.status)
    return (['voided',  'paid', 'partially_refunded', 'manually_refunded', 'invoice'].indexOf(order.payment.status) === -1) &&
           (order.fulfillments.status === 'fulfilled');
  }

  isOrderCancelable(order: Order) {
    // admin test should be outside
    return (['pending', 'authorized','prepaid'].indexOf(order.payment.status) >-1);
  }

  isOrderSelected(order: Order) {

  }

  isPaid(order: Order) {
    return (['paid','invoice', 'partially_refunded', 'manually_refunded'].indexOf(order.payment.status) > -1);
  }

  isFulfilled(order: Order) {
    if (!order) {
      return false;
    }
    if (this.cache[order.oid] === undefined) {
      this.cache[order.oid] = (order.getProgress());
    }
    return this.cache[order.oid] >= 99.9;
  }

  mapOrderByItems() {
    this.items = {};
    const orders = this.orders || [];

    //
    // group orders by items
    orders.forEach(order => {
      order.items.forEach(item => {
        //
        // initial Grouped Item
        if (!this.items[item.sku]) {
          this.items[item.sku] = {};
          this.items[item.sku].sku = item.sku;
          this.items[item.sku].title = item.title;
          this.items[item.sku].quantity = 0;
          this.items[item.sku].amount = 0;
          this.items[item.sku].progress = 0;
          this.items[item.sku].done = false;
          this.items[item.sku].vendor = item.vendor;
          this.items[item.sku].customers = [];
        }
        this.items[item.sku].amount += item.finalprice;
        this.items[item.sku].quantity += item.quantity;
        //
        //
        this.items[item.sku].customers.push({
          oid: order.oid,
          email: order.customer.email,
          customer: order.customer,
          payment: {
            status: order.payment.status
          },
          rank: order.rank,
          item
        } as OrderByItem);
      });
    });
    //
    // for each items, count progress of validated
    Object.keys(this.items).forEach(sku => {
      this.items[sku].progress = this.items[sku].customers.reduce((count, customer: OrderByItem) => {
        return customer.item.fulfillment.status == 'fulfilled' ? (count + 1) : count;
      }, 0);
    });

  }


  mapItemsPlanning() {
    this.openItems = {};
    const ordersMap = this.$engine.getAllOrdersByDate();
    // ✅ CORRECTION: Les clés sont maintenant des strings "YYYY-MM-DD"
    this.currentDates = Array.from(ordersMap.keys()).map(dayStr => new Date(dayStr + 'T12:00:00'));

    //
    // sort planing
    this.currentDates = this.currentDates.sort((a,b) => a.getTime() - b.getTime());

    //
    // group items by date - ✅ CORRECTION: utiliser toYYYYMMDD() comme clé
    this.currentDates.forEach(when => {
      const dayKey = when.toYYYYMMDD('-');
      if (!this.openItems[dayKey]) {
        this.openItems[dayKey] = [];
        this.openItems[dayKey].count = ordersMap.get(dayKey).length;
      }

      ordersMap.get(dayKey).forEach(order => {
        //
        // create the list for that time
        order.items.forEach(item => {
          const elem = this.openItems[dayKey].find( $i => $i.sku === item.sku && $i.status === item.fulfillment.status);
          if(elem) {
            elem.quantity += item.quantity;
          } else {
            this.openItems[dayKey].push({
              status: item.fulfillment.status ,
              issue: item.fulfillment.issue ,
              title: item.title,
              sku: item.sku,
              quantity: item.quantity
            });
          }
        });
        //
        // order the list by title
        this.openItems[dayKey] = this.openItems[dayKey].sort((a, b) => {
          if (a.title > b.title) {
            return 1;
          }
          if (b.title > a.title) {
              return -1;
          }
          return 0;
        });
      });
    });
  }

  onDone(msg) {
    this.$toast.create({
      message: msg,
      duration: 3000,
      color: 'dark'
    }).then(alert => alert.present());

  }

  orderCapture(order: Order) {
    this.$order.capture(order).subscribe(
      (ok) => {
        Object.assign(order, ok);
        this.onDone('Commande payée');
      },
      error => {
        this.onDone(error.error);
      }
    );

  }

  orderCancel(order: Order) {
    if (confirm('SUPPRIMER LA COMMANDE???')) {
      this.$order.cancelWithReason(order, EnumCancelReason.customer).subscribe(
        (ok) => {
          const idx = this.orders.findIndex(o => o.oid === ok.oid);
          this.orders.splice(idx, 1);
          this.onInitOrders({orders:this.orders, when: this.shipping} as OrdersCtx);
          this.onDone('Commande annulée');
        },
        error => {
          this.onDone(error.error);
        }
      );
    }
  }

  isMoveOrderOpen(order: Order) {
    return this.moveOrderOid === order.oid;
  }

  async doEditOrderNotes(order: Order, sliding?: IonItemSliding) {
    if (sliding) {
      sliding.close();
    }
    const pop = await this.$popup.create({
      component: OrderNotes,
      translucent: false,
      cssClass: 'customer-contact-popover',
      componentProps: {
        order,
        fields: ['shipping.note', 'shipping.privateNote', 'billNote']
      }
    });
    const closed = pop.onDidDismiss();
    await pop.present();
    const result = await closed;
    const data = result.data as OrderNotesResult;
    if (!data) {
      return;
    }
    const jobs: Observable<any>[] = [];
    const shipping: { note?: string, privateNote?: string } = {};
    if (data.note !== undefined) {
      shipping.note = data.note;
    }
    if (data.privateNote !== undefined) {
      shipping.privateNote = data.privateNote;
      if (this.user.isAdmin()) {
        jobs.push(this.$userService.updateAttribute(order.customer.id, 'plan-note', data.privateNote));
      }
    }
    if (shipping.note !== undefined || shipping.privateNote !== undefined) {
      jobs.push(this.$order.updateShippingNote(order, shipping));
    }
    if (data.billNote !== undefined) {
      jobs.push(this.$order.updateBillNote(order, data.billNote));
    }
    if (!jobs.length) {
      return;
    }
    forkJoin(jobs).subscribe(() => {
      if (data.note !== undefined) {
        order.shipping.note = data.note;
      }
      if (data.privateNote !== undefined) {
        order.shipping.privateNote = data.privateNote;
      }
      if (data.billNote !== undefined) {
        order.customer.billNote = data.billNote;
      }
      this.onDone('Notes enregistrées');
    }, error => {
      this.$toast.create({
        message: error.error || error.message,
        duration: 5000,
        color: 'danger',
        position: 'bottom'
      }).then(alert => alert.present());
    });
  }

  openMoveOrder(order: Order, sliding?: IonItemSliding) {
    this.moveOrderOid = order.oid;
    this.moveOrderWhen = order.shipping.when.toYYYYMMDD('-');
    if (sliding) {
      sliding.close();
    }
  }

  cancelMoveOrder(sliding?: IonItemSliding) {
    this.moveOrderOid = null;
    this.moveOrderWhen = '';
    if (sliding) {
      sliding.close();
    }
  }

  submitMoveOrder(order: Order, sliding?: IonItemSliding) {
    if (!this.moveOrderWhen) {
      return this.onDone('Choisissez une date');
    }
    this.isMovingOrder = true;
    this.$order.move(order, this.moveOrderWhen).subscribe(
      ok => {
        this.isMovingOrder = false;
        this.cancelMoveOrder(sliding);

        const movedDay = ok.shipping.when.toYYYYMMDD('-');
        const currentDay = this.shipping.toYYYYMMDD('-');

        if (movedDay !== currentDay) {
          this.orders = this.orders.filter(elem => elem.oid !== ok.oid);
        } else {
          const idx = this.orders.findIndex(elem => elem.oid === ok.oid);
          if (idx > -1) {
            this.orders[idx] = ok;
          }
        }

        this.onInitOrders({ orders: this.orders, when: this.shipping } as OrdersCtx);
        this.onDone('Commande déplacée');
      },
      error => {
        this.isMovingOrder = false;
        this.onDone(error.error);
      }
    );
  }

  orderShippingFees(order) {
    this.$order.updateShippingPrice(order, order.payment.fees.shipping).subscribe(
      (ok) => {
        this.onDone('Livraison modifiée');
      },
      error => {
        this.onDone(error.error);
      }
    );
  }

  openByItem(item: any) {
    // this.navCtrl.push('ItemOrderPage', {
    //   item,
    //   shipping: this.shipping,
    //   user: this.user
    // });

    const params = {
      item: (item),
      shipping: this.shipping
    }
    this.$modal.create({
      component: OrdersByItemsPage,
      componentProps: params
    }).then(alert => alert.present());

  }

  openByOrder(order) {
    const params = {
      orders: [order],
      shipping: this.shipping
    }
    this.$modal.create({
      component: OrdersItemsPage,
      componentProps: params
    }).then(alert => alert.present());
  }


  /**
   * ✅ MIGRATION: Callback depuis CalendarPage via (didDismiss)
   * Reçoit [Date, boolean] depuis CalendarPage.onSelectDay() ou onClose()
   */
  onCalendarDismiss(event: any) {
    // CalendarPage retourne [Date, boolean] via dismiss
    if (!event || !event.detail || !event.detail.data) {
      return;
    }

    const [selectedDate, isOpen] = event.detail.data;
    if (!selectedDate) {
      return;
    }

    // Mettre à jour pickerShippingDate pour l'affichage
    this.pickerShippingDate = selectedDate;

    // Appeler la logique existante
    this.onDatePickerFromCalendar(selectedDate);
  }

  /**
   * ✅ SOLUTION B: Respecter la sélection utilisateur
   *
   * Comportement:
   * - Date par défaut = premier jour avec commandes (via findAllOrders)
   * - Sélection utilisateur → poussée dans l'URL comme ancre (?when=timestamp)
   * - Si pas de commandes pour la date → affiche liste vide (pas de redirection)
   */
  onDatePickerFromCalendar(selectedDate: Date) {
    this.pickerShippingDate = selectedDate;
    this.$engine.currentShippingDate = selectedDate;

    const orders = this.$engine.getOrdersByDay(selectedDate);

    // Ancre URL pour la date sélectionnée
    this.$router.navigate([], { queryParams: { when: selectedDate.getTime() }});

    this.onInitOrders({
      orders: orders,  // [] si pas de commandes
      when: selectedDate
    } as OrdersCtx);
  }


  onEngineStatus(status: OrderStatus) {
    this.isReady = !status.running;

    //
    // load Hubs
    this.indexHub(this.$engine.currentConfig.shared.hub);
    (this.$engine.currentConfig.shared.hubs || []).forEach(hub => this.indexHub(hub));

    this.user = this.$engine.currentUser;
    if (this.user.isAdmin()) {
      // change the average
      this.orderBaseAmount = 0;
    }

  }

  onInitOrders(ctx: OrdersCtx) {
    this.items = {};
    this.orders = ctx.orders.sort(this.sortOrdersByRank);


    this.mapOrderByItems();
    this.mapItemsPlanning();

    //
    // map child orders that have parent complement
    this.shippingComplement = {};
    this.orders.forEach(order => {
      this.hasAudio[order.oid] = order.items.some(item => item.audio);

      if(order.shipping.parent) {
        const parent = this.orders.find(o => o.oid == order.shipping.parent);
        this.shippingComplement[order.oid] = (parent)? parent.rank : 0;
      }

      if (order.shipping.priority &&
        this.planning.indexOf(order.shipping.priority) == -1) {
        this.planning.push(order.shipping.priority);
        this.planning = this.planning.sort();
      }


    });

    //
    // use shipping day from
    // force current shipping day
    this.shipping = ctx.when;

    // ✅ SOLUTION B: Toujours synchroniser pickerShippingDate avec ctx.when
    // Garantit que le picker affiche la même date que les commandes
    this.pickerShippingDate = ctx.when;

    // AVG
    this.orderTotal = this.orders.reduce((sum, order, i) => {
      return order.getSubTotal({ withoutCharge: true }) + sum + this.orderBaseAmount;
    }, 0);
    this.orderAvg = this.ordersCount ? (this.orderTotal / this.ordersCount) : 0;

    this.$cdr.detectChanges();
  }

  onSearchInput($event) {
    this.cache.searchFilter = ($event.target.value || '').toLocaleLowerCase();
  }

  onSearchCancel($event) {
    this.searchFilter = null;
  }

  //
  // sort by (parent)->rank,
  sortOrdersByRankAndComplement(o1, o2) {
    // get source rank
    const rank1 = this.shippingComplement[o1.oid] || o1.rank;
    const rank2 = this.shippingComplement[o2.oid] || o2.rank;
    const sorted = (rank1 - rank2);
    if(!sorted) {
      return o1.shipping.name.localeCompare(o2.shipping.name);
    }
    return sorted;
  }

  sortOrdersByRank(o1, o2) {
    return o1.rank - o2.rank;
  }

  sortOrdersByPosition(o1, o2) {
    // TODO checking type of postalCode is always a number
    // console.log('sort',(o1.shipping.position*10+o1.rank),(o2.shipping.position*10+o2.rank))
    const delta = ((o1.shipping.position | 0)) - ((o2.shipping.position | 0));
    if (delta === 0) {
      return o1.rank - o2.rank;
    }
    return delta;
  }



  updateBag(order, count) {
    this.$order.updateBagsCount(order, count).subscribe(ok => {
          this.onDone('Nombre sac enregistré');
    }, (error) => this.onDone(error.error));
  }

  validateAll(order) {

  }

}

@Component({
  selector: 'kio-orders-planning',
  templateUrl: 'orders-planning.html',
  styleUrls: ['./orders.page.scss']
})
export class OrdersPlanningPage extends OrdersCustomerPage {
  displayOnlyFailure: boolean;

  doOpenOrders($event, date) {
    this.$router.navigate(['/orders'], { queryParams: { when: (date.getTime()) }});
  }
}
