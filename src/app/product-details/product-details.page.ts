import { Component, OnInit, OnDestroy, ElementRef, KeyValueDiffers, KeyValueDiffer } from '@angular/core';
import { Product, ProductPortion, Utils, Config, Category, Shop, User, LoaderService, ProductService, ShopService, OrderService, AssistantService } from 'kng2-core';
import { ToastController, ModalController } from '@ionic/angular';
import { EngineService } from '../services/engine.service';
import { isOperator } from '../services/acl';
import { UploadImagePage } from '../upload-image/upload-image.page';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, of } from 'rxjs';

@Component({
  selector: 'kio-product-details',
  templateUrl: './product-details.page.html',
  styleUrls: ['./product-details.page.scss'],
})
export class ProductDetailsPage implements OnInit, OnDestroy {

  defaultProduct: Product = new Product();
  detailled = false;
  create = false;
  config: Config;
  categories: Category[] = [];
  currentCategory: Category;
  recipes: string[] = [];
  product: Product;
  productInOrders: any[];
  portion: ProductPortion;
  priceKg: number;
  hubs: any[];
  shops: Shop[];
  TVAs: number[];
  timelimits: number[];
  title: string;
  user: User;
  sku: string;

  //
  // TODO make this compliant with the server.
  productDiff: KeyValueDiffer<string, any>;
  saveBeforeQuit = false;
  assistantDescriptionLoading = false;


  history: any[] = [];
  historyOpen = false;
  historyLoading = false;
  historyError = '';

  constructor(
    private $assistant: AssistantService,
    private $differs: KeyValueDiffers,
    private $engine: EngineService,
    private $modal: ModalController,
    private $toast: ToastController,
    private $loader: LoaderService,
    private $product: ProductService,
    private $shops: ShopService,
    private $orders: OrderService,
    private $route: ActivatedRoute,
    private $router: Router
  ) {

    const { config, user, categories } = this.$loader.getLatestCoreData();
    this.categories = categories;
    this.user = user;
    this.config = config;
    this.recipes = config?.shared?.recipes || [];

    this.hubs = [];
    this.shops = this.user.shops || [];
    this.sku = this.$route.snapshot.params['sku'];
    this.productInOrders = [];


    if (this.sku === 'create') {
      // FIXME, this is a hack to create a copy of the product with default values
      // create a copy  with default values
      const defaultVendor = this.$route.snapshot.queryParams['vendor'] || (!this.isOperator && this.shops[0]?.urlpath);
      const template = defaultVendor ? this.$product.cacheToList().find(p => p.vendor?.urlpath == defaultVendor) : null;
      const templateCopy = template? {
        categories: template.categories,
        vendor: template.vendor,
      }: null;
      this.create = true;
      this.product = templateCopy ? new Product(templateCopy) : new Product();
      this.portion = this.product.getPortionParts();
      this.product.vendor = this.product.vendor || {};
      if(this.portion.isWeight){
        this.priceKg = this.product.pricing.price / 1000 * this.portion.part;
      }
      this.normalizePromoFields(this.product);


    }


    this.title = '';
    this.TVAs = [];
    this.timelimits = [];
    this.history = [];
  }



  //
  // ngOnChanges
  // https://angular.io/guide/lifecycle-hooks#using-change-detection-hooks
  // ngDoCheck() {
  // }

  ngOnDestroy() {
    const routerOutlet = document.getElementsByTagName('ion-router-outlet');
    routerOutlet.length && (routerOutlet[0].classList.remove('boost-zindex'));
  }

  ngOnInit() {
    if (this.$route.snapshot.queryParamMap.has('option')) {
      const routerOutlet = document.getElementsByTagName('ion-router-outlet');
      routerOutlet.length && (routerOutlet[0].classList.add('boost-zindex'));
    }

    const orders$ = (this.create) ? of([]) : this.$orders.findProductsInPendingOrders([this.sku]);

    const product$ = (this.create) ? of(this.product) : this.$product.get(this.sku);
    const shops$ = this.isOperator ? this.$shops.query({status:true}) : of(this.shops);

    // ✅ MIGRATION: ready() → readyWithStore()
    combineLatest([
      this.$loader.readyWithStore(),
      product$,
      orders$,
      shops$
    ]).subscribe(([loader, product, orders, shops]: any) => {

      this.shops = (shops || []).slice().sort(this.isOperator ?
        (a, b) => a.urlpath.localeCompare(b.urlpath) : this.sortByVendor);

      this.productInOrders = orders || [];
      //
      // only interrested by active category
      const { categories } = this.$loader.getLatestCoreData();
      this.categories = (categories || []).filter(c => c.type === 'Category' && c.active);
      this.TVAs = this.config.shared.TVA;
      this.timelimits = this.config.shared.product.timelimit||[];
      this.hubs = this.getAvailableHubs();

      this.doInitProduct(product);


      //
      // default categories
      this.currentCategory = this.categories.find(cat => (cat._id + '') == this.product.categories);

    });

  }

  doAssistantForDescription(product: Product) {
    if(this.assistantDescriptionLoading) {
      return;
    }
    const originalDescription = product.details.description || '';
    const params: any = { agent: 'products' };
    params.q = "( ͡° ᴥ ͡°)";
    params.body = JSON.parse(JSON.stringify(product));
    let correctedDescription = '';
    this.assistantDescriptionLoading = true;
    this.$assistant.chat(params).subscribe(
      (content) => {
        correctedDescription += content.text || '';
      },
      (error) => {
        this.assistantDescriptionLoading = false;
        product.details.description = originalDescription;
        this.$toast.create({
          message: error?.message || 'La correction GPT a échoué',
          duration: 5000,
          position: 'middle',
          color: 'danger'
        }).then(alert => alert.present());
      },
      () => {
        this.assistantDescriptionLoading = false;
        const corrected = correctedDescription.trim();
        if(!corrected || corrected.indexOf('**Oups:**') === 0) {
          product.details.description = originalDescription;
          this.$toast.create({
            message: corrected || 'La correction GPT n’a retourné aucun texte',
            duration: 5000,
            position: 'middle',
            color: 'danger'
          }).then(alert => alert.present());
          return;
        }
        product.details.description = corrected;
      }
    );
  }

  doAddBundle(product: Product) {
    this.doCheckBundle(product);
    const vendor = this.shops.find(shop => shop._id === product.vendor);
    product.bundle.push({
      vendor: vendor.urlpath,
      title: product.title,
      note: product.details.description,
      price: product.pricing.price
    });
}

  doCheckBundle(product){
    const vendor = this.shops.find(shop => shop._id == product.vendor) || product.vendor;
    const exist = product.bundle.some(item => item.vendor == vendor.urlpath);
    if(!vendor?.urlpath){
      alert('La boutique n\'a pas été sélectionnée');
      return;
    }
    console.log('--- DBG doCheckBundle', exist, product.bundle);
    if(!exist){
      product.bundle.unshift({
        vendor: vendor.urlpath,
        title: product.title,
        note: product.details.description,
        price: product.pricing.price
      });
    }
  }


  onTypeChange(type: string) {
    if (type === 'contract') {
      this.product.attributes.bundle = true;
    }
  }

  doCreateVariant(product: Product) {
    if (!product.variants) {
      product.variants = [];
    }
    product.variants.push({
      title: '',
      short: ''
    });
  }

  //
  // create a copy of this product
  doCreateCopy(product: Product) {
    const copy = (product) => {
      const details = {
        description: product.details.description,
        origin: product.details.origin,
      };
      return Object.assign({}, {
        belong: product.belong,
        categories: product.categories,
        details: (details),
        pricing: product.pricing,
        recipes: product.recipes,
        constraints: product.constraints || [],
        quantity: product.quantity,
        shelflife: product.shelflife,
        bundle: product.bundle||[],
        title: product.title,
        vendor: product.vendor,
      });
    };
    const content = JSON.stringify(copy(product));
    this.$router.navigateByUrl('/product/create');

    this.create = true;
    this.product = new Product(JSON.parse(content));
    this.currentCategory = this.categories.find(cat => (cat._id + '') == this.product.categories);

  }

  doChangeCategory($event) {
    // this.product.categories = $event.detail.value;
    if (!$event.detail.value) {
      return;
    }
    const id = $event.detail.value._id || $event.detail.value;
    this.currentCategory = this.categories.find(cat => (cat._id + '') == id);
    this.product.categories = this.currentCategory._id;
  }


  doGetHistory() {
    this.historyOpen = true;
    this.historyLoading = true;
    this.historyError = '';
    this.history = [];
    this.$product.history(this.sku).subscribe(
      history => {
        this.history = (history || []).map(activity => Object.assign({}, activity, {
          changes: this.flattenHistoryContent(activity.content)
        }));
        this.historyLoading = false;
      },
      error => {
        this.historyLoading = false;
        this.historyError = error?.error || 'Impossible de charger l’historique.';
      }
    );
  }

  closeHistory() {
    this.historyOpen = false;
  }

  historyAuthor(activity: any): string {
    return activity?.who?.name || activity?.who?.email || 'Utilisateur inconnu';
  }

  historyAction(activity: any): string {
    switch(activity?.what?.action) {
      case 'create':
        return 'Création du produit';
      case 'update':
        return 'Modification du produit';
      case 'delete':
        return 'Suppression du produit';
      default:
        return activity?.what?.action || 'Activité';
    }
  }

  historyFieldLabel(field: string): string {
    const labels: {[key: string]: string} = {
      'details.description': 'Description',
      'belong.weight': 'Poids',
      'pricing.stock': 'Stock',
      'pricing.discountStock': 'Stock promo',
      'pricing.endOfLife': 'Date limite de vente',
      'pricing.price': 'Prix',
      'pricing.discount': 'Prix promo',
      'pricing.part': 'Portion',
      'pricing.tva': 'TVA',
      'attributes.available': 'Disponible à la vente',
      'attributes.discount': 'Promotion',
      'attributes.home': 'Mis en avant'
    };
    return labels[field] || field.replace(/::|\./g, ' › ');
  }

  historyValue(value: any): string {
    if(value === undefined || value === null || value === '') {
      return '—';
    }
    if(typeof value === 'boolean') {
      return value ? 'Oui' : 'Non';
    }
    if(typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }

  private flattenHistoryContent(content: any, prefix = ''): any[] {
    if(!content || typeof content !== 'object') {
      return [];
    }

    return Object.keys(content).reduce((changes: any[], key) => {
      const value = content[key];
      const field = key.indexOf('::') > -1
        ? key.replace(/::/g, '.')
        : [prefix, key].filter(Boolean).join('.');
      const isChange = value && typeof value === 'object' &&
        (Object.prototype.hasOwnProperty.call(value, 'previous') ||
         Object.prototype.hasOwnProperty.call(value, 'update'));

      if(isChange) {
        changes.push({
          field,
          previous: value.previous,
          update: value.update,
          hasPrevious: Object.prototype.hasOwnProperty.call(value, 'previous')
        });
      } else if(value && typeof value === 'object' && !Array.isArray(value)) {
        changes.push(...this.flattenHistoryContent(value, field));
      } else {
        changes.push({ field, update: value, hasPrevious: false });
      }
      return changes;
    }, []);
  }

  doInitProduct(product) {
    this.product = product;
    this.product.sku = product.sku;
    this.product.categories = product.categories || {};
    this.product.categories = product.categories._id || this.product.categories;
    this.product.vendor = product.vendor._id || this.product.vendor;
    (this.product as any).constraints = (product.constraints || []).map(hub => this.getHubId(hub));
    this.product.belong = product.belong || { name: null, weight: 0 };
    this.product.details = product.details || {};
    this.product.bundle = product.bundle || [];
    this.title = product.title;

    this.portion = product.getPortionParts();

    //
    // La boutique choisie reste la cible même sans produit modèle en cache.
    if (this.create && typeof this.product.vendor !== 'string') {
      const selected = this.$route.snapshot.queryParams['vendor'];
      const vendor = selected ? this.shops.find(shop => shop.urlpath === selected) :
        (!this.isOperator || this.shops.length === 1) && this.shops[0];
      if (vendor) this.product.vendor = vendor._id;
    }

    if(this.portion.isWeight){
      this.priceKg = Utils.roundAmount(this.product.pricing.price * 1000 /this.portion.part);
    }
    this.normalizePromoFields(this.product);
    //
    // default product differ!
    const dotNotation = this.$product.dotNotation(this.product);
    this.productDiff = this.$differs.find(dotNotation).create();
    this.productDiff.diff(dotNotation);
  }

  // ion-input[type=date] needs YYYY-MM-DD; API may send a Date / ISO string.
  // discountStock missing → 0 so the promo toggle stays off until the merchant sets units.
  private normalizePromoFields(product: Product) {
    if (!product.pricing) {
      return;
    }
    if (product.pricing.discountStock == null) {
      product.pricing.discountStock = 0;
    }
    const endOfLife = product.pricing.endOfLife as Date | string | null | undefined;
    if (!endOfLife) {
      product.pricing.endOfLife = '';
      return;
    }
    if (typeof endOfLife === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endOfLife)) {
      return;
    }
    const date = endOfLife instanceof Date ? endOfLife : new Date(endOfLife);
    product.pricing.endOfLife = isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  }

  doSelectAllPrice($event) {
    const $elem = $event.inputElement||$event.target.querySelector('input');
    console.log('--- DBG doSelectAllPrice', $elem);
    if ($event.inputElement) {
      return setTimeout(function() {
          try {$elem.setSelectionRange(0, 9999); } catch (e) {
            console.log('--- ERR doSelectAllPrice 1',e);
          }
      }, 1);
    }

    // check this on safari
    return setTimeout(function() {
      try {$elem.select(); } catch (e) {
        console.log('--- ERR doSelectAllPrice 2',e);
      }
    }, 1);
  }

  onPriceChange(event: any) {
    const price = event?.detail?.value;
    const amount = Number(price);
    if (price !== '' && Number.isFinite(amount) && this.portion.isWeight && this.portion.part > 0) {
      this.priceKg = Utils.roundAmount(amount * 1000 / this.portion.part);
    }
  }

  onPriceKgChange(event: any) {
    const priceKg = event?.detail?.value;
    const amount = Number(priceKg);
    if (priceKg === '' || !Number.isFinite(amount) || this.portion.part <= 0) {
      return;
    }
    this.product.pricing.price = Utils.roundAmount(amount / 1000 * this.portion.part);
  }

  doUpdatePart(part: any) {
    part = (typeof part == 'string') ? part : (part.target && part.target.value || "");
    this.product.pricing.part = part;
    this.portion = this.product.getPortionParts();
    if(this.portion.isWeight){
      this.priceKg = Utils.roundAmount(this.product.pricing.price * 1000 / this.portion.part);
    }

  }

  async doBack() {
    try {
      //
      // automatique saving
      if (this.isProductModified()) {
        if (confirm('Voulez-vous enregistrer avant de quitter?')) {
          await this.doSave(this.product);
        }
      }
      window.history.back();
    } catch (err) {
      console.log('--- ERR doBack', err)

    }
  }

  async doSave(product: Product, silent?: boolean) {
    const shopowner = this.shops.find(shop => shop._id === product.vendor);
    const error = this.isProductReadyTosave(product, shopowner);
    const message = {
      1: 'La boutique n\'a pas été sélectionnée',
      2: 'La sous catégorie n\'a pas été sélectionnée',
      3: 'Le premier vendeur du bundle c\'est tjrs vous: ' + shopowner?.name,
      4: 'Le prix du bundle doit être égal au prix du produit',
      5: 'Le bundle est incomplet'
    }


    if (error) {
      // silent || this.$loading.dismiss();
      return this.$toast.create({
        message: message[error],
        duration: 3000,
        color: 'danger',
        position: 'middle'
      }).then(alert => alert.present());
    }

    if (!silent) {
      // const alert = await this.$loading.create({
      //   message: 'Please wait...'
      // });
      // await alert.present();
    }


    // this.product.hasFixedPortion();
    const promise = (this.create) ?
      this.$product.create(this.product, shopowner.urlpath).toPromise() : this.$product.save(this.product).toPromise();

    promise.then(
      (product) => {
        this.create = false;

        this.doInitProduct(product);
        //
        // cached
        this.$engine.setCurrentProduct(this.product);

        //
        // update diff engine
        setTimeout(() => {
          const dotNotation = this.$product.dotNotation(this.product);
          this.productDiff = this.$differs.find(dotNotation).create();
          this.productDiff.diff(dotNotation);
        }, 200);

        if (!silent) {
          // this.$loading.dismiss();
          this.$toast.create({
            message: 'Enregistré',
            duration: 3000,
            color: 'dark'
          }).then(alert => alert.present());
        }
      });
    promise.catch(status => {
      if (!silent) {
        // this.$loading.dismiss();
      }
      console.log('----- ERREUR', status.error);
      return this.$toast.create({
        message: status.error,
        duration: 5000,
        position: 'middle',
        color: 'danger'
      }).then(alert => alert.present());
    },
    );

    return promise;
  }

  doRemove() {
    if (!this.canRemove) return;
    const password = prompt("Confirmer la suppression avec votre mot de passe");

    this.$product.remove(this.product.sku, password).subscribe(() => {
      console.log('--- DBG delete', this.product.sku)
      this.$router.navigateByUrl('/products');
    })
  }



  isDisabled() {
    return !this.product || !!this.product.attributes.available;
  }

  get isOperator() {
    return isOperator(this.user);
  }

  get canRemove() {
    return !this.create && (this.user.isAdmin() ||
      this.user.shops.some(shop => shop._id && shop._id === this.product?.vendor));
  }


  getChild() {
    if (!this.currentCategory) {
      return [];
    }
    return (this.currentCategory.child || []);
  }

  isReady() {
    if (!this.product) {
      return false;
    }
    return this.product.vendor && this.product.categories;
  }

  isProductModified() {
    let changed = false;
    if (!this.productDiff) {
      return false;
    }
    const changes = this.productDiff.diff(this.$product.dotNotation(this.product));
    if (changes) {
      changes.forEachAddedItem((record) => {
        const previous = record.previousValue && record.previousValue.valueOf();
        console.log(record.key, 'added', previous, '=>', record.currentValue.valueOf());
        changed = true;
      });

      changes.forEachChangedItem((record) => {
        const previous = record.previousValue && record.previousValue.valueOf();
        console.log(record.key, 'update', previous, '=>', record.currentValue.valueOf());
        changed = true;
      });
    }
    return changed;
  }


  isProductReadyTosave(product: Product, shopowner: Shop): number {
    if (!shopowner || !shopowner.urlpath) {
      //
      // TODO DEBUG only
      console.log('---- vendor', this.shops);
      console.log('---- p.vendor', product.vendor);
      console.log('---- shopowner', shopowner);

      return 1;
    }

    //
    // validate bundle
    const exist = product.bundle.some(item => item.vendor == shopowner.urlpath);
    if(!exist && product.attributes.bundle){
      return 3;
    }

    if(product.attributes.bundle) {
      const price =  Math.round(product.bundle.reduce((total, item) => total + item.price, 0)*100)/100;
      if(price != product.pricing.price){
        return 4;
      }
      const ready = product.bundle.every(item => item.vendor && item.title && item.price>0);
      if(!ready){
        return 5;
      }
    }

    //
    // validate belong
    if (!product.belong.name) {
      return 2;
    }
    if (product.belong.name && this.currentCategory) {
      const child = this.currentCategory.child.find(child => child.name === product.belong.name);
      if (!child) {
        return 2;
      }
      //
      // update belong value
      product.belong = child;
      delete product.belong['_id'];
    }

    return 0;
  }


  getCategories() {
    return this.categories;
  }

  sortByVendor(p1: Shop, p2: Shop) {
    return p1.name.localeCompare(p2.name);
  }

  getAvailableHubs() {
    const hubs = [
      this.config?.shared?.hub,
      ...(this.config?.shared?.hubs || [])
    ].filter(Boolean);
    return hubs.filter((hub, index) => {
      const id = this.getHubId(hub);
      return id && hubs.findIndex(candidate => this.getHubId(candidate) === id) === index;
    });
  }

  getHubId(hub: any) {
    return hub && String(hub._id || hub.id || hub);
  }

  getHubName(hub: any) {
    return hub && hub.name ? hub.name : this.getHubSlug(hub);
  }

  getHubSlug(hub: any) {
    if (!hub || !hub.slug) {
      return '';
    }
    return Array.isArray(hub.slug) ? hub.slug[0] : hub.slug;
  }


  recipeChecked(recipe) {
    const position = this.product.recipes.indexOf(recipe.slug);
    return (position > -1);
  }

  recipeUpdate(recipe) {
    const position = this.product.recipes.indexOf(recipe.slug);
    if (position == -1) {
      this.product.recipes.push(recipe.slug);
    } else {
      this.product.recipes.splice(position, 1);
    }
  }

  uploadImage(product: Product) {
    const params = {
      user: this.user,
      config: this.config,
      product: this.product
    };

    this.$modal.create({
      component: UploadImagePage,
      componentProps: params
    }).then(alert => alert.present());

  }



}
