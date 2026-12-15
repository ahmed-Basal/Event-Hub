import type { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: false,
  apiUrl: '/api',
  hubUrl: '/comments',
  authMode: 'keycloak',
  keycloakIssuer: '/realms/reactivities',
  keycloakClientId: 'reactivities-web',
};
