import { Component, OnDestroy, OnInit } from '@angular/core';
import {
  CartService, CartSubscription, CartSubscriptionProductItem,
  Config, LoaderService, ProductService, User, UserService, CalendarService
} from 'kng2-core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { isOperator } from '../services/acl';

interface EditLine {
  sku: string;
  title: string;
  part: string;
  fees: number;
  quantity: number;
  initialQuantity: number;
  hub: string;
  added: boolean;
  vendor: string;
  catalogTitle: string;
  catalogPart: string;
  catalogPrice: number | null;
}

@Component({
  selector: 'kio-subscriptions-update',
  templateUrl: './subscriptions-update.page.html',
  styleUrls: ['./subscriptions-update.page.scss'],
})
export class SubscriptionsUpdatePage implements OnInit, OnDestroy {
  isReady = false;
  isSaving = false;
  isRefreshing = false;
  loadError = '';
  config: Config;
  private user: User;
  contract: CartSubscription;
  client: User | null = null;
  lines: EditLine[] = [];
  productQuery = '';
  productSuggestions: any[] = [];
  productLoading = false;
  private productSearch$ = new Subject<string>();
  addresses: any[] = [];
  selectedAddress: any | null = null;
  selectedHub: any;
  hubs: any[] = [];
  weekdays: string[] = [];
  initial = {
    dayOfWeek: 1,
    hours: 16,
    deliveryPrice: null as number | null,
    note: '',
    streetAdress: '',
    postalCode: '',
    floor: '',
    name: ''
  };

  form = {
    dayOfWeek: 1,
    hours: 16,
    deliveryPrice: null as number | null,
    note: ''
  };

  private destroy$ = new Subject<void>();

  constructor(
    private $route: ActivatedRoute,
    private $router: Router,
    private $cart: CartService,
    private $user: UserService,
    private $product: ProductService,
    private $calendar: CalendarService,
    private $loader: LoaderService,
    private toast: ToastController
  ) {}

  ngOnInit() {
    const { config, user } = this.$loader.getLatestCoreData();
    this.user = user;
    if (!isOperator(user)) {
      this.onCancel();
      return;
    }
    this.config = config;
    this.weekdays = this.$calendar.i18n_weekdays('fr');
    this.hubs = (config.shared.hubs || []).slice();

    this.productSearch$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(query => this.fetchProductSuggestions(query));

    const id = this.$route.snapshot.paramMap.get('id');
    const customer = this.$route.snapshot.queryParamMap.get('customer');
    this.$cart.subscriptionGetOne(id, customer).pipe(takeUntil(this.destroy$)).subscribe({
      next: (contract) => {
        if (!contract || !contract.id) {
          this.loadError = 'Contrat introuvable.';
          this.isReady = true;
          return;
        }
        this.applyContract(contract);
      },
      error: (err) => {
        this.loadError = typeof err.error === 'string' && err.error ? err.error : (err.message || 'Contrat introuvable.');
        this.isReady = true;
      }
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get paymentLabel(): string {
    const method = (this.contract as any)?.paymentMethod || this.contract?.paymentAlias;
    return method === 'invoice' ? 'Facture' : 'Carte Stripe';
  }

  get frequencyLabel(): string {
    const labels: { [key: string]: string } = {
      week: 'Hebdomadaire',
      '2weeks': 'Bihebdomadaire',
      month: 'Mensuel'
    };
    const frequency = this.contract && this.contract.frequency;
    return labels[String(frequency)] || String(frequency || '');
  }

  get weekdayOptions(): { label: string; value: number }[] {
    return [0, 1, 2, 3, 4, 5, 6].map(day => ({
      label: this.weekdays[day] || String(day),
      value: day
    }));
  }

  get shippingTimeOptions(): { label: string; value: number }[] {
    const pricetime = this.config?.shared?.shipping?.pricetime || {};
    const shippingtimes = this.selectedHub?.shippingtimes || {};
    const options = Object.keys(pricetime).map(key => ({
      value: Number(key),
      label: shippingtimes[key] || key + 'h'
    }));
    if (!options.some(opt => opt.value === this.form.hours)) {
      options.push({ value: this.form.hours, label: this.form.hours + 'h' });
    }
    return options;
  }

  get canSave(): boolean {
    return !!(this.contract && isOperator(this.user) && this.selectedAddress && this.form.deliveryPrice != null && this.form.deliveryPrice >= 0);
  }

  lineChange(line: EditLine): string {
    if (line.added) {
      return 'Absent du contrat';
    }
    const notes = [];
    if (line.initialQuantity !== line.quantity) {
      notes.push('Contrat : quantité ' + line.initialQuantity);
    }
    if (line.catalogTitle && line.catalogTitle !== line.title) {
      notes.push('Catalogue : ' + line.catalogTitle);
    }
    if (line.catalogPart && line.catalogPart !== line.part) {
      notes.push('Catalogue : ' + line.catalogPart);
    }
    if (line.catalogPrice != null && this.roundMoney(line.catalogPrice) !== this.roundMoney(line.fees)) {
      notes.push('Catalogue : ' + line.catalogPrice + ' CHF');
    }
    return notes.join(', ');
  }

  contractChanges(): string[] {
    const changes = [];
    const address = this.addressChange();
    const day = this.dayChange();
    const hours = this.hoursChange();
    const delivery = this.deliveryChange();
    const note = this.noteChange();
    if (address) {
      changes.push('Adresse. ' + address);
    }
    if (day) {
      changes.push('Jour. ' + day);
    }
    if (hours) {
      changes.push('Horaire. ' + hours);
    }
    if (delivery) {
      changes.push('Livraison. ' + delivery);
    }
    if (note) {
      changes.push('Note. ' + note);
    }
    this.lines.forEach(line => {
      const lineNote = this.lineChange(line);
      if (lineNote) {
        changes.push(line.title + '. ' + lineNote);
      }
    });
    return changes;
  }

  onProductQueryChange() {
    if (this.productQuery.length >= 2) {
      this.productSearch$.next(this.productQuery);
    } else {
      this.productSuggestions = [];
    }
  }

  onSelectProduct(item: any) {
    const sku = String(item.sku || item);
    this.productQuery = '';
    this.productSuggestions = [];
    const existing = this.lines.find(line => line.sku === sku);
    if (existing) {
      existing.quantity += 1;
      return;
    }
    this.productLoading = true;
    this.$product.get(sku).pipe(takeUntil(this.destroy$)).subscribe({
      next: (product) => {
        this.productLoading = false;
        if (!product) {
          return;
        }
        const price = typeof product.getPrice === 'function' ? product.getPrice() : product.pricing.price;
        this.lines.push({
          sku: String(product.sku),
          title: product.title,
          part: (product.pricing && product.pricing.part) || '',
          fees: price,
          quantity: 1,
          initialQuantity: 0,
          hub: this.lines[0]?.hub || this.hubSlug(this.selectedHub),
          added: true,
          vendor: (product.vendor && (product.vendor.urlpath || product.vendor)) || '',
          catalogTitle: product.title,
          catalogPart: (product.pricing && product.pricing.part) || '',
          catalogPrice: price
        });
      },
      error: () => {
        this.productLoading = false;
      }
    });
  }

  onAddressChange(address: any) {
    this.selectedAddress = address;
  }

  onDayChange(value: number) {
    this.form.dayOfWeek = +value;
  }

  onHoursChange(value: number) {
    this.form.hours = +value;
  }

  addressChange(): string {
    const current = this.addressLabel(this.selectedAddress);
    const contract = this.addressLabel(this.initial);
    if (current === contract) {
      return '';
    }
    return 'Contrat : ' + contract;
  }

  dayChange(): string {
    if (+this.form.dayOfWeek === +this.initial.dayOfWeek) {
      return '';
    }
    return 'Contrat : ' + (this.weekdays[this.initial.dayOfWeek] || this.initial.dayOfWeek);
  }

  hoursChange(): string {
    if (+this.form.hours === +this.initial.hours) {
      return '';
    }
    return 'Contrat : ' + this.initial.hours + 'h';
  }

  deliveryChange(): string {
    if (this.money(this.form.deliveryPrice) === this.money(this.initial.deliveryPrice)) {
      return '';
    }
    const amount = this.initial.deliveryPrice == null ? 'absente' : this.initial.deliveryPrice + ' CHF';
    return 'Contrat : ' + amount;
  }

  noteChange(): string {
    if ((this.form.note || '') === this.initial.note) {
      return '';
    }
    return 'Contrat : ' + (this.initial.note || 'vide');
  }

  addQuantity(line: EditLine) {
    line.quantity += 1;
  }

  removeQuantity(line: EditLine) {
    if (line.quantity > 1) {
      line.quantity -= 1;
    }
  }

  sameAddress = (a: any, b: any): boolean => {
    return a && b && a.streetAdress === b.streetAdress && a.postalCode === b.postalCode;
  }

  onRefreshProducts() {
    const lines = this.lines.filter(line => line.sku);
    if (!lines.length || this.isRefreshing) {
      return;
    }
    this.isRefreshing = true;
    let pending = lines.length;
    const done = () => {
      pending -= 1;
      if (pending <= 0) {
        this.isRefreshing = false;
      }
    };
    lines.forEach(line => {
      this.$product.get(line.sku).pipe(takeUntil(this.destroy$)).subscribe({
        next: (product) => {
          this.applyCatalog(line, product);
          done();
        },
        error: () => done()
      });
    });
  }

  onCancel() {
    this.$router.navigate(['/subscriptions']);
  }

  onSave() {
    if (!this.canSave || this.isSaving) {
      return;
    }
    this.isSaving = true;
    const hub = this.lines[0]?.hub || this.hubSlug(this.selectedHub);
    const updated = this.lines
      .filter(line => !line.added && line.quantity !== line.initialQuantity)
      .map(line => ({ sku: line.sku, quantity: line.quantity }));
    const params: any = {
      dayOfWeek: this.form.dayOfWeek,
      frequency: this.contract.frequency,
      items: this.lines.filter(line => line.added).map(line => this.toCartItem(line)),
      updated,
      shipping: this.buildShipping(),
      hub,
      customer: this.contract.customer
    };
    this.$cart.subscriptionUpdate(this.contract.id, params).subscribe({
      next: async (sub) => {
        this.isSaving = false;
        if ((sub as any).errors) {
          const errors = (sub as any).errors;
          this.notify(typeof errors === 'string' ? errors : JSON.stringify(errors), 'danger');
          return;
        }
        this.showToast('Contrat mis à jour', 'success');
        this.$router.navigate(['/subscriptions'], {
          queryParams: {
            updated: this.contract.id,
            customer: this.contract.customer,
            at: Date.now()
          }
        });
      },
      error: (err) => {
        this.isSaving = false;
        const message = typeof err.error === 'string' && err.error ? err.error : (err.message || 'Erreur de mise à jour');
        this.notify(message, 'danger');
      }
    });
  }

  private applyContract(contract: CartSubscription) {
    this.contract = contract;
    const shipping = (contract.shipping || {}) as any;
    this.form.dayOfWeek = contract.dayOfWeek;
    this.form.hours = shipping.hours != null ? Number(shipping.hours) : 16;
    this.form.note = shipping.note || '';
    const shippingService = contract.services?.find(service => service.id === 'shipping');
    this.form.deliveryPrice = shippingService ? shippingService.fees : null;
    this.initial = {
      dayOfWeek: this.form.dayOfWeek,
      hours: this.form.hours,
      deliveryPrice: this.form.deliveryPrice,
      note: this.form.note,
      streetAdress: shipping.streetAdress || '',
      postalCode: shipping.postalCode || '',
      floor: shipping.floor || '',
      name: shipping.name || ''
    };
    this.lines = (contract.items || []).map((item: CartSubscriptionProductItem) => ({
      sku: String(item.sku),
      title: item.title,
      part: item.part,
      fees: item.fees,
      quantity: item.quantity,
      initialQuantity: item.quantity,
      hub: item.hub,
      added: false,
      vendor: '',
      catalogTitle: '',
      catalogPart: '',
      catalogPrice: null
    }));
    this.selectedHub = this.hubs.find(hub => this.hubSlug(hub) === this.lines[0]?.hub) || this.hubs[0];
    this.selectedAddress = {
      name: shipping.name || '',
      streetAdress: shipping.streetAdress || '',
      postalCode: shipping.postalCode || '',
      region: shipping.region || '',
      floor: shipping.floor || '',
      note: shipping.note || '',
      geo: shipping.geo || { lat: shipping.lat, lng: shipping.lng }
    };
    this.addresses = [this.selectedAddress];
    if (this.user.isAdmin()) {
      this.loadClient(contract.customer);
    }
    this.loadCatalogPrices();
    this.isReady = true;
  }

  private loadClient(customerId: string) {
    this.$user.get(customerId as any).pipe(takeUntil(this.destroy$)).subscribe(user => {
      if (!user || !(user as any).id) {
        return;
      }
      this.client = user;
      const known = (user as any).addresses || [];
      const current = this.selectedAddress;
      const others = known.filter((addr: any) => !this.sameAddress(addr, current));
      this.addresses = [current].concat(others);
      this.selectedAddress = current;
    });
  }

  private loadCatalogPrices() {
    this.lines.forEach(line => {
      if (line.added) {
        return;
      }
      this.$product.get(line.sku).pipe(takeUntil(this.destroy$)).subscribe(product => {
        this.applyCatalog(line, product);
      });
    });
  }

  private applyCatalog(line: EditLine, product: any) {
    if (!product) {
      return;
    }
    line.catalogTitle = product.title || '';
    line.catalogPart = (product.pricing && product.pricing.part) || '';
    line.catalogPrice = typeof product.getPrice === 'function' ? product.getPrice() : product.pricing.price;
  }

  private fetchProductSuggestions(query: string) {
    this.productLoading = true;
    this.$product.autocomplete(query).pipe(takeUntil(this.destroy$)).subscribe({
      next: (results) => {
        this.productLoading = false;
        this.productSuggestions = results || [];
      },
      error: () => {
        this.productLoading = false;
        this.productSuggestions = [];
      }
    });
  }

  private toCartItem(line: EditLine) {
    return {
      sku: line.sku,
      title: line.title,
      quantity: line.quantity,
      price: line.fees,
      finalprice: this.roundMoney(line.fees * line.quantity),
      hub: line.hub,
      frequency: this.contract.frequency,
      active: true,
      vendor: line.vendor,
      part: line.part
    };
  }

  private roundMoney(value: number) {
    return Math.round(value * 100) / 100;
  }

  private addressLabel(address: any): string {
    if (!address) {
      return '';
    }
    const parts = [
      address.name || '',
      address.streetAdress || '',
      address.postalCode || '',
      address.floor || ''
    ].filter(part => part);
    return parts.join(', ');
  }

  private money(value: number | null): number | null {
    if (value == null || (value as unknown) === '') {
      return null;
    }
    const amount = Number(value);
    if (Number.isNaN(amount)) {
      return null;
    }
    return this.roundMoney(amount);
  }

  private buildShipping(): any {
    const addr = this.selectedAddress;
    const when = this.$calendar.firstDeliveryDate(
      this.form.dayOfWeek, undefined, this.selectedHub,
      { acceptAllWeekdays: true, strictlyAfter: false }
    );
    return {
      name: addr.name || '',
      streetAdress: addr.streetAdress || '',
      postalCode: addr.postalCode || '',
      region: addr.region || 'ge',
      floor: addr.floor || '',
      note: this.form.note || addr.note || '',
      geo: addr.geo || { lat: 0, lng: 0 },
      when,
      hours: this.form.hours,
      price: this.form.deliveryPrice
    };
  }

  private hubSlug(hub: any): string {
    if (!hub) {
      return '';
    }
    return Array.isArray(hub.slug) ? hub.slug[0] : hub.slug;
  }

  private notify(message: string, color = 'danger') {
    this.toast.create({
      message,
      duration: 5000,
      color,
      position: 'middle'
    }).then(alert => alert.present());
  }

  private async showToast(message: string, color: string) {
    const toast = await this.toast.create({ message, duration: 3000, color });
    await toast.present();
  }
}
