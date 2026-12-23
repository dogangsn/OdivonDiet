import { registerLocaleData } from '@angular/common';
import localeTr from '@angular/common/locales/tr';
import { ApplicationConfig, ErrorHandler, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { provideOdivonApi } from './core/api/api';
import { RemoteErrorHandler } from './core/errors/remote-error-handler';

registerLocaleData(localeTr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: RemoteErrorHandler },
    provideRouter(routes, withComponentInputBinding()),
    provideOdivonApi(),
    { provide: LOCALE_ID, useValue: 'tr' },
  ],
};
