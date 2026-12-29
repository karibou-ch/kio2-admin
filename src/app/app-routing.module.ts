import { Injectable, NgModule } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, PreloadAllModules, Router, RouterModule, Routes } from '@angular/router';
import { LoaderResolve, LoaderService } from 'kng2-core';
import { map, take } from 'rxjs/operators';
import { isLogistic, isOperator, isVendor } from './services/acl';

@Injectable({ providedIn: 'root' })
export class BackofficeGuard implements CanActivate {
  constructor(private loader: LoaderService, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot) {
    // Les gardes précèdent les resolvers : charger la même session que
    // LoaderResolve avant d'instancier la page, y compris sur un lien direct.
    return this.loader.readyWithStore().pipe(
      take(1),
      map(([config, user]) => {
        if (!user?.isAuthenticated()) return this.router.parseUrl('/login');
        if (user.isAdmin()) return true;
        const access = route.data?.['access'];
        if (access === 'subscriptions' && (isOperator(user) || isVendor(user))) return true;
        if (access === 'report' && isVendor(user)) return true;
        return this.router.parseUrl(isLogistic(user, config?.shared?.hub?.slug) ? '/shopper' : '/home');
      })
    );
  }
}

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
  {
    path: 'login',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./login/login.module').then( m => m.LoginPageModule)
  },
  {
    path: 'stripe',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./stripe/stripe.module').then( m => m.StripePageModule)
  },
  {
    path: 'home',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./home/home.module').then( m => m.HomePageModule)
  },
  {
    path: 'analytics',
    canActivate: [BackofficeGuard],
    loadChildren: () => import('./analytics/analytics.module').then( m => m.AnalyticsPageModule)
  },
  {
    path: 'profile',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./profil/profil.module').then( m => m.ProfilPageModule)
  },
  {
    path: 'shopper',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./shopper/shopper.module').then( m => m.ShopperPageModule)
  },
  {
    path: 'products',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./products/products.module').then( m => m.ProductsPageModule)
  },
  {
    path: 'product',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./product-details/product-details.module').then( m => m.ProductDetailsPageModule)
  },
  {
    path: 'orders',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./orders/orders.module').then( m => m.OrdersPageModule)
  },
  {
    path: 'invoices',
    canActivate: [BackofficeGuard],
    loadChildren: () => import('./invoice/invoice.module').then( m => m.InvoicePageModule)
  },
  {
    path: 'customers',
    canActivate: [BackofficeGuard],
    loadChildren: () => import('./customers/customers.module').then( m => m.CustomersPageModule)
  },
  {
    path: 'coupons',
    canActivate: [BackofficeGuard],
    loadChildren: () => import('./coupons/coupons.module').then( m => m.CouponsPageModule)
  },
  {
    path: 'report',
    canActivate: [BackofficeGuard],
    data: { access: 'report' },
    loadChildren: () => import('./report/report.module').then( m => m.ReportPageModule)
  },
  {
    path: 'issues',
    canActivate: [BackofficeGuard],
    data: { access: 'report' },
    loadChildren: () => import('./issues/issues.module').then( m => m.IssuesPageModule)
  },
  {
    path: 'vendors',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./vendors/vendors.module').then( m => m.VendorsPageModule)
  },
  {
    path: 'hubs',
    canActivate: [BackofficeGuard],
    loadChildren: () => import('./hub-details/hub-details.module').then( m => m.HubDetailsPageModule)
  },
  {
    path: 'vendor',
    resolve: {loader : LoaderResolve },
    loadChildren: () => import('./vendor-details/vendor-details.module').then( m => m.VendorDetailsPageModule)
  },
  {
    path: 'crm',
    canActivate: [BackofficeGuard],
    loadChildren: () => import('./stats/stats.module').then( m => m.StatsPageModule)
  },
  {
    path: 'subscriptions',
    canActivate: [BackofficeGuard],
    data: { access: 'subscriptions' },
    loadChildren: () => import('./subscriptions/subscriptions.module').then( m => m.SubscriptionsPageModule)
  },
  { path: '**', redirectTo: '/home', pathMatch: 'full' }
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule { }
