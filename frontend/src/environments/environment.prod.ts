import type { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: true,
  apiUrl: '/api',
  hubUrl: '/comments',
  authMode: 'keycloak',
  keycloakIssuer: '/realms/reactivities',
  keycloakClientId: 'reactivities-web',
};
