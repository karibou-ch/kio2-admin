import { Component, OnInit } from '@angular/core';
import { OrderService, Order, Config, User } from 'kng2-core';
import { EngineService } from '../services/engine.service';
import { AlertController, PopoverController, ToastController, IonItemSliding } from '@ionic/angular';
import { OrderNotes, OrderNotesResult } from '../order-notes/order-notes.page';

@Component({
  selector: 'app-invoice',
  templateUrl: './invoice.page.html',
  styleUrls: ['./invoice.page.scss'],
})
export class InvoicePage implements OnInit {

  hubs: any[];
  hubsRank: any;
  currentHub: any;
  orders: Order[];
  user: User;
  config: Config;
  isReady: boolean;
  displayOnlyPaid = false;

  constructor(
    private $alert: AlertController,
    private $engine: EngineService,
    private $popup: PopoverController,
    public $toast: ToastController,
    private $order: OrderService,
  ) {
    this.orders = [];

    this.user = this.$engine.currentUser;
    this.config = this.$engine.currentConfig;

    //
    // Manage HUB selections
    // back compatibility with K.v2
    this.hubsRank = {undefined: { prefix: ''}};
    this.hubs = (this.config.shared.hubs || []).slice();
    if (this.hubs.length) {
      this.hubs.forEach(hub => {
        hub.orders = 0;
        this.hubsRank[hub.id] = hub;
        this.hubsRank[hub.id].prefix = hub.name[0].toUpperCase();
      });
      //
      // if you are associed to one HUB
      this.currentHub = this.hubs[0];
      if (this.user.hubs && this.user.hubs.length === 1) {
        this.currentHub = this.hubs.find(hub => hub.slug === this.user.hubs[0]) || this.currentHub;
      }
      this.currentHub.selected = true;

    }

  }

  get ordersAll(){
    return (this.orders);
  }

  ngOnInit() {
    this.doLoadInvoices();
  }


  doRefresh(refresher) {
    //
    // use Observer to complete refresher
    setTimeout(() => {
      window.location.reload();
      refresher.target.complete();
    }, 500);
  }

  doToggleInvoicesStatus() {
    this.displayOnlyPaid = ! this.displayOnlyPaid;
    this.doLoadInvoices();
  }

  doLoadInvoices(){
    this.orders = [];
    if (!this.user.isAdmin()) {
      this.isReady = true;
      return;
    }
    const optionsInvoice = {
      fulfillments: 'fulfilled',
      payment: (this.displayOnlyPaid?'invoice_paid':'invoice'),
      closed:false
    };

    this.$order.findAllOrders(optionsInvoice).subscribe((orders) => {
      this.orders = this.orders.concat(orders as Order[]).sort((a,b)=>{
        return a.customer.email.localeCompare(b.customer.email);
      });
      this.isReady = true;
    });

  }

  doDisplayPhone(order) {
    const phone = this.getPhoneNumber(order);
    this.$alert.create({
      header: 'Numéro de téléphone',
      subHeader: order.customer.displayName,
      message: 'Appeler <a href="tel:' + phone + '">' + phone + '</a>',
    }).then(alert => alert.present());
  }

  doDisplayMail(order) {
    this.$alert.create({
      header: 'Mail de la commande',
      subHeader: order.customer.displayName,
      message: 'Contacter <a href="mailto:' + order.customer.email + '">' + order.customer.email + '</a>',
    }).then(alert => alert.present());
  }

  async doEditBillNote(order: Order, sliding?: IonItemSliding) {
    if (sliding) {
      sliding.close();
    }
    const pop = await this.$popup.create({
      component: OrderNotes,
      translucent: false,
      cssClass: 'customer-contact-popover',
      componentProps: {
        order,
        fields: ['billNote']
      }
    });
    const closed = pop.onDidDismiss();
    await pop.present();
    const data = (await closed).data as OrderNotesResult;
    if (!data || data.billNote === undefined) {
      return;
    }
    this.$order.updateBillNote(order, data.billNote).subscribe(() => {
      order.customer.billNote = data.billNote;
      this.onDone('Note facture enregistrée');
    }, error => {
      this.onDone(error.error || error.message);
    });
  }

  getOrderRank(order: Order) {
    const prefix = this.hubsRank[order.hub].prefix;
    return prefix + order.rank;
  }


  getPhoneNumber(order: Order) {
    if (!order || !order.customer.phone) {
      return false;
    }
    return order.customer.phone;
  }

  getTotal(order: Order) {
    return order.getTotalPrice();
  }

  getSubTotal(order: Order) {
    return order.getSubTotal();
  }


  isDeposit(order) {
    // undefined test is for Bretzel
    return order.shipping.deposit || (order.shipping.deposit == undefined);
  }


  orderInvoiceCapture(order: Order) {
    if (!this.user.isAdmin()) return;
    this.$order.capture(order).subscribe(
      (ok) => {
        Object.assign(order, ok);
        this.onDone('Commande payée');
      },
      status => {
        this.onDone(status.error);
      }
    );

  }

  orderInvoicePaid(order: Order) {
    if (!this.user.isAdmin()) return;
    this.$order.updateInvoices([order.oid]).subscribe(
      (ok) => {
        Object.assign(order, ok);
        this.onDone('Commande payée par le client');
      },
      status => {
        this.onDone(status.error);
      }
    );

  }


  onDone(msg) {
    this.$toast.create({
      message: msg,
      duration: 3000,
      color: 'dark'
    }).then(alert => alert.present());

  }


}
