import { Component, OnInit, OnDestroy } from '@angular/core';
import { ToastController, ModalController, PopoverController } from '@ionic/angular';
import { Config, EnumFulfillments, Order, OrderItem, OrderService, User, Shop, HubService, CalendarService } from 'kng2-core';
import { EngineService, OrderStatus, OrdersCtx } from '../services/engine.service';
import { OrdersItemsPage } from './orders-items.page';
import { CalendarPage } from '../calendar/calendar.page';
import { ActivatedRoute, Router } from '@angular/router';
import { interval } from 'rxjs';


@Component({
  selector: 'kio-orders-collect',
  templateUrl: 'orders-collect.page.html',
  styleUrls: ['./orders.page.scss'],
})
export class OrdersCollectPage  implements OnInit, OnDestroy {

  config: Config;
  hubs: any[];
  hubsVendors: any;
  currentHub: any;
  orders: Order[];
  shipping: Date;
  toggleDisplay = false;
  vendors = {
    list: []
  };

  isReady: boolean;
  user: User;
  pickerShippingDate: Date;
  format: string;
  searchFilter: string;
  toCollect: boolean;
  interval$;


  statusColor = {
    open:{background:"greenyellow",text:"black"},
    closed:{background:"#777",text:"white"}
  }

  private readonly notePreviewLimit = 120;


  constructor(
    public $engine: EngineService,
    private $modal: ModalController,
    private $hub: HubService,
    private $order: OrderService,
    private $popup: PopoverController,
    private $route: ActivatedRoute,
    private $router: Router,
    private $toast: ToastController,
    private $calendar: CalendarService
  ) {
    this.vendors.list = [];
    this.shipping = this.$engine.currentShippingDate;

    this.user = this.$engine.currentUser;
    this.config = this.$engine.currentConfig;
    this.hubs = (this.config.shared.hubs || []).slice();
    this.orders = [];
    this.hubsVendors = {};
  }

  private initHubsAndOrders() {
    //
    // Manage HUB selections
    // back compatibility with K.v2
    if (this.hubs.length) {
      this.hubs.forEach(hub => {
        hub.orders = 0;
        hub.vendorsCount = 0;
        hub.selected = false;
      });
      //
      // if you are associed to one HUB
      this.currentHub = this.hubs[0];
      if (this.user.hubs && this.user.hubs.length === 1) {
        this.currentHub = this.hubs.find(hub => hub.slug === this.user.hubs[0]) || this.currentHub;
      }
      this.selectHub(this.currentHub);
    }

    //
    // get vendors by HUB
    this.$hub.list().subscribe(hubs => {
      hubs.forEach(hub => this.hubsVendors[hub.name]=hub.vendors);
    });

    //
    // keep orders sync
    this.$order.order$.subscribe(order => {
      const idx = this.orders.findIndex(o => o.oid === order.oid);
      if( idx > -1) {
        this.orders[idx] = order;
        const time = Date.now();
        //
        // for each update, we have to recreate the index
        this.vendors = {list: []};
        this.orders.forEach(this.orderToVendor.bind(this));
        console.log('index created in', ( Date.now() - time) , 'ms');
      }
    });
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



  ngOnDestroy() {
    if (this.interval$) {
      this.interval$.unsubscribe();
    }
  }

  ngOnInit() {
    if (!this.$engine.isLogistic) {
      this.$router.navigate(['/home']);
      return;
    }
    this.initHubsAndOrders();
    this.initDate();
    this.format = this.$engine.defaultFormat;
    this.pickerShippingDate = this.$engine.currentShippingDate;
    this.$engine.status$.subscribe(this.onEngineStatus.bind(this));
    this.$engine.selectedOrders$.subscribe(this.onInitOrders.bind(this));
    this.$engine.findAllOrders();

    //
    // pooling data every 10 minutes
    this.interval$ = interval(60000 * 10).subscribe(() => {
      this.$engine.findAllOrders();
    });
  }

  deepcopy(order: Order) {
    const copy = JSON.stringify(order);
    return new Order(JSON.parse(copy));
  }

  /**
   * ✅ MIGRATION: Déléguer vers EngineService qui utilise CalendarService
   * Utilise la date par défaut de engine.service lors de l'init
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


  private orderToVendor(order) {
    //
    // select visible HUB
    // FIXME: this is not a good solution, needs to update specs
    // if (this.currentHub && this.currentHub.id !== order.hub) {
    //   return;
    // }
    order.items.forEach((item: OrderItem) => {
      //
      // init item for this vendor
      // console.log('orderToVendor', item.vendor,order.vendors);
      if (!this.vendors[item.vendor]) {
        const vendor = order.vendors.find(v => v.slug === item.vendor);
        const collected = vendor.collected;
        const address = vendor.address.split('tel:');
        this.vendors[item.vendor] = {};
        this.vendors[item.vendor]._id = vendor.ref;
        this.vendors[item.vendor].address = address[0];
        this.vendors[item.vendor].geo = vendor.geo;
        this.vendors[item.vendor].phone = (address.length > 1) ? address[1] : null;
        this.vendors[item.vendor].shipping = order.shipping;
        this.vendors[item.vendor].hubs = [order.hub];
        this.vendors[item.vendor].items = [];
        this.vendors[item.vendor].notes = [];
        this.vendors[item.vendor].oids = [];
        this.vendors[item.vendor].complements = [];
        this.vendors[item.vendor].collected = collected;
        this.vendors[item.vendor].collected_timestamp = vendor.collected_timestamp? new Date(vendor.collected_timestamp):vendor.collected_timestamp;
        this.vendors.list.push(item.vendor);
      }

      // add hub to this vendor
      if(this.vendors[item.vendor].hubs.indexOf(order.hub) == -1){
        this.vendors[item.vendor].hubs.push(order.hub);
      }


      // add item to this vendor
      this.vendors[item.vendor].items.push(item);
      if ((item.note || '').trim()) {
        this.vendors[item.vendor].notes.push({
          oid: order.oid,
          rank: order.rank,
          customer: order.customer?.displayName || '',
          title: item.title,
          quantity: item.quantity,
          note: item.note.trim(),
        });
      }
      //
      // filter unique ranks

      if(order.shipping.parent && this.vendors[item.vendor].complements.indexOf(order.oid) === -1){
        this.vendors[item.vendor].complements.push((order.oid));
      }
      if (this.vendors[item.vendor].oids.indexOf(order.oid) === -1){
        this.vendors[item.vendor].oids.push((order.oid));
      }
    });
  }

  private orderItemsByVendorAndHub(vendor) {
    this.currentHub = this.hubs.find(hub => hub.selected) || {};
    //
    // FIXME removed hub filter
    // --> this.orders.filter(order =>  !this.currentHub || order.hub === this.currentHub.id)
    return this.orders.map(order => {
      const o = new Order(order);
      o.items = order.items.filter((item) => item.vendor === vendor);
      return o;
    }).filter(o => o.items.length).sort((a,b) => {
      return a.rank - b.rank;
    });
  }

  doRefresh(refresher) {
    this.$engine.refresh();

    setTimeout(() => {
      refresher.target.complete();
    }, 2000);
  }

  doToast(msg, error?) {
    this.$toast.create({
      message: msg,
      duration: 3000,
      color: (error ? 'danger' : 'dark')
    }).then(alert => alert.present());
  }


  filterByDisplay(order) {
    if (!this.toggleDisplay) {
      return true;
    }
    return (order.items.filter(i => i.fulfillment.status !== EnumFulfillments[EnumFulfillments.fulfilled]).length) > 0;
  }

  getShopPhone(vendor: string) {
    return this.vendors[vendor].phone;
  }


  //
  // count items validated vs total items
  getFulfilled(vendor: string): number {
    return this.vendors[vendor].items.reduce((count, item) => {
      return (item.fulfillment.status === EnumFulfillments[EnumFulfillments.fulfilled]) ? (count + 1) : count;
    }, 0);
  }

  getVendorOids(vendor: string) {
    return this.vendors[vendor].oids;
  }

  getVendorComplements(vendor: string) {
    return this.vendors[vendor].complements;
  }


  getAmount(vendor: string): number {
    // this.vendors[vendor].items.forEach((item,i) => {
    //   if(vendor==='boulangerie-leonhard-bretzel') console.log(i+1 ,'----',vendor,item.finalprice,item.fulfillment.status);
    // });
    return this.vendors[vendor].items.reduce((amount, item) =>
      (item.fulfillment.status !== 'failure') ? (amount + item.finalprice) : amount
    , 0).toFixed(2);
  }

  getVendorNotes(vendor: string) {
    return this.vendors[vendor]?.notes || [];
  }

  hasVendorNotes(vendor: string): boolean {
    return this.getVendorNotes(vendor).length > 0;
  }

  formatVendorNote(note: string): string {
    if (!note) {
      return '';
    }
    const out = note.trim().replace(/\s+/g, ' ');
    if (out.length <= this.notePreviewLimit) {
      return out;
    }
    return out.slice(0, this.notePreviewLimit) + '...';
  }

  getVendors() {
    const collected = this.vendors.list.every(slug => !!this.vendors[slug].collected_timestamp);
    const sortByCollect =(a,b) => {
      if(collected){
        return this.vendors[a].collected_timestamp.getTime() - this.vendors[b].collected_timestamp.getTime();
      }
      return a.localeCompare(b);
    };

    if (!this.searchFilter) {
      return this.vendors.list.sort(sortByCollect);
    }
    const search = this.searchFilter.toLocaleLowerCase();
    return this.vendors.list.filter(vendor => {
      return vendor.indexOf(search) > -1;
    }).sort(sortByCollect);
  }

  isFulfilled(vendor: string): boolean {
    return this.vendors[vendor].items.find(i => i.fulfillment.status !== EnumFulfillments[EnumFulfillments.fulfilled]);
  }


  //
  // check if current vendor is already collected
  isCollected(vendor: string): boolean {
    return this.vendors[vendor].collected;
  }

  isActiveHub(vendor: string): boolean {
    const name = (this.currentHub && this.currentHub.name);
    const hubVendors = this.hubsVendors[name] || [];
    if (!Array.isArray(hubVendors)) {
      return false;
    }
    const vendorId = this.getEntityId(this.vendors[vendor] && this.vendors[vendor]._id);
    return hubVendors.map(this.getEntityId).indexOf(vendorId) > -1;
  }

  private getEntityId(entity: any): string {
    if (!entity) {
      return '';
    }
    const value = entity._id || entity.id || entity;
    return value.toString ? value.toString() : String(value);
  }

  private getOrderHubId(order: Order): string {
    return this.getEntityId(order && order.hub);
  }

  private selectHub(hub) {
    if (!hub || !this.hubs.length) {
      this.currentHub = {};
      return;
    }

    this.hubs.forEach(h => h.selected = false);
    this.currentHub = this.hubs.find(h => this.getEntityId(h.id) === this.getEntityId(hub.id)) || hub;
    this.currentHub.selected = true;
  }

  private selectDefaultHubAfterLoad() {
    if (!this.hubs.length) {
      return;
    }

    const selectedHub = this.hubs.find(hub => hub.selected);
    if (this.user.hubs && this.user.hubs.length === 1 && selectedHub) {
      this.currentHub = selectedHub;
      return;
    }

    if (selectedHub && selectedHub.orders) {
      this.currentHub = selectedHub;
      return;
    }

    const defaultHub = this.hubs
      .filter(hub => hub.orders > 0)
      .sort((a, b) => (b.vendorsCount || 0) - (a.vendorsCount || 0) || (b.orders || 0) - (a.orders || 0))[0];

    this.selectHub(defaultHub || selectedHub || this.hubs[0]);
  }


  //
  // groupd by vendors to prepare collect
  onInitOrders(ctx: OrdersCtx) {
    this.orders = ctx.orders.map(order => this.deepcopy(order));
    this.shipping = ctx.when;
    this.isReady = true;
    this.vendors = {list: []};

    // ✅ SOLUTION B: Toujours synchroniser pickerShippingDate avec ctx.when
    this.pickerShippingDate = ctx.when;

    //
    // init orders count
    const vendorsByHub = {};
    this.hubs.forEach(hub => {
      hub.orders = 0;
      hub.vendorsCount = 0;
    });
    this.orders.forEach(order => {
      if (this.hubs.length) {
        const hub = this.hubs.find(h => this.getOrderHubId(order) === this.getEntityId(h.id));
        if (hub) {
          hub.orders ++;
          const hubId = this.getEntityId(hub.id);
          vendorsByHub[hubId] = vendorsByHub[hubId] || {};
          (order.items || []).forEach(item => vendorsByHub[hubId][item.vendor] = true);
        }
      }
      this.orderToVendor(order);
    });
    this.hubs.forEach(hub => {
      const vendors = vendorsByHub[this.getEntityId(hub.id)] || {};
      hub.vendorsCount = Object.keys(vendors).length;
    });
    this.selectDefaultHubAfterLoad();
  }

  onEngineStatus(status: OrderStatus) {
    this.isReady = !status.running;
  }

  onSearchInput($event) {
  }

  onSearchCancel($event) {
    this.searchFilter = null;
  }

  openPhone(vendor) {
    const link = 'tel:' + this.getShopPhone(vendor);
    window.location.href = link;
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

    // ✅ Déléguer à onDatePickerFromCalendar qui gère pickerShippingDate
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


  openVendorItems(vendor: string) {
    const params = {
      orders: this.orderItemsByVendorAndHub(vendor),
      shipping: this.shipping,
      defaultSmall: true,
      vendor: (vendor)
    };

    this.$modal.create({
      component: OrdersItemsPage,
      componentProps: params
    }).then(alert => alert.present());
  }

  setCurrentHub(hub) {
    this.selectHub(hub);
    this.vendors = {
      list: []
    };
    this.orders.forEach(order => {
      this.orderToVendor(order);
    });
  }

  setCollected(slug) {
    this.orders.forEach(order => {
          order.vendors.forEach(vendor => {
            if (vendor.slug === slug) {vendor.collected = true; }
          });
    });
    this.vendors[slug].collected = true;
  }


  //
  //
  selectOrderByShop = function(shop) {
    // if(!shop){
    //   $scope.selected.items=[];
    //   $scope.selected.shop=false;
    //   return;
    // }
    // $scope.selected.items=$scope.shops[shop];
    // $scope.selected.shop=shop;
  };


  toggleCollect($event) {
    this.toCollect = !this.toCollect;
  }


  /**
   * ✅ MIGRATION: Utiliser configuration hub pour heure collecte
   * Au lieu de hardcoded 22h, utiliser hub.timelimitH du hub sélectionné
   */
  updateCollect(vendor) {
    const when = this.vendors[vendor].shipping.when;
    this.currentHub = this.hubs.find(hub => hub.selected) || {};

    // ✅ Utiliser configuration du hub au lieu de hardcoded
    const collectHour = this.currentHub?.timelimitH || 22; // Fallback 22h si pas de config
    when.setHours(collectHour, 0, 0, 0);

    this.$order.updateCollect(vendor, true, when)
      .subscribe(orders => {
        if(orders.length) {
          this.doToast('Collecte enregistrée');
          this.setCollected(vendor);
        } else {
          this.doToast('Collecte n\'a pas pu être enregistrée', true);
        }
      }, error => this.doToast(error.error));
  }



}
