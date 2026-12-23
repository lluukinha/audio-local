import { bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { IonicRouteStrategy, isPlatform, provideIonicAngular } from '@ionic/angular/standalone';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // Mesma aparência nas duas plataformas, sem o visual padrão do Material.
    provideIonicAngular({ mode: 'ios', swipeBackEnabled: isPlatform('ios') }),
    provideRouter(routes, withPreloading(PreloadAllModules)),
  ],
});
